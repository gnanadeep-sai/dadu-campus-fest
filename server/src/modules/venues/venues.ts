import { MAX_VENUES, newVenueSchema, type NewVenue, TOO_MANY_VENUES, type VenueResult } from "@fest/shared";
import { and, asc, eq, gt, max } from "drizzle-orm";
import { readCsv } from "../../csv";
import { db } from "../../db";
import { dbErrorCode, UNIQUE_VIOLATION } from "../../db/errors";
import { bookings, venues } from "../../db/schema";
import { changesBetween, record } from "../activity/record";
import { type Outcome, refuse, type Refusal } from "../bookings/bookings";

export const listVenues = () => db.select().from(venues).orderBy(asc(venues.name));

const readable = ({ name, capacity }: NewVenue) => ({ Name: name, Capacity: String(capacity) });

const nameTaken = (name: string) => refuse(409, `There is already a venue called ${name}`);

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
      const [before] = await tx.select().from(venues).where(eq(venues.id, id)).for("update");
      if (!before) return false;
      await tx.update(venues).set(wanted).where(eq(venues.id, id));
      const changes = changesBetween(readable(before), readable(wanted));
      if (changes.length > 0) await record(tx, { action: "venues.change", venueId: id, changes });
      return true;
    });
    if (!found) return refuse(404, "This venue no longer exists");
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

// Reads lines of "name,capacity". A venue that exists gets the capacity in the file. Each line
// succeeds or fails on its own.
export async function importVenues(csv: string): Promise<{ results: VenueResult[] } | { error: string }> {
  const rows = readCsv(csv);
  if (/^(name|venue|room)$/i.test(rows[0]?.cells[0] ?? "")) rows.shift(); // the heading line
  if (rows.length === 0) return { error: "This file has no venues in it" };
  if (rows.length > MAX_VENUES) return { error: TOO_MANY_VENUES };

  const timesListed = new Map<string, number>();
  for (const { cells } of rows) {
    const key = (cells[0] ?? "").toLowerCase();
    timesListed.set(key, (timesListed.get(key) ?? 0) + 1);
  }

  return db.transaction(async (tx) => {
    // Always in the same order, so that two uploads cannot each wait for the other.
    const existing = new Map(
      (await tx.select().from(venues).orderBy(venues.id).for("no key update")).map((venue) => [venue.name.toLowerCase(), venue]),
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
        say("failed", "This venue is listed more than once");
        continue;
      }
      const venue = existing.get(name.toLowerCase());
      if (!venue) {
        const [added] = await tx.insert(venues).values(read.data).onConflictDoNothing().returning({ id: venues.id });
        if (added) {
          await record(tx, { action: "venues.add", venueId: added.id, details: `${read.data.capacity} people, from a file` });
          say("added", "Added");
        }
        else say("failed", "Someone else just added this venue");
      } else if (venue.capacity === read.data.capacity) {
        say("unchanged", "Already correct");
      } else if ((largest.get(venue.id) ?? 0) > read.data.capacity) {
        // Nobody reads 500 lines for this, so it is not done silently.
        say("failed", `A booking for ${largest.get(venue.id)} people would no longer fit. Edit this room by hand to change it anyway`);
      } else {
        await tx.update(venues).set({ capacity: read.data.capacity }).where(eq(venues.id, venue.id));
        await record(tx, { action: "venues.change", venueId: venue.id, details: "From a file", changes: changesBetween(readable(venue), readable({ ...venue, capacity: read.data.capacity })) });
        say("changed", "Changed");
      }
    }
    return { results };
  });
}
