import type { BlockResult, Booking, BookingRules, BookingWindow, CalendarBooking, ChangeBookingSettings, CurrentUser, FestDates, NewBlock, NewBooking } from "@fest/shared";
import { and, asc, count, desc, eq, gt, inArray, isNull, lt, lte, ne, or, type SQL, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db, type Transaction } from "../../db";
import { dbErrorCode, OVERLAP } from "../../db/errors";
import { personName } from "../../db/person-name";
import { type Outcome, type Refusal, refuse } from "../../outcome";
import { shortTime, timeRange } from "../../short-time";
import { changesBetween, record } from "../activity/record";
import { bookings, events, festSettings, flexibleRequests, users, venues } from "../../db/schema";

const MOST_SHOWN = 200;
const REASON_BREAK = "; "; // between the reasons of blocks that were merged
export const takesRoom: ("approved" | "blocked")[] = ["approved", "blocked"];

const requester = alias(users, "requester");
const decider = alias(users, "decider");
const other = alias(bookings, "other");

// Two times overlap when each starts before the other ends.
const clashes = sql<boolean>`exists (
  select 1 from ${bookings} as "other"
  where ${other.venueId} = ${bookings.venueId} and ${other.id} <> ${bookings.id} and ${other.status} in ('approved', 'blocked')
    and ${other.startsAt} < ${bookings.endsAt} and ${other.endsAt} > ${bookings.startsAt}
)`;

async function findBookings(where: SQL | undefined, order: SQL): Promise<Booking[]> {
  const rows = await db
    .select({
      booking: bookings,
      venue: venues,
      requestedBy: { id: requester.id, name: personName(requester) },
      decidedBy: sql<string | null>`${personName(decider)}`,
      clashes,
      flexible: sql<boolean>`exists (select 1 from ${flexibleRequests} where ${flexibleRequests.bookingId} = ${bookings.id})`,
    })
    .from(bookings)
    .innerJoin(venues, eq(venues.id, bookings.venueId))
    .innerJoin(requester, eq(requester.id, bookings.requestedBy))
    .leftJoin(decider, eq(decider.id, bookings.decidedBy))
    .where(where)
    .orderBy(order, bookings.id)
    .limit(MOST_SHOWN);

  return rows.map(({ booking, venue, requestedBy, decidedBy, clashes, flexible }) => ({
    id: booking.id,
    venue,
    requestedBy,
    purpose: booking.purpose,
    headcount: booking.headcount,
    requirements: booking.requirements,
    startsAt: booking.startsAt.toISOString(),
    endsAt: booking.endsAt.toISOString(),
    status: booking.status,
    decidedBy,
    rejectionReason: booking.rejectionReason,
    approvalNote: booking.approvalNote,
    cancellationReason: booking.cancellationReason,
    clashes,
    flexible,
  }));
}

export const listOwn = (userId: string) => findBookings(and(eq(bookings.requestedBy, userId), ne(bookings.status, "blocked")), desc(bookings.startsAt));

// Requests that can still be decided, the soonest first.
export const listWaiting = () =>
  findBookings(and(eq(bookings.status, "pending"), gt(bookings.startsAt, new Date())), asc(bookings.startsAt));

export const listDecided = () =>
  findBookings(inArray(bookings.status, ["approved", "rejected"]), desc(bookings.decidedAt));

export async function festTimes() {
  const [settings] = await db.select().from(festSettings);
  if (!settings) throw new Error("fest_settings has no row. The migration adds it");
  return { opens: settings.bookingsOpenAt, closes: settings.bookingsCloseAt, flexible: settings.flexibleBookings, accepting: settings.acceptingRequests };
}

// Only the dates: this is what people see before signing in.
export async function getFestDates(): Promise<FestDates> {
  const { opensAt, closesAt } = await getRules();
  return { opensAt, closesAt };
}

export async function getRules(): Promise<BookingRules> {
  const { opens, closes, flexible, accepting } = await festTimes();
  return { opensAt: opens.toISOString(), closesAt: closes.toISOString(), flexible, accepting };
}

// Requests of either kind that can still be decided.
async function countWaiting(read: Pick<typeof db, "$count"> = db): Promise<number> {
  const now = new Date();
  return (
    (await read.$count(flexibleRequests, and(eq(flexibleRequests.status, "waiting"), gt(flexibleRequests.latestEnd, now)))) +
    (await read.$count(bookings, and(eq(bookings.status, "pending"), gt(bookings.startsAt, now))))
  );
}

