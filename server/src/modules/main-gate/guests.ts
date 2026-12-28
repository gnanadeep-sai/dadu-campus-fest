import type { GateMovement } from "@fest/shared";
import { and, count, desc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { db } from "../../db";
import { bookings, events, guests } from "../../db/schema";
import { shortTime } from "../../short-time";
import { refuse } from "../bookings/bookings";
import { notOver, roomOfEvent } from "../events/events";
import { guestsWithEvent, within } from "../guests/admin";
import type { Scanned } from "./attendees";

// Only the guests of events that are not over.
export async function countGuests(madeUpOnly: boolean): Promise<{ expected: number; arrived: number }> {
  const [counts] = await db
    .select({ expected: count(), arrived: count(guests.arrivedAt) })
    .from(guests)
    .innerJoin(events, eq(events.id, guests.eventId))
    .leftJoin(bookings, roomOfEvent)
    .where(and(eq(guests.status, "approved"), isNull(events.cancelledAt), notOver(), within(madeUpOnly)));
  return counts ?? { expected: 0, arrived: 0 };
}

export async function latestGuests(madeUpOnly: boolean, limit: number): Promise<GateMovement[]> {
  const rows = await guestsWithEvent()
    .where(and(isNotNull(guests.arrivedAt), within(madeUpOnly)))
    .orderBy(desc(guests.arrivedAt), guests.id)
    .limit(limit);
  return rows.flatMap(({ guest: { id, name, arrivedAt }, event, club, phones, room }) =>
    arrivedAt ? [{ id, name, direction: "in" as const, at: arrivedAt.toISOString(), guest: { event, club, phones, room } }] : [],
  );
}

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
