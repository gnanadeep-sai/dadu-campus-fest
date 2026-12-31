import { type DeleteVenueResult, MAX_VENUES, newVenueSchema, type NewVenue, TOO_MANY_VENUES, type VenueResult, type VenueUses } from "@fest/shared";
import { and, asc, eq, gt, inArray, isNull, max, or, sql } from "drizzle-orm";
import { readCsv } from "../../csv";
import { db, type Transaction } from "../../db";
import { dbErrorCode, UNIQUE_VIOLATION } from "../../db/errors";
import { personName } from "../../db/person-name";
import { bookings, flexibleChoices, flexibleRequests, passes, users, venues } from "../../db/schema";
import { type Outcome, type Refusal, refuse } from "../../outcome";
import { timeRange } from "../../short-time";
import { changesBetween, record } from "../activity/record";

const about = { id: venues.id, name: venues.name, capacity: venues.capacity };
export const listVenues = () => db.select(about).from(venues).where(isNull(venues.deletedAt)).orderBy(asc(venues.name));

const readable = ({ name, capacity }: NewVenue) => ({ Name: name, Capacity: String(capacity) });

const nameTaken = (name: string) => refuse(409, `There is already a room called ${name}`);

export async function addVenue(wanted: NewVenue): Promise<Outcome> {
  return db.transaction(async (tx) => {
    const [added] = await tx.insert(venues).values(wanted).onConflictDoNothing().returning({ id: venues.id });
    if (!added) return nameTaken(wanted.name);
    await record(tx, { action: "venues.add", venueId: added.id, details: `${wanted.capacity} people` });
    return { ok: true, id: added.id };
  });
}

// Bookings are kept when a room gets smaller. Returns how many no longer fit.
export async function changeVenue(id: string, wanted: NewVenue): Promise<{ ok: true; bookingsTooLarge: number } | Refusal> {
  try {
    const found = await db.transaction(async (tx) => {
      const [before] = await tx.select().from(venues).where(and(eq(venues.id, id), isNull(venues.deletedAt))).for("update");
      if (!before) return false;
      await tx.update(venues).set(wanted).where(eq(venues.id, id));
      const changes = changesBetween(readable(before), readable(wanted));
      if (changes.length > 0) await record(tx, { action: "venues.change", venueId: id, changes });
      return true;
    });
    if (!found) return refuse(404, "This room no longer exists");
  } catch (err) {
    if (dbErrorCode(err) === UNIQUE_VIOLATION) return nameTaken(wanted.name);
    throw err;
  }
  const bookingsTooLarge = await db.$count(
    bookings,
    and(eq(bookings.venueId, id), eq(bookings.status, "approved"), gt(bookings.endsAt, new Date()), gt(bookings.headcount, wanted.capacity)),
  );
  return { ok: true, bookingsTooLarge };
}

const DELETED = "The room was deleted";

const ahead = (id: string) => and(eq(bookings.venueId, id), gt(bookings.endsAt, new Date()));

// Bookings and requests that are not over.
const takenAhead = (read: Transaction | typeof db, id: string) =>
  read
    .select({ booking: bookings, requestedBy: personName(), passes: sql<number>`(select count(*) from ${passes} where ${passes.eventId} = ${bookings.eventId})`.mapWith(Number) })
    .from(bookings)
    .innerJoin(users, eq(users.id, bookings.requestedBy))
    .where(and(ahead(id), inArray(bookings.status, ["pending", "approved"])))
    .orderBy(bookings.startsAt, bookings.id);

// What deleting the room would take with it.
export async function usesOf(id: string): Promise<Outcome<VenueUses>> {
  const [room] = await db.select().from(venues).where(and(eq(venues.id, id), isNull(venues.deletedAt)));
  if (!room) return refuse(404, "This room no longer exists");
  const taken = await takenAhead(db, id);
  const named = await db
    .select({ request: flexibleRequests, rooms: sql<number>`count(distinct ${flexibleChoices.venueId})`.mapWith(Number) })
    .from(flexibleRequests)
    .leftJoin(flexibleChoices, eq(flexibleChoices.requestId, flexibleRequests.id))
    .where(and(eq(flexibleRequests.status, "waiting"), gt(flexibleRequests.latestEnd, new Date())))
    .groupBy(flexibleRequests.id)
    .having(or(eq(flexibleRequests.fixedVenueId, id), sql`bool_or(${flexibleChoices.venueId} = ${id})`));
  return {
    ok: true,
    inTheWay: taken.map(({ booking, requestedBy, passes }) => ({
      id: booking.id,
      venue: room.name,
      purpose: booking.purpose,
      requestedBy,
      startsAt: booking.startsAt.toISOString(),
      endsAt: booking.endsAt.toISOString(),
      waiting: booking.status === "pending",
      passes,
    })),
    blocks: await db.$count(bookings, and(ahead(id), eq(bookings.status, "blocked"))),
    flexible: named.length,
    onlyHere: named.filter(({ request, rooms }) => !request.anyRoom && rooms === 1).length,
  };
}