export async function getSettings() {
  const { flexible, accepting } = await festTimes();
  return { flexible, accepting, waiting: await countWaiting() };
}

// Stops or starts requests, and switches between flexible and normal ones. "update" waits for
// requests that are being saved right now, and makes later ones wait, so none can slip through.
export function saveSettings({ flexible, accepting }: ChangeBookingSettings): Promise<{ ok: true } | Refusal> {
  return db.transaction(async (tx) => {
    const [now] = await tx.select().from(festSettings).for("update");
    if (!now) throw new Error("fest_settings has no row. The migration adds it");
    const switches = flexible !== undefined && flexible !== now.flexibleBookings;
    const waiting = switches ? await countWaiting(tx) : 0;
    if (waiting > 0) {
      return refuse(409, `${waiting} ${waiting === 1 ? "request is" : "requests are"} still waiting. Decide on every request before switching`);
    }
    const next = { flexibleBookings: flexible ?? now.flexibleBookings, acceptingRequests: accepting ?? now.acceptingRequests };
    await tx.update(festSettings).set(next);
    const readable = (settings: typeof next) => ({ "Request type": settings.flexibleBookings ? "Flexible" : "Normal", "New requests": settings.acceptingRequests ? "Accepted" : "Stopped" });
    const changes = changesBetween(readable(now), readable(next));
    if (changes.length > 0) await record(tx, { action: "settings.requests", changes });
    return { ok: true };
  });
}

// Call this before saving a request, in the same transaction: "share" keeps an admin from
// stopping or switching until the request is saved.
export async function refuseIfClosed(tx: Transaction, wanted: "flexible" | "normal"): Promise<Refusal | undefined> {
  const [now] = await tx.select().from(festSettings).for("share");
  if (!now?.acceptingRequests) return refuse(409, "Room requests are stopped right now");
  if (now.flexibleBookings === (wanted === "flexible")) return undefined;
  return refuse(409, "An admin just changed how rooms are requested. Open the form again");
}

// The event that a room is asked for. It must be theirs, and have no room or waiting request.
// The lock makes two requests for one event wait for each other.
export async function eventToBook(tx: Transaction, userId: string, eventId: string) {
  const [event] = await tx.select().from(events).where(and(eq(events.id, eventId), eq(events.organiserId, userId))).for("no key update");
  if (!event) return refuse(404, "This event does not exist");
  if (event.cancelledAt) return refuse(409, "This event was cancelled");
  // Requests that nobody decided in time would otherwise be in the way for ever.
  const now = new Date();
  await tx.update(bookings).set({ status: "cancelled" }).where(and(eq(bookings.eventId, eventId), eq(bookings.status, "pending"), lte(bookings.startsAt, now)));
  await tx
    .update(flexibleRequests)
    .set({ status: "withdrawn" })
    .where(and(eq(flexibleRequests.eventId, eventId), eq(flexibleRequests.status, "waiting"), lte(flexibleRequests.latestEnd, now)));

  const [booking] = await tx.select().from(bookings).where(and(eq(bookings.eventId, eventId), inArray(bookings.status, ["pending", "approved"])));
  if (booking?.status === "approved") return refuse(409, "This event already has a room");
  const waiting = await tx.$count(flexibleRequests, and(eq(flexibleRequests.eventId, eventId), eq(flexibleRequests.status, "waiting")));
  if (booking || waiting > 0) return refuse(409, "This event is already waiting for a room");
  return { ok: true as const, event };
}

