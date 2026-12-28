import { type ByHand, type ConfirmPlan, type Draft, SEARCH_SECONDS, type SearchPlan, STEP_MINUTES } from "@fest/shared";
import { and, eq, gt, inArray, isNotNull, lt, ne, or, sql } from "drizzle-orm";
import { db } from "../../db";
import { dbErrorCode, OVERLAP } from "../../db/errors";
import { bookings, flexibleChoices, flexibleRequests, users, venues } from "../../db/schema";
import { festTimes, type Outcome, type Refusal, refuse, takesRoom } from "../bookings/bookings";
import { Allotment, countPlaced, type Problem, type Progress, search, SETTLED, type Wish } from "./allot";
import { closeGaps, GONE, notWaiting } from "./requests";

const MINUTE = 60_000;
const STEP = STEP_MINUTES * MINUTE;
const CHANGED = "Something changed since this plan was made. Nothing was saved, so search again";

type Request = typeof flexibleRequests.$inferSelect;
const numbersOf = (requests: Request[]) =>
  closeGaps(requests.map(({ id, priority, fixedVenueId, fixedStart }) => ({ id, priority, isSettled: fixedVenueId !== null && fixedStart !== null })));

const nameOf = sql<string>`coalesce(${users.displayName}, ${users.email})`;

// Turns what is in the database into the problem that allot.ts solves, with times as step numbers.
async function readProblem(coordinatorId: string, { opens, closes }: Awaited<ReturnType<typeof festTimes>>, read: Pick<typeof db, "select"> = db) {
  const begin = Math.floor(opens.getTime() / STEP);
  const steps = Math.floor(closes.getTime() / STEP) - begin;
  const roundDown = (time: Date) => Math.floor(time.getTime() / STEP) - begin;
  const roundUp = (time: Date) => Math.ceil(time.getTime() / STEP) - begin;
  const now = new Date();
  const soonest = Math.max(roundUp(now), roundUp(opens)); // nothing can start in the past

  // One after the other, because inside a transaction they share one connection.
  const rooms = await read.select().from(venues).orderBy(venues.name);
  const taken = await read
    .select()
    .from(bookings)
    .where(and(inArray(bookings.status, takesRoom), gt(bookings.endsAt, now), lt(bookings.startsAt, closes)));
  const flexible = await read
    .select({ request: flexibleRequests, name: nameOf })
    .from(flexibleRequests)
    .innerJoin(users, eq(users.id, flexibleRequests.requestedBy))
    .where(and(eq(flexibleRequests.status, "waiting"), gt(flexibleRequests.latestEnd, now)));
  const choices = await read.select().from(flexibleChoices).orderBy(flexibleChoices.rank);
  const exact = await read
    .select({ request: bookings, name: nameOf })
    .from(bookings)
    .innerJoin(users, eq(users.id, bookings.requestedBy))
    .where(and(eq(bookings.status, "pending"), gt(bookings.startsAt, now)));
  const roomAt = new Map(rooms.map(({ id }, i) => [id, i]));
  const roomOf = (venueId: string) => roomAt.get(venueId) ?? -1;

  const numbers = numbersOf(flexible.map(({ request }) => request));
  const everyone = [
    ...flexible.map(({ request, name }) => {
      const { fixedVenueId, fixedStart, fixedMinutes } = request;
      const priority = numbers.get(request.id) ?? request.priority;
      const wish: Wish = {
        requester: request.requestedBy,
        headcount: request.headcount,
        min: (fixedMinutes ?? request.minMinutes) / STEP_MINUTES,
        max: (fixedMinutes ?? request.maxMinutes) / STEP_MINUTES,
        only: { room: fixedVenueId ? roomOf(fixedVenueId) : undefined, start: fixedStart ? roundUp(fixedStart) : undefined },
        level: fixedVenueId && fixedStart ? SETTLED : (priority ?? undefined),
        from: Math.max(roundUp(request.earliestStart), soonest),
        to: roundDown(request.latestEnd),
        choices: choices
          .filter(({ requestId }) => requestId === request.id)
          .map(({ venueId, startsAt }) => ({ room: roomOf(venueId), start: startsAt && roundUp(startsAt) })),
        anyRoom: request.anyRoom,
        askedAt: request.createdAt.getTime(),
      };
      return { kind: "flexible" as const, request, name, wish, priority, byHand: Boolean(fixedVenueId ?? fixedStart ?? fixedMinutes) };
    }),
    // A request for one exact time is a flexible one without any room to move.
    ...exact.map(({ request, name }) => {
      const from = roundDown(request.startsAt);
      const to = roundUp(request.endsAt);
      const wish: Wish = {
        requester: request.requestedBy,
        headcount: request.headcount,
        min: to - from,
        max: to - from,
        from,
        to,
        choices: [{ room: roomOf(request.venueId), start: from }],
        anyRoom: false,
        askedAt: request.createdAt.getTime(),
      };
      return { kind: "exact" as const, request, name, wish, priority: null, byHand: false };
    }),
  ];
  // Nobody may approve their own request, so those wait for another coordinator.
  const asked = everyone.filter(({ wish }) => wish.requester !== coordinatorId);

  const problem: Problem = {
    rooms,
    steps,
    taken: taken.map(({ venueId, startsAt, endsAt }) => ({ room: roomOf(venueId), from: roundDown(startsAt), to: roundUp(endsAt) })),
    wishes: asked.map(({ wish }) => wish),
  };
  const timeOf = (step: number) => new Date((begin + step) * STEP);
  return { rooms, everyone, asked, problem, timeOf, ownLeftOut: everyone.length - asked.length };
}

