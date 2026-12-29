import { type GuestList, type GuestPass, LINES_PER_PAGE, pagesFor } from "@fest/shared";
import { and, asc, desc, eq, ilike, isNull, ne, type SQL, sql } from "drizzle-orm";
import { db } from "../../db";
import { bookings, events, guests, users, venues } from "../../db/schema";
import { type Outcome, refuse } from "../../outcome";
import { randomCode } from "../../random-code";
import { record } from "../activity/record";
import { isMadeUp } from "../auth/demo";
import { eventColumns, notOver, roomOfEvent } from "../events/events";
import { emailGuest } from "./email";
import { showGuest } from "./show";

// Anyone can open the demo admin, so it only ever sees and decides about made-up guests.
export const within = (madeUpOnly: boolean) => (madeUpOnly ? ilike(guests.email, "%@example.com") : undefined);

// What guests and the main gate see. The name of the guest comes from the guest itself.
const cardColumns = {
  event: eventColumns.name,
  club: eventColumns.organiser,
  phones: eventColumns.phones,
  room: eventColumns.venue,
};

export const guestsWithEvent = () =>
  db
    .select({ guest: guests, cancelledAt: events.cancelledAt, endsAt: eventColumns.endsAt, ...cardColumns })
    .from(guests)
    .innerJoin(events, eq(events.id, guests.eventId))
    .innerJoin(users, eq(users.id, events.organiserId))
    .leftJoin(bookings, roomOfEvent)
    .leftJoin(venues, eq(venues.id, bookings.venueId))
    .$dynamic();

export async function listGuests(list: "waiting" | "decided", madeUpOnly: boolean, askedPage: number): Promise<GuestList> {
  const isWaiting = list === "waiting";
  const where: SQL | undefined = isWaiting
    ? and(eq(guests.status, "waiting"), isNull(events.cancelledAt), notOver(), within(madeUpOnly)) // too late for the others
    : and(ne(guests.status, "waiting"), within(madeUpOnly));
  const [counted] = await db
    .select({ total: sql<number>`count(*)`.mapWith(Number) })
    .from(guests)
    .innerJoin(events, eq(events.id, guests.eventId))
    .leftJoin(bookings, roomOfEvent)
    .where(where);
  const place = pagesFor(counted?.total ?? 0, askedPage);
  const rows = await guestsWithEvent()
    .where(where)
    .orderBy(isWaiting ? asc(guests.askedAt) : desc(guests.decidedAt), guests.id)
    .limit(LINES_PER_PAGE)
    .offset((place.page - 1) * LINES_PER_PAGE);
  return {
    ...place,
    guests: rows.map(({ guest, event, club, phones, room }) => ({ ...showGuest(guest), event, club, phones, room, askedAt: guest.askedAt.toISOString(), code: guest.code })),
  };
}

interface Decision {
  guestId: string;
  askedAt: string; // of the request the admin saw
  adminId: string;
  madeUpOnly: boolean;
}

// Changes the request only if nobody decided it and the club did not change it in the meantime.
async function decide({ guestId, askedAt, adminId, madeUpOnly }: Decision, changes: Partial<typeof guests.$inferInsert>): Promise<Outcome> {
  const one = and(eq(guests.id, guestId), within(madeUpOnly));
  const decided = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(guests)
      .set({ ...changes, decidedBy: adminId, decidedAt: new Date() })
      .where(
        and(
          one,
          eq(guests.status, "waiting"),
          eq(guests.askedAt, new Date(askedAt)),
          sql`exists (select 1 from ${events} where ${events.id} = ${guests.eventId} and ${events.cancelledAt} is null)`,
        ),
      )
      .returning({ id: guests.id, name: guests.name, eventId: guests.eventId });
    if (!row) return undefined;
    const [event] = await tx.select({ club: events.organiserId }).from(events).where(eq(events.id, row.eventId));
    await record(tx, {
      action: changes.status === "approved" ? "guests.approve" : "guests.reject",
      personId: event?.club,
      eventId: row.eventId,
      details: [row.name, changes.rejectionReason].filter(Boolean).join(" · "),
    });
    return row;
  });
  if (decided) return { ok: true, id: decided.id };
  const [guest] = await guestsWithEvent().where(one);
  if (!guest) return refuse(404, "The club took this request back");
  if (guest.cancelledAt) return refuse(409, "This event was cancelled");
  return refuse(409, guest.guest.status === "waiting" ? "The club just changed this request. Look at it again" : `This request was already ${guest.guest.status}`);
}