// A normal request: one room, one time. It still needs someone to approve it.
export async function addBooking(userId: string, wanted: NewBooking): Promise<Outcome> {
  const startsAt = new Date(wanted.startsAt);
  const endsAt = new Date(wanted.endsAt);
  const { opens, closes } = await festTimes();
  if (startsAt < opens || endsAt > closes) return refuse(400, "Rooms can only be booked during the fest");
  if (startsAt <= new Date()) return refuse(400, "The start has already passed");

  return db.transaction(async (tx) => {
    const closed = await refuseIfClosed(tx, "normal");
    if (closed) return closed;
    const open = await eventToBook(tx, userId, wanted.eventId);
    if (!open.ok) return open;
    const [room] = await tx.select().from(venues).where(and(eq(venues.id, wanted.venueId), isNull(venues.deletedAt))).for("key share"); // waits for someone deleting it
    if (!room) return refuse(404, "This room no longer exists");
    if (wanted.headcount > room.capacity) return refuse(400, `${room.name} holds only ${room.capacity} people`);
    // Only saves everyone a pointless request. What prevents a double booking is bookings_no_overlap.
    const taken = await tx.$count(
      bookings,
      and(eq(bookings.venueId, room.id), inArray(bookings.status, takesRoom), lt(bookings.startsAt, endsAt), gt(bookings.endsAt, startsAt)),
    );
    if (taken > 0) return refuse(409, `${room.name} is already booked or blocked for part of this time`);
    const [added] = await tx
      .insert(bookings)
      .values({
        venueId: room.id, requestedBy: userId, eventId: open.event.id, purpose: open.event.name, headcount: wanted.headcount,
        requirements: wanted.requirements || null, startsAt, endsAt,
      })
      .returning({ id: bookings.id });
    if (!added) throw new Error("The request was not saved");
    await record(tx, { action: "rooms.request", eventId: open.event.id, venueId: room.id, details: `${timeRange(startsAt, endsAt)}, ${wanted.headcount} people` });
    return { ok: true, id: added.id };
  });
}

// Returns how many bookings that still matter are now outside the new times.
export async function saveWindow(wanted: BookingWindow): Promise<number> {
  const opens = new Date(wanted.opensAt);
  const closes = new Date(wanted.closesAt);
  await db.transaction(async (tx) => {
    const [before] = await tx.select().from(festSettings).for("update");
    await tx.update(festSettings).set({ bookingsOpenAt: opens, bookingsCloseAt: closes });
    if (!before) return;
    const changes = changesBetween({ Start: shortTime(before.bookingsOpenAt), End: shortTime(before.bookingsCloseAt) }, { Start: shortTime(opens), End: shortTime(closes) });
    if (changes.length > 0) await record(tx, { action: "settings.hours", changes });
  });
  const [outside] = await db
    .select({ total: count() })
    .from(bookings)
    .where(
      and(
        inArray(bookings.status, ["pending", "approved"]),
        gt(bookings.endsAt, new Date()),
        or(lt(bookings.startsAt, opens), gt(bookings.endsAt, closes)),
      ),
    );
  return outside?.total ?? 0;
}

// Everything booked or requested during the fest, for the timeline.
export async function listCalendar(viewer: CurrentUser): Promise<CalendarBooking[]> {
  const { opens, closes } = await festTimes();
  const rows = await db
    .select({ booking: bookings, name: requester.displayName, visibility: events.visibility })
    .from(bookings)
    .innerJoin(requester, eq(requester.id, bookings.requestedBy))
    .leftJoin(events, eq(events.id, bookings.eventId))
    .where(
      and(
        inArray(bookings.status, [...takesRoom, "pending"]),
        lt(bookings.startsAt, closes),
        gt(bookings.endsAt, opens),
      ),
    )
    .orderBy(asc(bookings.startsAt), bookings.id);

  return rows.map(({ booking, name, visibility }) => {
    const status = booking.status === "approved" || booking.status === "blocked" ? booking.status : "pending";
    return {
      id: booking.id,
      venueId: booking.venueId,
      startsAt: booking.startsAt.toISOString(),
      endsAt: booking.endsAt.toISOString(),
      status,
      // What a private event is called is only for its club and the people who give out rooms.
      purpose: status === "pending" || (visibility === "private" && !viewer.permissions.canApproveBookings && booking.requestedBy !== viewer.id) ? null : booking.purpose,
      requestedBy: status === "approved" ? name : null,
    };
  });
}

type Decision = { status: "approved"; note: string | null } | { status: "rejected"; reason: string };