// Saves what the coordinator decided about one request. Wrong or clashing choices are refused here,
// so they come up now and not as a surprise in the draft.
export async function setByHand(id: string, coordinatorId: string, { priority, venueId, startsAt, minutes }: ByHand): Promise<Outcome> {
  const times = await festTimes();
  try {
    return await db.transaction(async (tx) => {
      // Two coordinators who set the same room wait for each other, so both clashes are seen.
      if (venueId) {
        const [room] = await tx.select().from(venues).where(eq(venues.id, venueId)).for("no key update");
        if (!room) return refuse(404, "This room no longer exists");
      }
      // The other requests with a priority too, because their numbers may change.
      const hasPriority = and(eq(flexibleRequests.status, "waiting"), gt(flexibleRequests.latestEnd, new Date()), isNotNull(flexibleRequests.priority));
      const locked = await tx
        .select()
        .from(flexibleRequests)
        .where(or(eq(flexibleRequests.id, id), hasPriority))
        .orderBy(flexibleRequests.id)
        .for("update");
      const request = locked.find((one) => one.id === id);
      if (!request) return refuse(404, GONE);
      if (request.requestedBy === coordinatorId) return refuse(403, "Someone else has to decide your own request");
      if (request.status !== "waiting") return notWaiting(request.status);

      const start = startsAt ? new Date(startsAt) : null;
      const length = minutes ?? request.minMinutes;
      const accepted =
        length >= request.minMinutes &&
        length <= request.maxMinutes &&
        (!start || (start >= request.earliestStart && start.getTime() + length * MINUTE <= request.latestEnd.getTime()));
      if (!accepted) return refuse(400, "The club cannot use the room at that time or for that long");

      // The coordinator chose a number while looking at closed-up ones, so save those first.
      const numbers = numbersOf(locked.filter((one) => one.status === "waiting" && one.latestEnd > new Date()));
      for (const one of locked) {
        const number = numbers.get(one.id);
        if (number !== undefined && number !== one.priority) {
          await tx.update(flexibleRequests).set({ priority: number }).where(eq(flexibleRequests.id, one.id));
        }
      }
      await tx
        .update(flexibleRequests)
        .set({ priority, fixedVenueId: venueId, fixedStart: start, fixedMinutes: minutes })
        .where(eq(flexibleRequests.id, id));
      const onlyPriority =
        venueId === request.fixedVenueId && start?.getTime() === request.fixedStart?.getTime() && minutes === request.fixedMinutes;
      if (onlyPriority || (!venueId && !start && !minutes)) return { ok: true as const, id };

      const { everyone, problem } = await readProblem(coordinatorId, times, tx);
      const wish = everyone.find((one) => one.kind === "flexible" && one.request.id === id)?.wish;
      const possible = (taken: Problem["taken"]) => wish && new Allotment({ ...problem, taken, wishes: [wish] }).options[0]?.length;
      if (!wish || !possible([])) throw new PlanRefused(refuse(400, "The club did not say that this works for them"));
      if (!possible(problem.taken)) throw new PlanRefused(refuse(409, "There is already a booking or a block at that time"));

      const settledStart = wish.only?.start;
      const clash =
        wish.level === SETTLED &&
        settledStart !== undefined &&
        everyone.find(({ request: other, wish: { level, only, min } }) => {
          if (other.id === id || level !== SETTLED || only?.room !== wish.only?.room || only?.start === undefined) return false;
          return only.start < settledStart + wish.min && settledStart < only.start + min;
        });
      if (clash) throw new PlanRefused(refuse(409, `You already gave this room to "${clash.request.purpose}" at that time`));
      return { ok: true as const, id };
    });
  } catch (err) {
    if (err instanceof PlanRefused) return err.refusal;
    throw err;
  }
}

