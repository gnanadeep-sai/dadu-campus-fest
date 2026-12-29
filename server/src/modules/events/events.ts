import { type eventDetailsSchema, type EventPage, formatRupees, type OwnEvent, type PublicEvent, type RoomState, type ScheduleItem, type WithoutRoom } from "@fest/shared";
import { and, asc, eq, gt, inArray, isNotNull, isNull, or, type SQL, sql } from "drizzle-orm";
import type { z } from "zod";
import { db, type Transaction } from "../../db";
import { personName } from "../../db/person-name";
import { bookings, eventHelpers, events, flexibleRequests, guests, passes, users, venues, walletTransactions } from "../../db/schema";
import { type Outcome, refuse } from "../../outcome";
import { changesBetween, record } from "../activity/record";
import { showGuest } from "../guests/show";
import { refundPasses } from "../wallet/wallet";

const MOST_SHOWN = 500;
export const NO_EVENT = "This event does not exist";
const CANCELLED = "This event was cancelled";
const OVER = "This event is already over";

// An event's room is the approved booking for it. Always joined with LEFT JOIN, because there may
// be none yet. bookings_one_per_event makes sure there are never two.
export const roomOfEvent = and(eq(bookings.eventId, events.id), eq(bookings.status, "approved"));
const time = (column: typeof bookings.startsAt | typeof bookings.endsAt) => sql<Date | null>`${column}`.mapWith(column);

export const eventColumns = {
  id: events.id,
  name: events.name,
  description: events.description,
  visibility: events.visibility,
  pricePaise: events.pricePaise,
  peoplePerPass: events.peoplePerPass,
  organiser: personName(),
  phones: sql<string[]>`${users.phones} || ${events.extraPhones}`,
  venue: sql<string | null>`${venues.name}`,
  startsAt: time(bookings.startsAt),
  endsAt: time(bookings.endsAt),
};

type Times<T> = Omit<T, "startsAt" | "endsAt"> & { startsAt: string | null; endsAt: string | null };
export const withIsoTimes = <T extends { startsAt: Date | null; endsAt: Date | null }>(row: T): Times<T> => ({
  ...row,
  startsAt: row.startsAt?.toISOString() ?? null,
  endsAt: row.endsAt?.toISOString() ?? null,
});

export const notOver = () => or(isNull(bookings.id), gt(bookings.endsAt, new Date()));

const passCount = sql<number>`(select count(*) from ${passes} where ${passes.eventId} = ${events.id})`.mapWith(Number);

// The club may have lowered the limit below what is out already.
const passesLeft = sql<number | null>`case when ${events.passLimit} is not null then greatest(${events.passLimit} - ${passCount}, 0) end`.mapWith(Number);

// One public event, for anyone with its link. A private one is "not found", like one that does not
// exist. Cancelled and past ones stay, so an old link says what happened.
export async function getPublicEvent(id: string, isSignedIn: boolean): Promise<PublicEvent | undefined> {
  const [row] = await db
    .select({ ...eventColumns, cancelled: sql<boolean>`${events.cancelledAt} is not null`, passesOpen: events.passesOpen, passesLeft })
    .from(events)
    .innerJoin(users, eq(users.id, events.organiserId))
    .leftJoin(bookings, roomOfEvent)
    .leftJoin(venues, eq(venues.id, bookings.venueId))
    .where(and(eq(events.id, id), eq(events.visibility, "public")));
  return row && { ...withIsoTimes(row), phones: isSignedIn ? row.phones : [] };
}

