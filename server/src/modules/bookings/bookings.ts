import type { BlockResult, Booking, BookingWindow, CalendarBooking, CurrentUser, NewBlock, NewBooking } from "@fest/shared";
import { and, asc, count, desc, eq, gt, inArray, lt, ne, or, type SQL, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "../../db";
import { dbErrorCode, OVERLAP } from "../../db/errors";
import { bookings, festSettings, users, venues } from "../../db/schema";

// Either it worked, or the reason it did not, with the HTTP status to send.
type Refusal = { ok: false; status: 400 | 403 | 404 | 409; error: string };
type Outcome = { ok: true; id: string } | Refusal;
const refuse = (status: Refusal["status"], error: string): Refusal => ({ ok: false, status, error });

const TAKEN = "This venue is not free for part of that time";
const MOST_SHOWN = 200;
const REASON_BREAK = "; "; // between the reasons of blocks that were merged
const takesRoom: ("approved" | "blocked")[] = ["approved", "blocked"];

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
      requestedBy: { id: requester.id, name: sql<string>`coalesce(${requester.displayName}, ${requester.email})` },
      decidedBy: sql<string | null>`coalesce(${decider.displayName}, ${decider.email})`,
      clashes,
    })
    .from(bookings)
    .innerJoin(venues, eq(venues.id, bookings.venueId))
    .innerJoin(requester, eq(requester.id, bookings.requestedBy))
    .leftJoin(decider, eq(decider.id, bookings.decidedBy))
    .where(where)
    .orderBy(order, bookings.id)
    .limit(MOST_SHOWN);

  return rows.map(({ booking, venue, requestedBy, decidedBy, clashes }) => ({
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
    decidedAt: booking.decidedAt?.toISOString() ?? null,
    rejectionReason: booking.rejectionReason,
    cancellationReason: booking.cancellationReason,
    clashes,
  }));
}

export const listOwn = (userId: string) => findBookings(and(eq(bookings.requestedBy, userId), ne(bookings.status, "blocked")), desc(bookings.startsAt));

// Requests that can still be decided, the soonest first.
export const listWaiting = () =>
  findBookings(and(eq(bookings.status, "pending"), gt(bookings.startsAt, new Date())), asc(bookings.startsAt));

export const listDecided = () =>
  findBookings(inArray(bookings.status, ["approved", "rejected"]), desc(bookings.decidedAt));

async function festTimes() {
  const [settings] = await db.select().from(festSettings);
  if (!settings) throw new Error("fest_settings has no row. The migration adds it");
  return { opens: settings.bookingsOpenAt, closes: settings.bookingsCloseAt };
}

export async function getWindow(): Promise<BookingWindow> {
  const { opens, closes } = await festTimes();
  return { opensAt: opens.toISOString(), closesAt: closes.toISOString() };
}

// Returns how many bookings that still matter are now outside the new times.
export async function saveWindow(wanted: BookingWindow): Promise<number> {
  const opens = new Date(wanted.opensAt);
  const closes = new Date(wanted.closesAt);
  await db.update(festSettings).set({ bookingsOpenAt: opens, bookingsCloseAt: closes });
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
  // Students need to know what is on, not what somebody has asked for.
  const { canRequestRooms, canApproveBookings } = viewer.permissions;
  const seesPending = canRequestRooms || canApproveBookings;

  const rows = await db
    .select({ booking: bookings, name: requester.displayName })
    .from(bookings)
    .innerJoin(requester, eq(requester.id, bookings.requestedBy))
    .where(
      and(
        inArray(bookings.status, seesPending ? [...takesRoom, "pending"] : takesRoom),
        lt(bookings.startsAt, closes),
        gt(bookings.endsAt, opens),
      ),
    )
    .orderBy(asc(bookings.startsAt), bookings.id);

  return rows.map(({ booking, name }) => {
    const status = booking.status === "approved" || booking.status === "blocked" ? booking.status : "pending";
    return {
      id: booking.id,
      venueId: booking.venueId,
      startsAt: booking.startsAt.toISOString(),
      endsAt: booking.endsAt.toISOString(),
      status,
      purpose: status === "pending" ? null : booking.purpose,
      requestedBy: status === "approved" ? name : null,
    };
  });
}

export async function requestBooking(userId: string, wanted: NewBooking): Promise<Outcome> {
  const startsAt = new Date(wanted.startsAt);
  const endsAt = new Date(wanted.endsAt);
  if (startsAt <= new Date()) return refuse(400, "Choose a time that has not started yet");
  const { opens, closes } = await festTimes();
  if (startsAt < opens || endsAt > closes) return refuse(400, "Rooms can only be booked during the fest");

  const [venue] = await db.select().from(venues).where(eq(venues.id, wanted.venueId));
  if (!venue) return refuse(404, "This venue no longer exists");
  if (wanted.headcount > venue.capacity) return refuse(400, `${venue.name} holds only ${venue.capacity} people`);

  // Saves everyone a wait. The real protection is when the booking is approved.
  const [taken] = await db
    .select({ id: bookings.id })
    .from(bookings)
    .where(
      and(
        eq(bookings.venueId, venue.id),
        inArray(bookings.status, takesRoom),
        lt(bookings.startsAt, endsAt),
        gt(bookings.endsAt, startsAt),
      ),
    )
    .limit(1);
  if (taken) return refuse(409, TAKEN);

  const [created] = await db
    .insert(bookings)
    .values({
      venueId: venue.id,
      requestedBy: userId,
      purpose: wanted.purpose,
      headcount: wanted.headcount,
      requirements: wanted.requirements || null,
      startsAt,
      endsAt,
    })
    .returning({ id: bookings.id });
  if (!created) throw new Error("The booking was not created");
  return { ok: true, id: created.id };
}

type Decision = { status: "approved" } | { status: "rejected"; reason: string };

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
        })
        .where(
          and(
            eq(bookings.id, id),
            eq(bookings.status, "pending"),
            ne(bookings.requestedBy, deciderId),
            gt(bookings.startsAt, new Date()),
          ),
        )
        .returning({ id: bookings.id });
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
  const [cancelled] = await db
    .update(bookings)
    .set({ status: "cancelled" })
    .where(and(own, inArray(bookings.status, ["pending", "approved"]), gt(bookings.startsAt, new Date())))
    .returning({ id: bookings.id });
  if (cancelled) return { ok: true, id };

  const [booking] = await db.select().from(bookings).where(own);
  if (!booking) return refuse(404, "This booking no longer exists");
  if (booking.status === "rejected" || booking.status === "cancelled") {
    return refuse(409, `This booking was already ${booking.status}`);
  }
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
    const rooms = await tx.select().from(venues).where(inArray(venues.id, venueIds)).orderBy(venues.id).for("no key update");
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
        requestedBy: sql<string>`coalesce(${requester.displayName}, ${requester.email})`,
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
    return { ok: true, blocked: true, inTheWay: [] };
  });
}

export async function unblockRoom(id: string): Promise<boolean> {
  const removed = await db
    .delete(bookings)
    .where(and(eq(bookings.id, id), eq(bookings.status, "blocked")))
    .returning({ id: bookings.id });
  return removed.length > 0;
}