interface MakeDraft extends SearchPlan {
  coordinatorId: string;
  onProgress: (progress: Progress & { total: number }) => void;
  isStopped: () => boolean;
  milliseconds?: number; // shorter in tests
}

// Only suggests. Nothing is saved until the coordinator confirms.
export async function makeDraft(options: MakeDraft): Promise<Draft> {
  const { coordinatorId, order, goal, onProgress, isStopped, milliseconds = SEARCH_SECONDS * 1000 } = options;
  const { rooms, asked, problem, timeOf, ownLeftOut } = await readProblem(coordinatorId, await festTimes());
  const { plan, plans } = await search(problem, {
    order,
    goal,
    milliseconds,
    isStopped,
    onProgress: (progress) => onProgress({ ...progress, total: asked.length }),
  });

  const allotment = new Allotment(problem);
  const draft: Draft = {
    plans,
    placed: [],
    unplaced: [],
    firstComeFirstServed: countPlaced(allotment.firstComeFirstServed()),
    ownLeftOut,
  };
  asked.forEach(({ kind, request, name, wish, priority, byHand }, i) => {
    const about = { kind, id: request.id, purpose: request.purpose, requestedBy: name, priority };
    const place = plan[i];
    const venue = place && rooms[place.room];
    if (!place || !venue) {
      const reason = allotment.options[i]?.length
        ? "Other requests took every time this one could use"
        : byHand
          ? "What was set by hand is not free any more"
          : "Every room it accepts is already booked or blocked at those times";
      draft.unplaced.push({ ...about, reason });
      return;
    }
    // An exact request keeps its own times, which need not be whole half hours.
    const startsAt = kind === "exact" ? request.startsAt : timeOf(place.start);
    const endsAt = kind === "exact" ? request.endsAt : timeOf(place.start + place.length);
    draft.placed.push({
      ...about,
      headcount: request.headcount,
      venue,
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      choice: place.rank < wish.choices.length ? place.rank + 1 : null,
    });
  });
  draft.unplaced.sort((a, b) => (a.priority ?? 10) - (b.priority ?? 10));
  draft.placed.sort((a, b) => a.startsAt.localeCompare(b.startsAt) || a.venue.name.localeCompare(b.venue.name));
  return draft;
}

// Thrown inside the transaction, because only an error takes back what was already saved in it.
class PlanRefused extends Error {
  constructor(readonly refusal: Refusal) {
    super(refusal.error);
  }
}
const changed = () => new PlanRefused(refuse(409, CHANGED));