// Public events, and private ones this person was added to. Those without a room come last.
export async function listSchedule(userId: string): Promise<ScheduleItem[]> {
  const myPasses = sql<number>`(select count(*) from ${passes} where ${passes.eventId} = ${events.id} and ${passes.userId} = ${userId})`.mapWith(Number);
  const rows = await db
    .select({
      ...eventColumns,
      myPasses,
      passesPerPerson: events.passesPerPerson,
      isOwn: sql<boolean>`${events.organiserId} = ${userId}`,
      passesOpen: events.passesOpen,
      passesLeft,
    })
    .from(events)
    .innerJoin(users, eq(users.id, events.organiserId))
    .leftJoin(bookings, roomOfEvent)
    .leftJoin(venues, eq(venues.id, bookings.venueId))
    .where(and(isNull(events.cancelledAt), notOver(), or(eq(events.visibility, "public"), gt(myPasses, 0))))
    .orderBy(sql`${bookings.startsAt} asc nulls last`, sql`lower(${events.name})`, events.id)
    .limit(MOST_SHOWN);
  return rows.map(withIsoTimes);
}

// What became of the latest request for a room, whichever kind it was.
async function roomStates(eventIds: string[]): Promise<Map<string, RoomState>> {
  const now = new Date();
  const normal = await db.select().from(bookings).where(inArray(bookings.eventId, eventIds));
  const flexible = await db
    .select()
    .from(flexibleRequests)
    .where(and(inArray(flexibleRequests.eventId, eventIds), isNull(flexibleRequests.bookingId))); // else it is a booking now
  const state = (state: RoomState["state"], reason: string | null = null): RoomState => ({ state, reason });

  const all = [
    ...normal.map((one) => ({
      eventId: one.eventId,
      askedAt: one.createdAt,
      room:
        one.status === "approved" ? state("booked", one.approvalNote)
        : one.status === "pending" ? state(one.startsAt > now ? "waiting" : "late")
        : one.status === "rejected" ? state("rejected", one.rejectionReason)
        : state(one.cancellationReason ? "cancelled" : "none", one.cancellationReason),
    })),
    ...flexible.map((one) => ({
      eventId: one.eventId,
      askedAt: one.createdAt,
      room:
        one.status === "waiting" ? state(one.latestEnd > now ? "waiting" : "late")
        : one.status === "rejected" ? state("rejected", one.rejectionReason)
        : state("none"),
    })),
  ].sort((a, b) => a.askedAt.getTime() - b.askedAt.getTime());
  // Later ones replace earlier ones, but nothing replaces a room that is booked.
  const latest = new Map<string, RoomState>();
  for (const { eventId, room } of all) if (eventId && latest.get(eventId)?.state !== "booked") latest.set(eventId, room);
  return latest;
}

const guestCount = sql<number>`(select count(*) from ${guests} where ${guests.eventId} = ${events.id})`.mapWith(Number);
// Payments are negative, because they are written from the buyer's side. Refunds cancel them out.
const taken = sql<number>`(select coalesce(-sum(${walletTransactions.amountPaise}), 0) from ${walletTransactions} where ${walletTransactions.eventId} = ${events.id})`.mapWith(Number);

const isOwn = (userId: string) => eq(events.organiserId, userId);

async function findOwn(userId: string, where?: SQL): Promise<OwnEvent[]> {
  const rows = await db
    .select({
      ...eventColumns,
      extraPhones: events.extraPhones,
      cancelled: sql<boolean>`${events.cancelledAt} is not null`,
      guestCount,
      passes: passCount,
      passLimit: events.passLimit,
      passesPerPerson: events.passesPerPerson,
      passesOpen: events.passesOpen,
      takenPaise: taken,
    })
    .from(events)
    .innerJoin(users, eq(users.id, events.organiserId))
    .leftJoin(bookings, roomOfEvent)
    .leftJoin(venues, eq(venues.id, bookings.venueId))
    .where(and(isOwn(userId), where))
    // Those that still need something come first, the cancelled ones last.
    .orderBy(sql`${events.cancelledAt} is not null`, sql`${bookings.startsAt} asc nulls first`, sql`lower(${events.name})`, events.id)
    .limit(MOST_SHOWN);
  const rooms = await roomStates(rows.map(({ id }) => id));
  return rows.map((row) => ({ ...withIsoTimes(row), room: rooms.get(row.id) ?? { state: "none", reason: null } }));
}

