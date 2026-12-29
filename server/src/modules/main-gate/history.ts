import { type GateHistory, LINES_PER_PAGE, pagesFor } from "@fest/shared";
import { and, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { db } from "../../db";
import { personName } from "../../db/person-name";
import { gateScans, guests, users } from "../../db/schema";
import { guestsWithEvent, within as guestsWithin } from "../guests/admin";
import { within } from "./attendees";

const onPage = (page: number) => ({ limit: LINES_PER_PAGE, offset: (page - 1) * LINES_PER_PAGE });

// Who scanned. Demo accounts do not see the names of real people.
async function scannerNames(ids: (string | null)[], madeUpOnly: boolean) {
  const known = [...new Set(ids.filter((id) => id !== null))];
  if (known.length === 0) return new Map<string, string>();
  const rows = await db.select({ id: users.id, name: personName() }).from(users).where(and(inArray(users.id, known), within(madeUpOnly)));
  return new Map(rows.map(({ id, name }) => [id, name]));
}

// Every time an attendee went in or out, the newest first.
export async function attendeeHistory(madeUpOnly: boolean, askedPage: number): Promise<GateHistory> {
  const where = within(madeUpOnly);
  const lines = () => db.select({ id: gateScans.id, name: personName(), direction: gateScans.direction, at: gateScans.scannedAt, scannedBy: gateScans.scannedBy }).from(gateScans).innerJoin(users, eq(users.id, gateScans.userId)).where(where);
  const place = pagesFor(await db.$count(lines().as("lines")), askedPage);
  const { limit, offset } = onPage(place.page);
  const rows = await lines().orderBy(desc(gateScans.scannedAt), gateScans.id).limit(limit).offset(offset);
  const names = await scannerNames(rows.map(({ scannedBy }) => scannedBy), madeUpOnly);
  return { ...place, lines: rows.map(({ scannedBy, at, ...row }) => ({ ...row, at: at.toISOString(), guest: null, by: names.get(scannedBy) ?? null })) };
}

// Every guest who arrived, the newest first.
export async function guestHistory(madeUpOnly: boolean, askedPage: number): Promise<GateHistory> {
  const where = and(isNotNull(guests.arrivedAt), guestsWithin(madeUpOnly));
  const place = pagesFor(await db.$count(guests, where), askedPage);
  const { limit, offset } = onPage(place.page);
  const rows = await guestsWithEvent().where(where).orderBy(desc(guests.arrivedAt), guests.id).limit(limit).offset(offset);
  const names = await scannerNames(rows.map(({ guest }) => guest.letInBy), madeUpOnly);
  return {
    ...place,
    lines: rows.flatMap(({ guest: { id, name, arrivedAt, letInBy }, event, club, phones, room }) =>
      arrivedAt ? [{ id, name, direction: "in" as const, at: arrivedAt.toISOString(), guest: { event, club, phones, room }, by: names.get(letInBy ?? "") ?? null }] : [],
    ),
  };
}
