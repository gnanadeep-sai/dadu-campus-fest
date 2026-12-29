import { type AttendeePass, ENTRY_NOT_SCANNED, type EntryTimes, EXIT_NOT_SCANNED, type GateMovement, isAttendee } from "@fest/shared";
import { and, desc, eq, ilike, isNull, lte, gte, or, sql } from "drizzle-orm";
import { db, type Transaction } from "../../db";
import { personName } from "../../db/person-name";
import { attendeePasses, gateScans, roles, users } from "../../db/schema";
import { randomCode } from "../../random-code";
import { shortTime } from "../../short-time";
import { record, thisIsAbout } from "../activity/record";
import { refuse, type Refusal } from "../bookings/bookings";

export type Scanned = { ok: true; movement: GateMovement } | Refusal;

export const within = (madeUpOnly: boolean) => (madeUpOnly ? ilike(users.email, "%@example.com") : undefined);

// An attendee gets their QR the first time they open it, or when an admin sets their times.
export async function readOwnPass(userId: string): Promise<AttendeePass> {
  await db.insert(attendeePasses).values({ userId, code: randomCode() }).onConflictDoNothing();
  const [pass] = await db.select().from(attendeePasses).where(eq(attendeePasses.userId, userId));
  if (!pass) throw new Error("The pass was not made");
  const [last] = await db.select({ at: gateScans.scannedAt }).from(gateScans).where(eq(gateScans.userId, userId)).orderBy(desc(gateScans.scannedAt)).limit(1);
  const { code, earliestEntry, latestEntry, isInside } = pass;
  return { code, isInside, earliest: earliestEntry?.toISOString() ?? null, latest: latestEntry?.toISOString() ?? null, lastScanAt: last?.at.toISOString() ?? null };
}

export interface PersonTimes {
  userId: string;
  earliest: Date | null;
  latest: Date | null;
}

export const timesText = ({ earliest, latest }: Pick<PersonTimes, "earliest" | "latest">) =>
  [earliest && `from ${shortTime(earliest)}`, latest && `until ${shortTime(latest)}`].filter(Boolean).join(" ") || "Any time";

// Returns the people whose times are now different.
export async function saveTimes(tx: Transaction, people: PersonTimes[]): Promise<Set<string>> {
  if (people.length === 0) return new Set();
  const { userId, earliestEntry, latestEntry } = attendeePasses;
  const changed = await tx
    .insert(attendeePasses)
    .values(people.map(({ userId, earliest, latest }) => ({ userId, code: randomCode(), earliestEntry: earliest, latestEntry: latest })))
    .onConflictDoUpdate({
      target: userId,
      set: { earliestEntry: sql`excluded.earliest_entry`, latestEntry: sql`excluded.latest_entry` },
      setWhere: sql`(${earliestEntry}, ${latestEntry}) is distinct from (excluded.earliest_entry, excluded.latest_entry)`,
    })
    .returning({ userId });
  return new Set(changed.map(({ userId }) => userId));
}

// For one person, on the Members page. Returns false if there is no such attendee.
export async function changeTimes(userId: string, { earliest, latest }: EntryTimes, madeUpOnly: boolean): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [person] = await tx.select({ role: roles.name }).from(users).innerJoin(roles, eq(roles.id, users.roleId)).where(and(eq(users.id, userId), isNull(users.removedAt), within(madeUpOnly)));
    if (!person || !isAttendee(person.role)) return false;
    const times = { earliest: earliest ? new Date(earliest) : null, latest: latest ? new Date(latest) : null };
    const changed = await saveTimes(tx, [{ userId, ...times }]);
    if (changed.size > 0) await record(tx, { action: "people.times", personId: userId, details: timesText(times) });
    return true;
  });
}

async function findPass(code: string, madeUpOnly: boolean) {
  const [found] = await db
    .select({ pass: attendeePasses, name: personName(), role: roles.name, removedAt: users.removedAt })
    .from(attendeePasses)
    .innerJoin(users, eq(users.id, attendeePasses.userId))
    .innerJoin(roles, eq(roles.id, users.roleId))
    .where(and(eq(attendeePasses.code, code), within(madeUpOnly)));
  return found;
}

// Moves the attendee and writes it down, both or neither. When two people scan the same QR
// together, PostgreSQL makes the second wait, and then it no longer matches.
async function move(userId: string, scannerId: string, direction: "in" | "out") {
  const { isInside, earliestEntry, latestEntry } = attendeePasses;
  const inTime = and(or(isNull(earliestEntry), lte(earliestEntry, sql`now()`)), or(isNull(latestEntry), gte(latestEntry, sql`now()`)));
  return db.transaction(async (tx) => {
    const moved = await tx
      .update(attendeePasses)
      .set({ isInside: direction === "in" })
      .where(and(eq(attendeePasses.userId, userId), direction === "in" ? and(eq(isInside, false), inTime) : eq(isInside, true)))
      .returning({ userId: attendeePasses.userId });
    if (moved.length === 0) return undefined;
    const [scan] = await tx.insert(gateScans).values({ userId, direction, scannedBy: scannerId }).returning();
    await record(tx, { action: direction === "in" ? "gate.in" : "gate.out", personId: userId });
    return scan;
  });
}

// Undefined if the QR belongs to no attendee.
export async function scanAttendee(scannerId: string, code: string, direction: "in" | "out", madeUpOnly: boolean): Promise<Scanned | undefined> {
  const found = await findPass(code, madeUpOnly);
  if (!found) return undefined;
  const { name, role, pass, removedAt } = found;
  thisIsAbout({ personId: pass.userId });
  // Someone who was removed or got another role while they were inside can still leave.
  if (direction === "in" && removedAt) return refuse(409, `${name} can no longer enter`);
  if (direction === "in" && !isAttendee(role)) return refuse(409, `${name} is no longer an attendee`);

  const scan = await move(pass.userId, scannerId, direction);
  if (scan) return { ok: true, movement: { id: scan.id, name, direction, at: scan.scannedAt.toISOString(), guest: null } };

  const now = await findPass(code, madeUpOnly);
  if (direction === "out") return refuse(409, ENTRY_NOT_SCANNED);
  if (now?.pass.isInside) return refuse(409, EXIT_NOT_SCANNED);
  const { earliestEntry, latestEntry } = now?.pass ?? pass;
  if (earliestEntry && earliestEntry > new Date()) return refuse(409, `${name} can enter only from ${shortTime(earliestEntry)}`);
  if (latestEntry) return refuse(409, `${name} could enter only until ${shortTime(latestEntry)}`);
  return refuse(409, "Please scan it again");
}
