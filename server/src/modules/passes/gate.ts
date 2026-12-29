import type { Admitted, checkInSchema, Gate, GatePage } from "@fest/shared";
import { and, asc, desc, eq, gt, isNotNull, isNull, or, type SQL, sql } from "drizzle-orm";
import type { z } from "zod";
import { db } from "../../db";
import { personName } from "../../db/person-name";
import { bookings, eventHelpers, events, passes, users, venues } from "../../db/schema";
import { shortTime } from "../../short-time";
import { record, thisIsAbout } from "../activity/record";
import { refuse, type Refusal } from "../bookings/bookings";
import { NO_EVENT, roomOfEvent } from "../events/events";

const LATEST_SHOWN = 20;

// Only the club whose event it is, and the people it added to help. No role can scan everywhere.
const mayScan = (userId: string) =>
  or(
    eq(events.organiserId, userId),
    sql`exists (select 1 from ${eventHelpers} where ${eventHelpers.eventId} = ${events.id} and ${eventHelpers.userId} = ${userId})`,
  );

// People, not passes: one scan can let in several.
export const expected = sql<number>`coalesce(sum(${passes.people}), 0)`.mapWith(Number);
export const admitted = sql<number>`coalesce(sum(${passes.people}) filter (where ${passes.checkedInAt} is not null), 0)`.mapWith(Number);

// An event has a gate once it has a room.
async function findGates(userId: string, where?: SQL): Promise<Gate[]> {
  const { id, name } = events;
  const { startsAt, endsAt } = bookings;
  const rows = await db
    .select({ id, name, venue: venues.name, startsAt, endsAt, capacity: venues.capacity, expected, admitted })
    .from(events)
    .innerJoin(bookings, roomOfEvent)
    .innerJoin(venues, eq(venues.id, bookings.venueId))
    .leftJoin(passes, eq(passes.eventId, events.id))
    .where(and(isNull(events.cancelledAt), gt(bookings.endsAt, new Date()), mayScan(userId), where))
    .groupBy(events.id, bookings.id, venues.id)
    .orderBy(asc(bookings.startsAt), events.id)
    .limit(500);
  return rows.map((row) => ({ ...row, startsAt: row.startsAt.toISOString(), endsAt: row.endsAt.toISOString() }));
}

export const listGates = (userId: string) => findGates(userId);

export async function getGate(userId: string, eventId: string): Promise<GatePage | undefined> {
  const [gate] = await findGates(userId, eq(events.id, eventId));
  if (!gate) return undefined;
  const latest = await db
    .select({ id: passes.id, people: passes.people, name: personName(), checkedInAt: passes.checkedInAt })
    .from(passes)
    .innerJoin(users, eq(users.id, passes.userId))
    .where(and(eq(passes.eventId, eventId), isNotNull(passes.checkedInAt)))
    .orderBy(desc(passes.checkedInAt), passes.id)
    .limit(LATEST_SHOWN);
  return {
    ...gate,
    latest: latest.flatMap(({ checkedInAt, ...person }) => (checkedInAt ? [{ ...person, checkedInAt: checkedInAt.toISOString() }] : [])),
  };
}

// Uses up a pass, once. Everyone it is for comes in together.
export async function checkIn(
  scannerId: string,
  { eventId, code }: z.output<typeof checkInSchema>,
): Promise<{ ok: true; person: Admitted } | Refusal> {
  const [event] = await db.select({ id: events.id }).from(events).where(and(eq(events.id, eventId), mayScan(scannerId)));
  if (!event) return refuse(404, NO_EVENT);

  const [found] = await db
    .select({ pass: passes, name: personName(), event: events.name, visibility: events.visibility, cancelledAt: events.cancelledAt, endsAt: bookings.endsAt, removedAt: users.removedAt })
    .from(passes)
    .innerJoin(events, eq(events.id, passes.eventId))
    .leftJoin(bookings, roomOfEvent)
    .innerJoin(users, eq(users.id, passes.userId))
    .where(eq(passes.code, code));
  if (!found) return refuse(404, "This pass is not valid");
  thisIsAbout({ personId: found.pass.userId });
  if (found.pass.eventId !== eventId) {
    return refuse(409, `This pass is for another event${found.visibility === "public" ? `: ${found.event}` : ""}`);
  }
  if (found.cancelledAt) return refuse(409, "This event was cancelled");
  if (found.removedAt) return refuse(409, `${found.name} can no longer enter`);
  if (!found.endsAt) return refuse(409, "This event has no room yet");
  if (found.endsAt <= new Date()) return refuse(409, "This event is already over");

  // Only a pass that was not used yet. When two gates scan the same one together, PostgreSQL makes
  // the second wait, and then it no longer matches.
  const used = await db.transaction(async (tx) => {
    const [pass] = await tx
      .update(passes)
      .set({ checkedInAt: new Date(), checkedInBy: scannerId })
      .where(and(eq(passes.id, found.pass.id), isNull(passes.checkedInAt)))
      .returning();
    if (pass) await record(tx, { action: "passes.scan", personId: pass.userId, eventId, details: pass.people > 1 ? `Up to ${pass.people} people` : null });
    return pass;
  });
  if (used?.checkedInAt) {
    return { ok: true, person: { id: used.id, name: found.name, people: used.people, checkedInAt: used.checkedInAt.toISOString() } };
  }
  const [before] = await db.select().from(passes).where(eq(passes.id, found.pass.id));
  if (!before?.checkedInAt) return refuse(404, "The club just took this pass away"); // deleted a moment ago
  return refuse(409, `Already used by ${found.name} on ${shortTime(before.checkedInAt)}`);
}
