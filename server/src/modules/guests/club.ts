import { type CurrentUser, type guestDetailsSchema, MAX_GUESTS } from "@fest/shared";
import { and, eq, inArray, isNull } from "drizzle-orm";
import type { z } from "zod";
import { db } from "../../db";
import { dbErrorCode, UNIQUE_VIOLATION } from "../../db/errors";
import { guests } from "../../db/schema";
import { type Outcome, refuse } from "../../outcome";
import { record } from "../activity/record";
import { isDemoAccount, isMadeUp } from "../auth/demo";
import { lockOwn } from "../events/events";

// What a club can do with the guests of its own event.
type Details = z.output<typeof guestDetailsSchema>;
const NO_GUEST = "This guest is no longer on the list";

const oneGuest = (eventId: string, guestId: string) => and(eq(guests.id, guestId), eq(guests.eventId, eventId));

// Anyone can open the demo club, so it must never make us send an email to a real person.
const isTooReal = (club: CurrentUser, { email }: Details) => isDemoAccount(club.email) && !isMadeUp(email);
const DEMO_LIMIT = "The demo club can only ask for made-up people (@example.com)";

async function emailOnce(save: () => Promise<Outcome>): Promise<Outcome> {
  try {
    return await save();
  } catch (err) {
    if (dbErrorCode(err) === UNIQUE_VIOLATION) return refuse(409, "Someone with this email is already on the list");
    throw err;
  }
}

export async function addGuest(club: CurrentUser, eventId: string, details: Details): Promise<Outcome> {
  if (isTooReal(club, details)) return refuse(409, DEMO_LIMIT);
  return emailOnce(() =>
    db.transaction(async (tx) => {
      const open = await lockOwn(tx, club.id, eventId);
      if (!open.ok) return open;
      if ((await tx.$count(guests, eq(guests.eventId, eventId))) >= MAX_GUESTS) return refuse(409, `An event can have at most ${MAX_GUESTS} guests`);
      const [added] = await tx.insert(guests).values({ ...details, eventId, askedAt: new Date() }).returning({ id: guests.id });
      if (!added) throw new Error("The guest was not saved");
      await record(tx, { action: "guests.ask", eventId, details: `${details.name} · ${details.reason}` });
      return { ok: true, id: added.id };
    }),
  );
}

// A changed request is a new one for the admin, also after a rejection or once the QR was
// revoked. The old QR never works again. An approved one stays as
// it is, because it is what the admin agreed to.
export async function changeGuest(club: CurrentUser, eventId: string, guestId: string, details: Details): Promise<Outcome> {
  if (isTooReal(club, details)) return refuse(409, DEMO_LIMIT);
  return emailOnce(() =>
    db.transaction(async (tx) => {
      const open = await lockOwn(tx, club.id, eventId);
      if (!open.ok) return open;
      const [changed] = await tx
        .update(guests)
        .set({ ...details, askedAt: new Date(), status: "waiting", decidedBy: null, decidedAt: null, rejectionReason: null, code: null, emailedAt: null })
        .where(and(oneGuest(eventId, guestId), inArray(guests.status, ["waiting", "rejected", "revoked"])))
        .returning({ id: guests.id });
      if (changed) {
        await record(tx, { action: "guests.change", eventId, details: details.name });
        return { ok: true, id: changed.id };
      }
      const [approved] = await tx.select({ id: guests.id }).from(guests).where(oneGuest(eventId, guestId));
      return approved ? refuse(409, "An admin has already approved this guest. To change something, remove them and ask again") : refuse(404, NO_GUEST);
    }),
  );
}

// Their QR stops working with it.
export function removeGuest(clubId: string, eventId: string, guestId: string): Promise<Outcome> {
  return db.transaction(async (tx) => {
    const open = await lockOwn(tx, clubId, eventId);
    if (!open.ok) return open;
    const [removed] = await tx.delete(guests).where(and(oneGuest(eventId, guestId), isNull(guests.arrivedAt))).returning({ id: guests.id, name: guests.name });
    if (removed) {
      await record(tx, { action: "guests.remove", eventId, details: removed.name });
      return { ok: true, id: removed.id };
    }
    const [arrived] = await tx.select({ id: guests.id }).from(guests).where(oneGuest(eventId, guestId));
    return arrived ? refuse(409, "This guest has already arrived, so they stay on the list") : refuse(404, NO_GUEST);
  });
}