export const listOwn = (userId: string) => findOwn(userId);

// Passes are out, but there is no room. Coordinators and admins can call the club about it.
export async function listWithoutRoom(): Promise<WithoutRoom[]> {
  const { id, name, organiser, phones } = eventColumns;
  const rows = await db
    .select({ id, name, organiser, phones, passes: passCount, takenPaise: taken })
    .from(events)
    .innerJoin(users, eq(users.id, events.organiserId))
    .leftJoin(bookings, roomOfEvent)
    .where(and(isNull(events.cancelledAt), isNull(bookings.id), sql`exists (select 1 from ${passes} where ${passes.eventId} = ${events.id})`))
    .orderBy(sql`${taken} desc`, sql`${passCount} desc`, asc(events.id))
    .limit(MOST_SHOWN);
  const rooms = await roomStates(rows.map(({ id }) => id));
  return rows.map((row) => ({ ...row, room: rooms.get(row.id) ?? { state: "none", reason: null } }));
}

export async function getEvent(userId: string, eventId: string): Promise<EventPage | undefined> {
  const [event] = await findOwn(userId, eq(events.id, eventId));
  if (!event) return undefined;
  const list = await db.select().from(guests).where(eq(guests.eventId, eventId)).orderBy(sql`lower(${guests.name})`, guests.id);
  const people = await db
    .select({
      id: passes.id,
      name: personName(),
      email: users.email,
      people: passes.people,
      paidPaise: sql<number>`coalesce(-${walletTransactions.amountPaise}, 0)`.mapWith(Number),
      checkedInAt: passes.checkedInAt,
    })
    .from(passes)
    .innerJoin(users, eq(users.id, passes.userId))
    .leftJoin(walletTransactions, eq(walletTransactions.id, passes.paymentId))
    .where(eq(passes.eventId, eventId))
    .orderBy(sql`lower(${personName()})`, passes.id);
  const helpers = await db
    .select({ id: users.id, name: personName(), email: users.email })
    .from(eventHelpers)
    .innerJoin(users, eq(users.id, eventHelpers.userId))
    .where(eq(eventHelpers.eventId, eventId))
    .orderBy(sql`lower(${personName()})`, users.id);
  return {
    ...event,
    guests: list.map(showGuest),
    people: people.map((person) => ({ ...person, checkedInAt: person.checkedInAt?.toISOString() ?? null })),
    helpers,
  };
}

type Details = z.output<typeof eventDetailsSchema>;

const priceText = (paise: number) => (paise > 0 ? formatRupees(paise) : "Free");

// An event the way people read it, for the activity log.
const readable = (event: Pick<typeof events.$inferSelect, "name" | "description" | "visibility" | "pricePaise" | "peoplePerPass" | "passLimit" | "passesPerPerson" | "extraPhones">) => ({
  Name: event.name,
  Description: event.description ?? "None",
  "Who can come": event.visibility === "public" ? "Everyone" : "Only people the club adds",
  Price: priceText(event.pricePaise),
  "People per pass": String(event.peoplePerPass),
  "Number of passes": String(event.passLimit ?? "No limit"),
  "Passes per person": String(event.passesPerPerson ?? "No limit"),
  "Extra numbers": event.extraPhones.join(", ") || "None",
});

const NEEDS_PHONE = "Add a contact number, so people can reach you about a public event";

// People who get a pass must be able to reach someone.
async function hasNumber(read: Pick<typeof db, "select">, userId: string, { visibility, extraPhones }: Details) {
  if (visibility === "private" || extraPhones.length > 0) return true;
  const [club] = await read.select({ phones: users.phones }).from(users).where(eq(users.id, userId));
  return (club?.phones.length ?? 0) > 0;
}