export async function decideBooking(id: string, deciderId: string, decision: Decision): Promise<Outcome> {
  try {
    const decided = await db.transaction(async (tx) => {
      // Decisions about one venue wait for each other here. Without this, two approvals at the
      // same moment could each wait for the other one to finish.
      await tx
        .select({ id: venues.id })
        .from(venues)
        .where(inArray(venues.id, tx.select({ id: bookings.venueId }).from(bookings).where(eq(bookings.id, id))))
        .for("no key update");
      // The conditions are part of the update itself, so nothing can change between
      // checking the request and deciding it.
      const [row] = await tx
        .update(bookings)
        .set({
          status: decision.status,
          decidedBy: deciderId,
          decidedAt: new Date(),
          rejectionReason: decision.status === "rejected" ? decision.reason : null,
          approvalNote: decision.status === "approved" ? decision.note : null,
        })
        .where(
          and(
            eq(bookings.id, id),
            eq(bookings.status, "pending"),
            ne(bookings.requestedBy, deciderId),
            gt(bookings.startsAt, new Date()),
          ),
        )
        .returning();
      if (row) {
        await record(tx, {
          action: decision.status === "approved" ? "rooms.approve" : "rooms.reject",
          personId: row.requestedBy,
          eventId: row.eventId,
          venueId: row.venueId,
          details: [timeRange(row.startsAt, row.endsAt), row.rejectionReason, row.approvalNote && `Note: ${row.approvalNote}`].filter(Boolean).join(" · "),
        });
      }
      return row;
    });
    if (decided) return { ok: true, id };
  } catch (err) {
    // The bookings_no_overlap rule in PostgreSQL said no.
    if (dbErrorCode(err) !== OVERLAP) throw err;
    return refuse(409, "The room is already booked or blocked for part of this time");
  }

  // Nothing was updated, so work out why.
  const [booking] = await db.select().from(bookings).where(eq(bookings.id, id));
  if (!booking) return refuse(404, "This request no longer exists");
  if (booking.requestedBy === deciderId) return refuse(403, "Someone else has to decide your own request");
  if (booking.status !== "pending") return refuse(409, `This request was already ${booking.status}`);
  return refuse(409, "The time of this request has already started");
}

// Only your own, and only before it starts. The time becomes free again.
export async function cancelBooking(id: string, userId: string): Promise<Outcome> {
  const own = and(eq(bookings.id, id), eq(bookings.requestedBy, userId), ne(bookings.status, "blocked"));
  const cancelled = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(bookings)
      .set({ status: "cancelled" })
      .where(and(own, inArray(bookings.status, ["pending", "approved"]), gt(bookings.startsAt, new Date())))
      .returning();
    // Only an approved one has a decision. Giving up a waiting request is no news for people with a pass.
    if (row) await record(tx, { action: row.decidedAt ? "rooms.cancel" : "rooms.withdraw", eventId: row.eventId, venueId: row.venueId, details: timeRange(row.startsAt, row.endsAt) });
    return row;
  });
  if (cancelled) return { ok: true, id };

  const [booking] = await db.select().from(bookings).where(own);
  if (!booking) return refuse(404, "This booking no longer exists");
  if (booking.status === "rejected" || booking.status === "cancelled") {
    return refuse(409, `This booking was already ${booking.status}`);
  }
  return refuse(409, "This booking has already started");
}

// A coordinator or admin takes back an approved booking. It is kept as cancelled, with the reason.
export async function deleteBooking(id: string, deciderId: string, reason: string): Promise<Outcome> {
  const deleted = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(bookings)
      .set({ status: "cancelled", cancellationReason: reason })
      .where(and(eq(bookings.id, id), eq(bookings.status, "approved"), ne(bookings.requestedBy, deciderId), gt(bookings.startsAt, new Date())))
      .returning();
    if (row) {
      const details = `${timeRange(row.startsAt, row.endsAt)} · ${reason}`;
      await record(tx, { action: "rooms.cancel", personId: row.requestedBy, eventId: row.eventId, venueId: row.venueId, details });
    }
    return row;
  });
  if (deleted) return { ok: true, id };

  const [booking] = await db.select().from(bookings).where(eq(bookings.id, id));
  if (!booking || booking.status === "blocked") return refuse(404, "This booking no longer exists");
  if (booking.requestedBy === deciderId) return refuse(403, "Cancel your own booking under My requests");
  if (booking.status !== "approved") return refuse(409, `This booking is ${booking.status}`);
  return refuse(409, "This booking has already started");
}

