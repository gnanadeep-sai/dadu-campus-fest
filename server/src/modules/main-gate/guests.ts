import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "../../db";
import { guests } from "../../db/schema";
import { shortTime } from "../../short-time";
import { refuse } from "../bookings/bookings";
import { guestsWithEvent, within } from "../guests/admin";
import type { Scanned } from "./attendees";

// Lets a guest in, once. They may come before their room is decided. Undefined if the QR belongs
// to no guest.
export async function scanGuest(scannerId: string, code: string, direction: "in" | "out", madeUpOnly: boolean): Promise<Scanned | undefined> {
  const [found] = await guestsWithEvent().where(and(eq(guests.code, code), within(madeUpOnly)));
  if (!found) return undefined;
  const { guest, cancelledAt, endsAt, event, club, phones, room } = found;
  if (direction === "out") return refuse(409, `${guest.name} is a guest. Guests are scanned only when they arrive, so they can just leave`);
  if (cancelledAt) return refuse(409, `${event} was cancelled`);
  if (endsAt && endsAt <= new Date()) return refuse(409, `${event} is already over`);

  // When two people scan the same QR together, PostgreSQL makes the second wait, and then it no
  // longer matches.
  const [arrived] = await db
    .update(guests)
    .set({ arrivedAt: sql`now()`, letInBy: scannerId })
    .where(and(eq(guests.code, code), isNull(guests.arrivedAt)))
    .returning();
  if (arrived?.arrivedAt) return { ok: true, movement: { id: guest.id, name: guest.name, direction, at: arrived.arrivedAt.toISOString(), guest: { event, club, phones, room } } };
  const [before] = await db.select().from(guests).where(eq(guests.code, code));
  if (!before?.arrivedAt) return refuse(404, "The club just took this guest off its list");
  return refuse(409, `Already used by ${before.name} on ${shortTime(before.arrivedAt)}`);
}