export async function addEvent(userId: string, details: Details): Promise<Outcome> {
  if (!(await hasNumber(db, userId, details))) return refuse(400, NEEDS_PHONE);
  return db.transaction(async (tx) => {
    const [added] = await tx.insert(events).values({ ...details, organiserId: userId }).returning({ id: events.id });
    if (!added) throw new Error("The event was not saved");
    await record(tx, { action: "events.add", eventId: added.id, details: `${details.visibility === "public" ? "Public" : "Private"}, ${priceText(details.pricePaise)}` });
    return { ok: true, id: added.id };
  });
}

// Locks an event for a change. Anyone who is getting a pass or asking for its room at this moment
// finishes first, or waits. "no key update" still lets rows that point to the event be added.
export async function lockOwn(tx: Transaction, userId: string, eventId: string) {
  const [event] = await tx.select().from(events).where(and(eq(events.id, eventId), isOwn(userId))).for("no key update");
  if (!event) return refuse(404, NO_EVENT);
  if (event.cancelledAt) return refuse(409, CANCELLED);
  const [room] = await tx.select().from(bookings).where(and(eq(bookings.eventId, eventId), eq(bookings.status, "approved")));
  if (room && room.endsAt <= new Date()) return refuse(409, OVER);
  return { ok: true as const, event, room };
}

export function changeEvent(userId: string, eventId: string, details: Details): Promise<Outcome> {
  return db.transaction(async (tx) => {
    const open = await lockOwn(tx, userId, eventId);
    if (!open.ok) return open;
    if (!(await hasNumber(tx, userId, details))) return refuse(400, NEEDS_PHONE);
    await tx.update(events).set(details).where(eq(events.id, eventId));
    const changes = changesBetween(readable(open.event), readable({ ...open.event, ...details }));
    if (changes.length > 0) await record(tx, { action: "events.change", eventId, changes });
    // Coordinators and the timeline show the booking under the name of the event.
    if (details.name !== open.event.name) {
      const purpose = details.name;
      await tx.update(flexibleRequests).set({ purpose }).where(and(eq(flexibleRequests.eventId, eventId), eq(flexibleRequests.status, "waiting")));
      await tx.update(bookings).set({ purpose }).where(and(eq(bookings.eventId, eventId), inArray(bookings.status, ["pending", "approved"])));
    }
    return { ok: true, id: eventId };
  });
}

// Stops people from getting passes, or lets them again. Passes already given out keep working.
export function setPassesOpen(userId: string, eventId: string, passesOpen: boolean): Promise<Outcome> {
  return db.transaction(async (tx) => {
    const open = await lockOwn(tx, userId, eventId);
    if (!open.ok) return open;
    await tx.update(events).set({ passesOpen }).where(eq(events.id, eventId));
    if (passesOpen !== open.event.passesOpen) await record(tx, { action: "events.passes-open", eventId, details: passesOpen ? "Started passes" : "Stopped passes" });
    return { ok: true, id: eventId };
  });
}

// Everything goes together: the room becomes free, and everyone who paid gets their money back.
export function cancelEvent(userId: string, eventId: string): Promise<Outcome> {
  return db.transaction(async (tx) => {
    const open = await lockOwn(tx, userId, eventId);
    if (!open.ok) return open;
    if (open.room && open.room.startsAt <= new Date()) return refuse(409, "This event has already started");
    await tx.update(events).set({ cancelledAt: new Date() }).where(eq(events.id, eventId));
    // Requests first: one that is getting its room right now is a booking by the time this has waited for it.
    await tx.update(flexibleRequests).set({ status: "withdrawn" }).where(and(eq(flexibleRequests.eventId, eventId), eq(flexibleRequests.status, "waiting")));
    await tx.update(bookings).set({ status: "cancelled" }).where(and(eq(bookings.eventId, eventId), inArray(bookings.status, ["pending", "approved"])));
    await record(tx, { action: "events.cancel", eventId, venueId: open.room?.venueId });
    await refundPasses(tx, and(eq(passes.eventId, eventId), isNotNull(passes.paymentId)));
    return { ok: true, id: eventId };
  });
}
