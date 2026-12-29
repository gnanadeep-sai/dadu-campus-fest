import type { ClubWishes, FlexibleRequest, NewFlexibleRequest, WaitingRequest } from "@fest/shared";
import { and, asc, desc, eq, gt, inArray, isNull, ne, type SQL } from "drizzle-orm";
import { db } from "../../db";
import { personName } from "../../db/person-name";
import { venueName } from "../../db/venue-name";
import { flexibleChoices, flexibleRequests, users, venues } from "../../db/schema";
import { type Outcome, refuse } from "../../outcome";
import { timeRange } from "../../short-time";
import { record } from "../activity/record";
import { eventToBook, festTimes, refuseIfClosed } from "../bookings/bookings";

const MOST_SHOWN = 200;

async function findRequests(where: SQL | undefined, order: SQL) {
  const rows = await db
    .select({
      request: flexibleRequests,
      requestedBy: { id: users.id, name: personName() },
    })
    .from(flexibleRequests)
    .innerJoin(users, eq(users.id, flexibleRequests.requestedBy))
    .where(where)
    .orderBy(order, flexibleRequests.id)
    .limit(MOST_SHOWN);

  const ids = rows.map(({ request }) => request.id);
  const choices = await db
    .select({ requestId: flexibleChoices.requestId, startsAt: flexibleChoices.startsAt, venueId: venues.id, venue: venueName })
    .from(flexibleChoices)
    .innerJoin(venues, eq(venues.id, flexibleChoices.venueId))
    .where(inArray(flexibleChoices.requestId, ids))
    .orderBy(flexibleChoices.rank);

  return rows.map(({ request, requestedBy }) => {
    const { id, purpose, headcount, requirements, minMinutes, maxMinutes, anyRoom, status, rejectionReason } = request;
    return {
      id,
      requestedBy,
      purpose,
      headcount,
      requirements,
      minMinutes,
      maxMinutes,
      earliestStart: request.earliestStart.toISOString(),
      latestEnd: request.latestEnd.toISOString(),
      choices: choices
        .filter(({ requestId }) => requestId === id)
        .map(({ venueId, venue, startsAt }) => ({ venueId, venue, startsAt: startsAt?.toISOString() ?? null })),
      anyRoom,
      status,
      rejectionReason,
      byHand: {
        priority: request.priority,
        venueId: request.fixedVenueId,
        startsAt: request.fixedStart?.toISOString() ?? null,
        minutes: request.fixedMinutes,
      },
    };
  });
}

// The ones that got a room are bookings now, and shown as such.
async function findUnplaced(where: SQL | undefined, order: SQL): Promise<WaitingRequest[]> {
  return (await findRequests(where, order)).flatMap(({ status, ...request }) => (status === "placed" ? [] : [{ ...request, status }]));
}

// What the club of an approved booking asked for. Nothing for a normal booking.
export async function wishesOf(bookingId: string): Promise<ClubWishes | undefined> {
  const [request] = await findRequests(eq(flexibleRequests.bookingId, bookingId), asc(flexibleRequests.createdAt));
  if (!request) return undefined;
  const { status: _status, rejectionReason: _reason, byHand: _byHand, ...wishes } = request;
  return wishes;
}

export async function listOwnRequests(userId: string): Promise<FlexibleRequest[]> {
  const own = await findUnplaced(
    and(eq(flexibleRequests.requestedBy, userId), ne(flexibleRequests.status, "placed")),
    desc(flexibleRequests.createdAt),
  );
  return own.map(({ byHand: _hidden, ...request }) => request); // a priority is not the club's business
}

// Requests leave the list, and the numbers of the others stay behind: 5 and 7 with nothing before them.
// Once a number is higher than the list is long, they close up to 1, 2, ... in the same order.
// Settled requests go before everyone, so they do not use up a number.
export function closeGaps(requests: { id: string; priority: number | null; isSettled: boolean }[]): Map<string, number> {
  const numbered = requests.flatMap(({ id, priority, isSettled }) => (priority === null || isSettled ? [] : [{ id, priority }]));
  const levels = [...new Set(numbered.map(({ priority }) => priority))].sort((a, b) => a - b);
  const hasGaps = (levels.at(-1) ?? 0) > numbered.length;
  return new Map(numbered.map(({ id, priority }) => [id, hasGaps ? levels.indexOf(priority) + 1 : priority]));
}