// Saves every booking of the plan, or none of them. The plan comes back from a browser, so each
// booking is checked against what its club asked for, as if the plan had been typed by hand.
export async function confirmPlan(coordinatorId: string, { placed }: ConfirmPlan): Promise<Outcome | { ok: true; id: null }> {
  const { opens, closes } = await festTimes();
  const now = new Date();
  const flexible = placed.filter(({ kind }) => kind === "flexible");
  const exact = placed.filter(({ kind }) => kind === "exact");
  if (new Set(placed.map(({ kind, id }) => `${kind} ${id}`)).size < placed.length) return refuse(400, "A request is in this plan twice");

  try {
    return await db.transaction(async (tx) => {
      // The same locks, in the same order, as approving and blocking use.
      const venueIds = [...new Set(placed.map(({ venueId }) => venueId))];
      const rooms = await tx.select().from(venues).where(inArray(venues.id, venueIds)).orderBy(venues.id).for("no key update");

      const requests = await tx
        .select()
        .from(flexibleRequests)
        .where(and(inArray(flexibleRequests.id, flexible.map(({ id }) => id)), eq(flexibleRequests.status, "waiting")))
        .orderBy(flexibleRequests.id)
        .for("update");
      const choices = await tx.select().from(flexibleChoices).where(inArray(flexibleChoices.requestId, requests.map(({ id }) => id)));

      for (const { id, venueId, edited, ...times } of flexible) {
        const request = requests.find((one) => one.id === id);
        const room = rooms.find((one) => one.id === venueId);
        const startsAt = new Date(times.startsAt);
        const endsAt = new Date(times.endsAt);
        if (!request || !room || startsAt <= now || startsAt < opens || endsAt > closes) throw changed();
        if (request.requestedBy === coordinatorId) throw new PlanRefused(refuse(403, "Someone else has to decide your own request"));

        const length = (endsAt.getTime() - startsAt.getTime()) / MINUTE;
        // Someone set this request by hand after the draft was made. A change in the draft itself is newer.
        const { fixedVenueId, fixedStart, fixedMinutes } = request;
        if (
          !edited &&
          ((fixedVenueId && fixedVenueId !== venueId) ||
            (fixedStart && fixedStart.getTime() !== startsAt.getTime()) ||
            (fixedMinutes && fixedMinutes !== length))
        ) {
          throw changed();
        }
        const roomAccepted =
          request.anyRoom ||
          choices.some(
            (choice) =>
              choice.requestId === id &&
              choice.venueId === venueId &&
              (choice.startsAt === null || choice.startsAt.getTime() === startsAt.getTime()),
          );
        const fits =
          roomAccepted &&
          room.capacity >= request.headcount &&
          startsAt >= request.earliestStart &&
          endsAt <= request.latestEnd &&
          length >= request.minMinutes &&
          length <= request.maxMinutes;
        if (!fits) throw new PlanRefused(refuse(400, `"${request.purpose}" does not fit what the club asked for`));

        const [booking] = await tx
          .insert(bookings)
          .values({
            venueId,
            requestedBy: request.requestedBy,
            eventId: request.eventId,
            purpose: request.purpose,
            headcount: request.headcount,
            requirements: request.requirements,
            startsAt,
            endsAt,
            status: "approved",
            decidedBy: coordinatorId,
            decidedAt: now,
          })
          .returning({ id: bookings.id });
        if (!booking) throw new Error("The booking was not created");
        await tx.update(flexibleRequests).set({ status: "placed", bookingId: booking.id }).where(eq(flexibleRequests.id, id));
      }

      if (exact.length > 0) {
        // Only the ids are used: an exact request keeps the room and time it asked for.
        const approved = await tx
          .update(bookings)
          .set({ status: "approved", decidedBy: coordinatorId, decidedAt: now })
          .where(
            and(
              inArray(bookings.id, exact.map(({ id }) => id)),
              eq(bookings.status, "pending"),
              ne(bookings.requestedBy, coordinatorId),
              gt(bookings.startsAt, now),
              inArray(bookings.venueId, venueIds), // these are the rooms locked above
            ),
          )
          .returning({ id: bookings.id });
        if (approved.length < exact.length) throw changed();
      }
      return { ok: true as const, id: null };
    });
  } catch (err) {
    // The bookings_no_overlap rule of PostgreSQL has the last word.
    if (err instanceof PlanRefused) return err.refusal;
    if (dbErrorCode(err) === OVERLAP) return refuse(409, CHANGED);
    throw err;
  }
}
