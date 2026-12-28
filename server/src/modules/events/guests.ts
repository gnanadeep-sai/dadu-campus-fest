import { createHash, randomBytes } from "node:crypto";
import { type answerInvitationSchema, type guestDetailsSchema, type Invitation, MAX_GUESTS } from "@fest/shared";
import { and, eq, isNull } from "drizzle-orm";
import type { z } from "zod";
import { db } from "../../db";
import { dbErrorCode, UNIQUE_VIOLATION } from "../../db/errors";
import { bookings, events, guests, passes, users, venues } from "../../db/schema";
import { type Outcome, refuse, type Refusal } from "../bookings/bookings";
import { guestPass } from "../passes/passes";
import { eventColumns, openEvent, roomOfEvent, showGuest, withIsoTimes } from "./events";

const NO_GUEST = "This guest is no longer on the list";
const SAME_EMAIL = "Someone with this email is already on the list";

const hashCode = (code: string) => createHash("sha256").update(code).digest("hex");
const newCode = () => randomBytes(32).toString("base64url");

type Details = z.output<typeof guestDetailsSchema>;
type WithCode = { ok: true; code: string } | Refusal;

function toRow({ arrivesAt, ...details }: Details) {
  return { ...details, arrivesAt: arrivesAt ? new Date(arrivesAt) : null };
}
const arrivesTooLate = ({ arrivesAt }: Details, endsAt: string | null) =>
  arrivesAt !== null && endsAt !== null && Date.parse(arrivesAt) >= Date.parse(endsAt);
const TOO_LATE = "They have to arrive before the event ends";

// Returns the code for the private link. This is the only time anyone can see it.
export async function addGuest(userId: string, eventId: string, details: Details): Promise<WithCode> {
  const open = await openEvent(userId, eventId);
  if (!open.ok) return open;
  if (open.event.invited >= MAX_GUESTS) return refuse(409, `An event can have at most ${MAX_GUESTS} guests`);
  if (arrivesTooLate(details, open.event.endsAt)) return refuse(400, TOO_LATE);
  const code = newCode();
  try {
    await db.insert(guests).values({ ...toRow(details), eventId, linkHash: hashCode(code) });
  } catch (err) {
    if (dbErrorCode(err) === UNIQUE_VIOLATION) return refuse(409, SAME_EMAIL);
    throw err;
  }
  return { ok: true, code };
}

const unusedPassOf = (guestId: string) => and(eq(passes.guestId, guestId), isNull(passes.checkedInAt));

const oneGuest = (eventId: string, guestId: string) => and(eq(guests.id, guestId), eq(guests.eventId, eventId));

export async function changeGuest(userId: string, eventId: string, guestId: string, details: Details): Promise<Outcome> {
  const open = await openEvent(userId, eventId);
  if (!open.ok) return open;
  if (arrivesTooLate(details, open.event.endsAt)) return refuse(400, TOO_LATE);
  try {
    const [changed] = await db.update(guests).set(toRow(details)).where(oneGuest(eventId, guestId)).returning({ id: guests.id });
    return changed ? { ok: true, id: changed.id } : refuse(404, NO_GUEST);
  } catch (err) {
    if (dbErrorCode(err) === UNIQUE_VIOLATION) return refuse(409, SAME_EMAIL);
    throw err;
  }
}

// For a lost link, or one that reached the wrong person: the old one stops working at once.
export async function replaceLink(userId: string, eventId: string, guestId: string): Promise<WithCode> {
  const open = await openEvent(userId, eventId);
  if (!open.ok) return open;
  const code = newCode();
  return db.transaction(async (tx) => {
    const [changed] = await tx
      .update(guests)
      .set({ linkHash: hashCode(code) })
      .where(oneGuest(eventId, guestId))
      .returning({ id: guests.id });
    if (!changed) return refuse(404, NO_GUEST);
    // Whoever had the old link has seen the pass too. The new link gets a new one.
    await tx.delete(passes).where(unusedPassOf(guestId));
    return { ok: true, code };
  });
}

export async function removeGuest(userId: string, eventId: string, guestId: string): Promise<Outcome> {
  const open = await openEvent(userId, eventId);
  if (!open.ok) return open;
  return db.transaction(async (tx) => {
    const [guest] = await tx.select().from(guests).where(oneGuest(eventId, guestId)).for("update");
    if (!guest) return refuse(404, NO_GUEST);
    await tx.delete(passes).where(unusedPassOf(guestId));
    const [used] = await tx.select().from(passes).where(eq(passes.guestId, guestId));
    if (used) return refuse(409, "This guest was already let in, so they stay on the list");
    await tx.delete(guests).where(eq(guests.id, guestId));
    return { ok: true, id: guestId };
  });
}

// Whoever has the link is the guest. No account is needed, and a wrong code finds nothing.
export async function readInvitation(code: string): Promise<Invitation | undefined> {
  const [row] = await db
    .select({ guest: guests, cancelledAt: events.cancelledAt, ...eventColumns })
    .from(guests)
    .innerJoin(events, eq(events.id, guests.eventId))
    .innerJoin(users, eq(users.id, events.organiserId))
    .leftJoin(bookings, roomOfEvent)
    .leftJoin(venues, eq(venues.id, bookings.venueId))
    .where(eq(guests.linkHash, hashCode(code)));
  if (!row) return undefined;

  const { guest: guestRow, cancelledAt, id: _eventId, ...event } = row;
  const { startsAt, endsAt } = event;
  const now = new Date();
  const { id: _guestId, email: _email, ...guest } = showGuest(guestRow);
  return {
    event: withIsoTimes(event),
    state: cancelledAt ? "cancelled" : endsAt && endsAt <= now ? "over" : startsAt && startsAt <= now ? "started" : "open",
    guest,
    pass: guest.status === "accepted" ? await guestPass(guestRow.id) : null,
  };
}

export const NO_INVITATION = "This invitation link does not work. Ask the organisers for a new one";

// Guests may change their mind until the event starts.
export async function answerInvitation({ code, answer, message }: z.output<typeof answerInvitationSchema>): Promise<Outcome> {
  const invitation = await readInvitation(code);
  if (!invitation) return refuse(404, NO_INVITATION);
  if (invitation.state === "cancelled") return refuse(409, "This event was cancelled");
  if (invitation.state !== "open") return refuse(409, "This event has already started");
  return db.transaction(async (tx) => {
    const [guest] = await tx.select().from(guests).where(eq(guests.linkHash, hashCode(code))).for("update");
    if (!guest) return refuse(404, NO_INVITATION);
    if (answer === "declined") {
      await tx.delete(passes).where(unusedPassOf(guest.id));
      const [used] = await tx.select().from(passes).where(eq(passes.guestId, guest.id));
      if (used) return refuse(409, "You were already let in");
    }
    await tx.update(guests).set({ status: answer, message, answeredAt: new Date() }).where(eq(guests.id, guest.id));
    return { ok: true, id: guest.id };
  });
}