export async function listWaitingRequests(): Promise<WaitingRequest[]> {
  const waiting = await findUnplaced(
    and(eq(flexibleRequests.status, "waiting"), gt(flexibleRequests.latestEnd, new Date())),
    asc(flexibleRequests.createdAt),
  );
  const numbers = closeGaps(
    waiting.map(({ id, byHand }) => ({ id, priority: byHand.priority, isSettled: byHand.venueId !== null && byHand.startsAt !== null })),
  );
  return waiting.map((one) => ({ ...one, byHand: { ...one.byHand, priority: numbers.get(one.id) ?? one.byHand.priority } }));
}

export async function addRequest(userId: string, wanted: NewFlexibleRequest): Promise<Outcome> {
  const earliestStart = new Date(wanted.earliestStart);
  const latestEnd = new Date(wanted.latestEnd);
  const { opens, closes } = await festTimes();
  if (earliestStart < opens || latestEnd > closes) return refuse(400, "Rooms can only be booked during the fest");
  if (latestEnd.getTime() - Date.now() < wanted.minMinutes * 60_000) return refuse(400, "There is not enough time left before the latest end");

  const rooms = await db.select().from(venues).where(isNull(venues.deletedAt));
  for (const { venueId } of wanted.choices) {
    const room = rooms.find(({ id }) => id === venueId);
    if (!room) return refuse(404, "One of these rooms no longer exists");
    if (wanted.headcount > room.capacity) return refuse(400, `${room.name} holds only ${room.capacity} people`);
  }
  if (!rooms.some(({ capacity }) => capacity >= wanted.headcount)) return refuse(400, "No room is big enough for that many people");

  return db.transaction(async (tx) => {
    const closed = await refuseIfClosed(tx, "flexible");
    if (closed) return closed;
    const open = await eventToBook(tx, userId, wanted.eventId);
    if (!open.ok) return open;
    const { id: eventId, name: purpose } = open.event;
    const { choices, requirements, headcount, minMinutes, maxMinutes, anyRoom } = wanted;
    const [created] = await tx
      .insert(flexibleRequests)
      .values({ requestedBy: userId, eventId, purpose, headcount, requirements: requirements || null, minMinutes, maxMinutes, earliestStart, latestEnd, anyRoom })
      .returning({ id: flexibleRequests.id });
    if (!created) throw new Error("The request was not created");
    if (choices.length > 0) {
      await tx.insert(flexibleChoices).values(
        choices.map(({ venueId, startsAt }, rank) => ({
          requestId: created.id,
          rank,
          venueId,
          startsAt: startsAt ? new Date(startsAt) : null,
        })),
      );
    }
    await record(tx, { action: "rooms.request", eventId, details: `Flexible: ${timeRange(earliestStart, latestEnd)}, ${headcount} people` });
    return { ok: true, id: created.id };
  });
}

export const GONE = "This request no longer exists";
export const notWaiting = (status: string) => refuse(409, `This request was already ${status}`);

export async function withdrawRequest(id: string, userId: string): Promise<Outcome> {
  const own = and(eq(flexibleRequests.id, id), eq(flexibleRequests.requestedBy, userId));
  const done = await db.transaction(async (tx) => {
    const [row] = await tx.update(flexibleRequests).set({ status: "withdrawn" }).where(and(own, eq(flexibleRequests.status, "waiting"))).returning();
    if (row) await record(tx, { action: "rooms.withdraw", eventId: row.eventId });
    return row;
  });
  if (done) return { ok: true, id };
  const [request] = await db.select().from(flexibleRequests).where(own);
  return request ? notWaiting(request.status) : refuse(404, GONE);
}

export async function rejectRequest(id: string, deciderId: string, reason: string): Promise<Outcome> {
  const done = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(flexibleRequests)
      .set({ status: "rejected", decidedBy: deciderId, decidedAt: new Date(), rejectionReason: reason })
      .where(and(eq(flexibleRequests.id, id), eq(flexibleRequests.status, "waiting"), ne(flexibleRequests.requestedBy, deciderId)))
      .returning();
    if (row) await record(tx, { action: "rooms.reject", personId: row.requestedBy, eventId: row.eventId, details: reason });
    return row;
  });
  if (done) return { ok: true, id };
  const [request] = await db.select().from(flexibleRequests).where(eq(flexibleRequests.id, id));
  if (!request) return refuse(404, GONE);
  if (request.requestedBy === deciderId) return refuse(403, "Someone else has to decide your own request");
  return notWaiting(request.status);
}
