import type { MoveBooking } from "@fest/shared";
import { eq, inArray } from "drizzle-orm";
import { db } from "../../db";
import { dbErrorCode, OVERLAP } from "../../db/errors";
import { bookings, flexibleChoices, flexibleRequests, venues } from "../../db/schema";
import { type Outcome, refuse } from "../../outcome";
import { timeRange } from "../../short-time";
import { changesBetween, record } from "../activity/record";
import { festTimes } from "../bookings/bookings";
import { fitsWishes } from "./fits";

// Gives an approved booking another room or time, within what its club asked for. Only a flexible
// request says what else would be fine, so a normal booking cannot be moved.
export async function moveBooking(id: string, moverId: string, wanted: MoveBooking): Promise<Outcome> {
  const startsAt = new Date(wanted.startsAt);
  const endsAt = new Date(wanted.endsAt);
  const { opens, closes } = await festTimes();
  if (startsAt < opens || endsAt > closes) return refuse(400, "Rooms can only be booked during the fest");
  if (startsAt <= new Date()) return refuse(400, "The start has already passed");

  try {
    return await db.transaction(async (tx) => {
      const [found] = await tx.select({ venueId: bookings.venueId }).from(bookings).where(eq(bookings.id, id));
      if (!found) return refuse(404, "This booking no longer exists");
      // Both rooms, in the same order as everywhere else: someone may be blocking or deleting either.
      const rooms = await tx.select().from(venues).where(inArray(venues.id, [found.venueId, wanted.venueId])).orderBy(venues.id).for("no key update");
      const [booking] = await tx.select().from(bookings).where(eq(bookings.id, id)).for("update");
      if (!booking || booking.status === "blocked") return refuse(404, "This booking no longer exists");
      if (booking.requestedBy === moverId) return refuse(403, "Someone else has to change your own booking");
      if (booking.status !== "approved") return refuse(409, `This booking is ${booking.status}`);
      if (booking.venueId !== found.venueId) return refuse(409, "Someone else just moved this booking");
      if (booking.startsAt <= new Date()) return refuse(409, "This booking has already started");

      const before = rooms.find((one) => one.id === booking.venueId);
      const room = rooms.find((one) => one.id === wanted.venueId);
      if (!before || !room || room.deletedAt) return refuse(404, "This room no longer exists");
      const [request] = await tx.select().from(flexibleRequests).where(eq(flexibleRequests.bookingId, id));
      if (!request) return refuse(409, "The club asked for exactly this room and time");
      const choices = await tx.select().from(flexibleChoices).where(eq(flexibleChoices.requestId, request.id));
      if (!fitsWishes(request, choices, room, startsAt, endsAt)) return refuse(400, "This does not fit what the club asked for");

      const changes = changesBetween(
        { Room: before.name, Time: timeRange(booking.startsAt, booking.endsAt) },
        { Room: room.name, Time: timeRange(startsAt, endsAt) },
      );
      if (changes.length === 0) return { ok: true, id };
      await tx.update(bookings).set({ venueId: room.id, startsAt, endsAt }).where(eq(bookings.id, id));
      await record(tx, { action: "rooms.move", personId: booking.requestedBy, eventId: booking.eventId, venueId: room.id, changes });
      return { ok: true, id };
    });
  } catch (err) {
    // The bookings_no_overlap rule of PostgreSQL has the last word.
    if (dbErrorCode(err) === OVERLAP) return refuse(409, "The room is already booked or blocked for part of this time");
    throw err;
  }
}