// Bookings and requests that are not over are cancelled only if the admin has already seen and agreed
// to each one; otherwise nothing changes. Past ones stay as they are.
export async function deleteVenue(id: string, adminId: string, cancelIds: string[]): Promise<Outcome<DeleteVenueResult>> {
  return db.transaction(async (tx) => {
    // Everything that books or gives out this room locks the row too, so nothing new can slip in.
    const [room] = await tx.select().from(venues).where(and(eq(venues.id, id), isNull(venues.deletedAt))).for("update");
    if (!room) return refuse(404, "This room no longer exists");

    const taken = await takenAhead(tx, id).for("update", { of: bookings }); // their clubs may be cancelling them right now
    const agreed = new Set(cancelIds);
    if (taken.some(({ booking }) => !agreed.has(booking.id))) return { ok: true, deleted: false };

    // A waiting request is rejected, so that its club sees the reason. Nobody can reject their own.
    const isRejected = ({ status, requestedBy }: typeof bookings.$inferSelect) => status === "pending" && requestedBy !== adminId;
    const rejected = taken.filter(({ booking }) => isRejected(booking)).map(({ booking }) => booking.id);
    const cancelled = taken.filter(({ booking }) => !isRejected(booking)).map(({ booking }) => booking.id);
    await tx
      .update(bookings)
      .set({ status: "rejected", rejectionReason: DELETED, decidedBy: adminId, decidedAt: new Date() })
      .where(inArray(bookings.id, rejected));
    await tx.update(bookings).set({ status: "cancelled", cancellationReason: DELETED }).where(inArray(bookings.id, cancelled));
    await record(
      tx,
      taken.map(({ booking }) => ({
        action: isRejected(booking) ? "rooms.reject" : booking.status === "pending" ? "rooms.withdraw" : "rooms.cancel",
        personId: booking.requestedBy,
        eventId: booking.eventId,
        venueId: id,
        details: `${timeRange(booking.startsAt, booking.endsAt)} · ${DELETED}`,
      })),
    );

    await tx.delete(bookings).where(and(ahead(id), eq(bookings.status, "blocked")));
    // Flexible requests stay. The allotment no longer offers this room to them.
    await tx.update(flexibleRequests).set({ fixedVenueId: null }).where(and(eq(flexibleRequests.fixedVenueId, id), eq(flexibleRequests.status, "waiting")));
    await tx.update(venues).set({ deletedAt: new Date() }).where(eq(venues.id, id));
    await record(tx, { action: "venues.delete", venueId: id, details: `${room.capacity} people` });
    return { ok: true, deleted: true };
  });
}

// Reads lines of "name,capacity". A venue that exists gets the capacity in the file. Each line
// succeeds or fails on its own.
export async function importVenues(csv: string): Promise<{ results: VenueResult[] } | { error: string }> {
  const rows = readCsv(csv);
  if (/^(name|venue|room)$/i.test(rows[0]?.cells[0] ?? "")) rows.shift(); // the heading line
  if (rows.length === 0) return { error: "This file has no rooms in it" };
  if (rows.length > MAX_VENUES) return { error: TOO_MANY_VENUES };

  const timesListed = new Map<string, number>();
  for (const { cells } of rows) {
    const key = (cells[0] ?? "").toLowerCase();
    timesListed.set(key, (timesListed.get(key) ?? 0) + 1);
  }

  return db.transaction(async (tx) => {
    // Always in the same order, so that two uploads cannot each wait for the other.
    const existing = new Map(
      (await tx.select().from(venues).where(isNull(venues.deletedAt)).orderBy(venues.id).for("no key update")).map((venue) => [venue.name.toLowerCase(), venue]),
    );
    const largest = new Map(
      (
        await tx
          .select({ venueId: bookings.venueId, people: max(bookings.headcount) })
          .from(bookings)
          .where(and(eq(bookings.status, "approved"), gt(bookings.endsAt, new Date())))
          .groupBy(bookings.venueId)
      ).map(({ venueId, people }) => [venueId, people ?? 0]),
    );

    const results: VenueResult[] = [];
    for (const { line, cells } of rows) {
      const [name = "", size = "", ...extra] = cells;
      const say = (status: VenueResult["status"], message: string) => results.push({ line, name, status, message });
      if (!name || !size || extra.some(Boolean)) {
        say("failed", "Each line must be: name,capacity");
        continue;
      }
      const read = newVenueSchema.safeParse({ name, capacity: /^\d+$/.test(size) ? Number(size) : Number.NaN });
      if (!read.success) {
        say("failed", read.error.issues[0]?.message ?? "Check this line");
        continue;
      }
      if ((timesListed.get(name.toLowerCase()) ?? 0) > 1) {
        say("failed", "This room is listed more than once");
        continue;
      }
      const venue = existing.get(name.toLowerCase());
      if (!venue) {
        const [added] = await tx.insert(venues).values(read.data).onConflictDoNothing().returning({ id: venues.id });
        if (added) {
          await record(tx, { action: "venues.add", venueId: added.id, details: `${read.data.capacity} people, from a file` });
          say("added", "Added");
        }
        else say("failed", "Someone else just added this room");
      } else if (venue.capacity === read.data.capacity) {
        say("unchanged", "Already correct");
      } else if ((largest.get(venue.id) ?? 0) > read.data.capacity) {
        // Nobody reads 500 lines for this, so it is not done silently.
        say("failed", `A booking for ${largest.get(venue.id)} people would no longer fit. Edit the room itself to change it anyway`);
      } else {
        await tx.update(venues).set({ capacity: read.data.capacity }).where(eq(venues.id, venue.id));
        await record(tx, { action: "venues.change", venueId: venue.id, details: "From a file", changes: changesBetween(readable(venue), readable({ ...venue, capacity: read.data.capacity })) });
        say("changed", "Changed");
      }
    }
    return { results };
  });
}