export const rejectGuest = (decision: Decision, rejectionReason: string) => decide(decision, { status: "rejected", rejectionReason });

interface Revocation {
  guestId: string;
  adminId: string;
  madeUpOnly: boolean;
  reason: string;
}

// The QR of an approved guest stops working. Not once they are in: a QR lets them in only once.
export async function revokeGuest({ guestId, adminId, madeUpOnly, reason }: Revocation): Promise<Outcome> {
  const one = and(eq(guests.id, guestId), within(madeUpOnly));
  const revoked = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(guests)
      .set({ status: "revoked", rejectionReason: reason, decidedBy: adminId, decidedAt: new Date() })
      .where(and(one, eq(guests.status, "approved"), isNull(guests.arrivedAt)))
      .returning();
    if (!row) return undefined;
    const [event] = await tx.select({ club: events.organiserId }).from(events).where(eq(events.id, row.eventId));
    await record(tx, { action: "guests.revoke", personId: event?.club, eventId: row.eventId, details: `${row.name} · ${reason}` });
    return row;
  });
  if (revoked) return { ok: true, id: revoked.id };
  const [guest] = await db.select().from(guests).where(one);
  if (!guest) return refuse(404, "The club took this guest off its list");
  if (guest.arrivedAt) return refuse(409, "This guest has already arrived");
  return refuse(409, guest.status === "revoked" ? "This QR was already revoked" : "This guest is not approved");
}

type Sent = { ok: true; emailProblem: string | null } | Extract<Outcome, { ok: false }>;

// The email goes out after the approval is saved, so a problem with it never undoes the approval.
export async function approveGuest(decision: Decision): Promise<Sent> {
  const outcome = await decide(decision, { status: "approved", code: randomCode() });
  return outcome.ok ? sendPass(decision.guestId, decision.madeUpOnly) : outcome;
}

export async function sendPass(guestId: string, madeUpOnly: boolean): Promise<Sent> {
  const [row] = await guestsWithEvent().where(and(eq(guests.id, guestId), within(madeUpOnly)));
  if (!row?.guest.code || row.guest.status !== "approved") return refuse(404, "This guest is not approved");
  const { guest, cancelledAt, endsAt: _endsAt, ...card } = row;
  if (cancelledAt) return refuse(409, "This event was cancelled");
  if (isMadeUp(guest.email)) return { ok: true, emailProblem: "No email was sent, because this is a made-up address" };
  const emailProblem = await emailGuest({ ...card, name: guest.name, email: guest.email, code: row.guest.code });
  if (!emailProblem) {
    await db.transaction(async (tx) => {
      await tx.update(guests).set({ emailedAt: new Date() }).where(eq(guests.id, guestId));
      await record(tx, { action: "guests.email", eventId: guest.eventId, details: guest.name });
    });
  }
  return { ok: true, emailProblem };
}

// Whoever has the link from the email is the guest. It always shows the room as it is now.
export async function readPass(code: string): Promise<GuestPass | undefined> {
  const [row] = await guestsWithEvent().where(eq(guests.code, code));
  if (!row) return undefined;
  const { guest, cancelledAt, event, club, phones, room } = row;
  return { name: guest.name, event, club, phones, room, cancelled: cancelledAt !== null, revoked: guest.status === "revoked", code, arrivedAt: guest.arrivedAt?.toISOString() ?? null };
}