// Blocks every chosen room, or none of them. Approved bookings in the way are cancelled only
// if the admin has already seen and agreed to each one; otherwise they are sent back.
export async function blockRooms(adminId: string, wanted: NewBlock): Promise<({ ok: true } & BlockResult) | Refusal> {
  const { opens, closes } = await festTimes();
  const endsAt = new Date(wanted.endsAt);
  if (new Date(wanted.startsAt) < opens || endsAt > closes) return refuse(400, "Rooms can only be blocked during the fest");
  if (endsAt <= new Date()) return refuse(400, "This time is already over");
  // A block never reaches into the past, so bookings that are finished stay as they were.
  const startsAt = new Date(Math.max(Date.parse(wanted.startsAt), Date.now()));

  const venueIds = [...new Set(wanted.venueIds)];
  return db.transaction(async (tx) => {
    // Approvals wait for these rows too, so nothing can be approved while we check and save.
    // Always in the same order, so that two admins cannot each wait for the other.
    const rooms = await tx.select().from(venues).where(and(inArray(venues.id, venueIds), isNull(venues.deletedAt))).orderBy(venues.id).for("no key update");
    if (rooms.length < venueIds.length) return refuse(404, "One of these rooms no longer exists");

    const inThisTime = and(
      inArray(bookings.venueId, venueIds),
      lt(bookings.startsAt, endsAt),
      gt(bookings.endsAt, startsAt),
    );
    const taken = await tx
      .select({
        booking: bookings,
        venue: venues.name,
        requestedBy: personName(requester),
      })
      .from(bookings)
      .innerJoin(venues, eq(venues.id, bookings.venueId))
      .innerJoin(requester, eq(requester.id, bookings.requestedBy))
      .where(and(inThisTime, eq(bookings.status, "approved")))
      .orderBy(venues.name, bookings.startsAt);

    const agreed = new Set(wanted.cancelIds);
    if (taken.some(({ booking }) => !agreed.has(booking.id))) {
      const inTheWay = taken.map(({ booking, venue, requestedBy }) => ({
        id: booking.id,
        venue,
        purpose: booking.purpose,
        requestedBy,
        startsAt: booking.startsAt.toISOString(),
        endsAt: booking.endsAt.toISOString(),
      }));
      return { ok: true, blocked: false, inTheWay };
    }

    // Only the ones found above: agreeing to a booking somewhere else does nothing.
    const toCancel = taken.map(({ booking }) => booking.id);
    if (toCancel.length > 0) {
      await tx
        .update(bookings)
        .set({ status: "cancelled", cancellationReason: wanted.reason })
        .where(and(inArray(bookings.id, toCancel), eq(bookings.status, "approved")));
      await record(
        tx,
        taken.map(({ booking }) => ({
          action: "rooms.cancel",
          personId: booking.requestedBy,
          eventId: booking.eventId,
          venueId: booking.venueId,
          details: `${timeRange(booking.startsAt, booking.endsAt)} · To block the room: ${wanted.reason}`,
        })),
      );
    }

    // Blocks that overlap the new one are replaced by a single block that covers them all:
    // 1-3 and 2-4 become 1-4.
    const old = await tx
      .delete(bookings)
      .where(and(inThisTime, eq(bookings.status, "blocked")))
      .returning();
    await tx.insert(bookings).values(
      rooms.map((room) => {
        const merged = old
          .filter(({ venueId }) => venueId === room.id)
          .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
        const reasons = merged.flatMap(({ purpose }) => purpose.split(REASON_BREAK));
        return {
          venueId: room.id,
          requestedBy: adminId,
          purpose: [...new Set([...reasons, wanted.reason])].join(REASON_BREAK),
          headcount: room.capacity, // the whole room
          startsAt: new Date(Math.min(startsAt.getTime(), ...merged.map((block) => block.startsAt.getTime()))),
          endsAt: new Date(Math.max(endsAt.getTime(), ...merged.map((block) => block.endsAt.getTime()))),
          status: "blocked" as const,
        };
      }),
    );
    await record(tx, rooms.map((room) => ({ action: "rooms.block", venueId: room.id, details: `${timeRange(startsAt, endsAt)} · ${wanted.reason}` })));
    return { ok: true, blocked: true, inTheWay: [] };
  });
}

export async function unblockRoom(id: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [removed] = await tx.delete(bookings).where(and(eq(bookings.id, id), eq(bookings.status, "blocked"))).returning();
    if (removed) await record(tx, { action: "rooms.unblock", venueId: removed.venueId, details: `${timeRange(removed.startsAt, removed.endsAt)} · ${removed.purpose}` });
    return removed !== undefined;
  });
}
