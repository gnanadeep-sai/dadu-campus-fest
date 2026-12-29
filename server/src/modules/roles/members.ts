import { type AddMemberResult, isAttendee, isBitsEmail, LIMITS, MEMBERS_PER_PAGE, type Role } from "@fest/shared";
import { and, count, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../../db";
import { personName } from "../../db/person-name";
import { attendeePasses, bookings, events, flexibleRequests, gateScans, guests, passes, roles, users, wallets, walletTransactions } from "../../db/schema";
import { env } from "../../env";
import { record } from "../activity/record";
import { isDemoAccount, isMadeUp } from "../auth/demo";
import { saveTimes, timesText } from "../main-gate/attendees";
import { roleOrder } from "./roles";

export const ADMINS_IN_SETTINGS = "Admins are set in the server settings";
const STUDENTS_STAY = "Everyone with a BITS email is a student. Give them another role instead";

const HAS_EVENTS = "They have events, which must keep their name. Change their role instead";
const HAS_BOOKINGS = "They have room bookings, which must keep their name. Change their role instead";
const HAS_MONEY = "They have wallet payments, which must keep their name. Change their role instead";
const HAS_PASSES = "They have event passes, went through the main gate or let people in, which must keep their name. Change their role instead";
const DEMO_KEEPS_ROLE = "Demo accounts keep their role while demo login is on";
const DEMO_LIMIT = "The demo admin can only change made-up people (@example.com)";

const isProtectedDemo = (email: string) => env.DEMO_LOGIN && isDemoAccount(email);

// Anyone can open the demo admin, so it must never see or change real people.
// Every function below that touches people is told whether to stay within the made-up ones.
const within = (madeUpOnly: boolean) => (madeUpOnly ? ilike(users.email, "%@example.com") : undefined);

interface MemberFilter {
  madeUpOnly: boolean;
  roleIds: string[]; // empty means people of every role
  search: string;
  page: number;
}

export async function listMembers({ madeUpOnly, roleIds, search, page }: MemberFilter) {
  // % and _ mean "anything" in a search, so mark typed ones as ordinary characters.
  const pattern = `%${search.replace(/[\\%_]/g, "\\$&")}%`;
  const matches = and(
    within(madeUpOnly),
    roleIds.length > 0 ? inArray(users.roleId, roleIds) : undefined,
    or(ilike(users.email, pattern), ilike(users.displayName, pattern)),
  );
  const [totals] = await db.select({ total: count() }).from(users).where(matches);
  const total = totals?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / MEMBERS_PER_PAGE));
  // Removing people can make the last page disappear, so show the new last page instead.
  const shown = Math.min(page, pages);

  const rows = await db
    .select({
      earliest: attendeePasses.earliestEntry,
      latest: attendeePasses.latestEntry,
      id: users.id,
      email: users.email,
      displayName: users.displayName,
      pictureUrl: users.pictureUrl,
      role: { id: roles.id, name: roles.name },
    })
    .from(users)
    .innerJoin(roles, eq(roles.id, users.roleId))
    .leftJoin(attendeePasses, eq(attendeePasses.userId, users.id))
    .where(matches)
    .orderBy(...roleOrder, sql`lower(${personName()})`, users.id)
    .limit(MEMBERS_PER_PAGE)
    .offset((shown - 1) * MEMBERS_PER_PAGE);
  const members = rows.map(({ earliest, latest, ...member }) => ({
    ...member,
    entryTimes: isAttendee(member.role.name) ? { earliest: earliest?.toISOString() ?? null, latest: latest?.toISOString() ?? null } : null,
  }));
  return { members, total, page: shown, pages };
}

function whyRefused({ email, role }: Person, madeUpOnly: boolean): string | undefined {
  if (!z.email().max(LIMITS.email).safeParse(email).success) return "Not a valid email";
  if (madeUpOnly && !isMadeUp(email)) return DEMO_LIMIT;
  if (isProtectedDemo(email)) return DEMO_KEEPS_ROLE;
  if (role.name === "admin" || env.ADMIN_EMAILS.includes(email)) return ADMINS_IN_SETTINGS;
  if (role.name === "student" && !isBitsEmail(email)) return "Only BITS emails can be students";
  return undefined;
}

interface Person {
  email: string;
  role: Role;
  // When an attendee may enter by the main gate. Left out, their times stay as they are.
  times?: { earliest: Date | null; latest: Date | null } | undefined;
}

// Gives each person their role and returns one result per person, in the same order.
// Works on the whole list at once, so 1000 people need only a handful of queries.
export async function addPeople(list: Person[], madeUpOnly: boolean): Promise<AddMemberResult[]> {
  const people = list.map(({ email, ...person }) => ({ ...person, email: email.toLowerCase() }));
  const allowed = new Map(people.filter((person) => !whyRefused(person, madeUpOnly)).map(({ email, role }) => [email, role]));
  if (allowed.size === 0) {
    return people.map((person) => ({ email: person.email, status: "failed", message: whyRefused(person, madeUpOnly) ?? "" }));
  }

  // A transaction: if the database fails halfway, nothing is saved.
  const { before, saved, retimed } = await db.transaction(async (tx) => {
    const lowerEmail = sql<string>`lower(${users.email})`;
    const existing = await tx
      .select({ id: users.id, email: lowerEmail, roleId: users.roleId, roleName: roles.name })
      .from(users)
      .innerJoin(roles, eq(roles.id, users.roleId))
      .where(inArray(lowerEmail, [...allowed.keys()]));
    const before = new Map(existing.map((user) => [user.email, user]));
    const saved = new Set<string>();

    const isNew = [...allowed].filter(([email]) => !before.has(email));
    if (isNew.length > 0) {
      const created = await tx
        .insert(users)
        .values(isNew.map(([email, role]) => ({ email, roleId: role.id })))
        .onConflictDoNothing()
        .returning({ id: users.id, email: users.email });
      for (const { email } of created) saved.add(email);
      await record(tx, created.map(({ id, email }) => ({ action: "people.add", personId: id, details: `As ${allowed.get(email)?.name}` })));
    }

    // One update for each role that people are moving to.
    for (const roleId of new Set([...allowed.values()].map((role) => role.id))) {
      const ids = existing
        .filter((user) => allowed.get(user.email)?.id === roleId && user.roleId !== roleId)
        .map((user) => user.id);
      if (ids.length === 0) continue;
      const moved = await tx
        .update(users)
        .set({ roleId })
        .where(inArray(users.id, ids))
        .returning({ id: users.id, email: lowerEmail });
      for (const { email } of moved) saved.add(email);
      await record(tx, moved.map(({ id, email }) => ({ action: "people.role", personId: id, changes: [{ what: "Role", before: before.get(email)?.roleName ?? "", after: allowed.get(email)?.name ?? "" }] })));
    }

    // Once more, because some of these people were only just added.
    const timesByEmail = new Map(people.flatMap(({ email, role, times }) => (times && allowed.has(email) && isAttendee(role.name) ? [[email, times] as const] : [])));
    const attendees =
      timesByEmail.size === 0
        ? []
        : await tx
            .select({ id: users.id, email: lowerEmail })
            .from(users)
            .innerJoin(roles, eq(roles.id, users.roleId))
            .where(and(inArray(lowerEmail, [...timesByEmail.keys()]), eq(roles.name, "attendee")));
    const changed = await saveTimes(tx, attendees.flatMap(({ id, email }) => { const times = timesByEmail.get(email); return times ? [{ userId: id, ...times }] : []; }));
    const retimed = new Set(attendees.filter(({ id }) => changed.has(id)).map(({ email }) => email));
    await record(tx, attendees.flatMap(({ id, email }) => { const times = timesByEmail.get(email); return times && changed.has(id) ? [{ action: "people.times" as const, personId: id, details: timesText(times) }] : []; }));
    return { before, saved, retimed };
  });

  const done = new Set<string>();
  return people.map(({ email, role }): AddMemberResult => {
    const refused = whyRefused({ email, role }, madeUpOnly);
    if (refused) return { email, status: "failed", message: refused };
    const old = before.get(email);
    if (!done.has(email) && old?.roleId === role.id && retimed.has(email)) {
      done.add(email);
      return { email, status: "moved", message: "New check-in times" };
    }
    if (done.has(email) || old?.roleId === role.id) {
      return { email, status: "unchanged", message: `Already ${role.name}` };
    }
    // The person signed in, or another admin changed them, at this very moment.
    if (!saved.has(email)) {
      return { email, status: "failed", message: "Someone else just changed this person. Please try again" };
    }
    done.add(email);
    return old
      ? { email, status: "moved", message: `Moved from ${old.roleName} to ${role.name}` }
      : { email, status: "added", message: `Added as ${role.name}` };
  });
}

export async function addMembers(role: Role, emails: string[], madeUpOnly: boolean): Promise<AddMemberResult[]> {
  const unique = new Set(emails.map((email) => email.trim().toLowerCase()).filter(Boolean));
  return addPeople([...unique].map((email) => ({ email, role })), madeUpOnly);
}

export async function changeRoles(role: Role, userIds: string[], madeUpOnly: boolean): Promise<AddMemberResult[]> {
  const people = await db.select({ email: users.email }).from(users).where(and(inArray(users.id, userIds), within(madeUpOnly)));
  return addPeople(people.map(({ email }) => ({ email, role })), madeUpOnly);
}

// Corrects a typo or a rude name, because people cannot change their own. Returns what went wrong.
export async function renameMember(userId: string, displayName: string, madeUpOnly: boolean): Promise<{ status: 404 | 409; error: string } | null> {
  const [person] = await db
    .select({ email: users.email, displayName: users.displayName, role: roles.name })
    .from(users)
    .innerJoin(roles, eq(roles.id, users.roleId))
    .where(and(eq(users.id, userId), within(madeUpOnly)));
  if (!person) return { status: 404, error: "This person no longer exists" };
  if (isProtectedDemo(person.email)) return { status: 409, error: "Demo accounts keep their name while demo login is on" };
  if (person.role === "admin") return { status: 409, error: "Admins change their own name, on their profile" };
  if (!person.displayName) return { status: 409, error: "They have not chosen a name yet" };
  await db.transaction(async (tx) => {
    await tx.update(users).set({ displayName }).where(eq(users.id, userId));
    if (displayName !== person.displayName) await record(tx, { action: "people.rename", personId: userId, changes: [{ what: "Name", before: person.displayName ?? "", after: displayName }] });
  });
  return null;
}

// BITS people go back to being students. Anyone else loses access, because only an
// admin can let them in. People who are already gone are left out of the results.
export async function removePeople(userIds: string[], madeUpOnly: boolean): Promise<AddMemberResult[]> {
  return db.transaction(async (tx) => {
    const people = await tx
      .select({ id: users.id, email: users.email, roleName: roles.name })
      .from(users)
      .innerJoin(roles, eq(roles.id, users.roleId))
      .where(and(inArray(users.id, userIds), within(madeUpOnly)))
      .for("update", { of: users }); // nobody else can change these people until we finish

    const ids = people.map(({ id }) => id);
    const theirs = await tx
      .select({ requestedBy: bookings.requestedBy, decidedBy: bookings.decidedBy })
      .from(bookings)
      .where(or(inArray(bookings.requestedBy, ids), inArray(bookings.decidedBy, ids)));
    const theirRequests = await tx
      .select({ requestedBy: flexibleRequests.requestedBy, decidedBy: flexibleRequests.decidedBy })
      .from(flexibleRequests)
      .where(or(inArray(flexibleRequests.requestedBy, ids), inArray(flexibleRequests.decidedBy, ids)));
    const hasBookings = new Set([...theirs, ...theirRequests].flatMap(({ requestedBy, decidedBy }) => [requestedBy, decidedBy]));

    const organisers = await tx.selectDistinct({ id: events.organiserId }).from(events).where(inArray(events.organiserId, ids));
    const hasEvents = new Set(organisers.map(({ id }) => id));

    const withWallet = await tx.select({ id: wallets.userId }).from(wallets).where(inArray(wallets.userId, ids));
    const sellers = await tx
      .selectDistinct({ id: walletTransactions.sellerId })
      .from(walletTransactions)
      .where(inArray(walletTransactions.sellerId, ids));
    const hasMoney = new Set([...withWallet, ...sellers].map(({ id }) => id));

    const theirPasses = await tx
      .select({ holder: passes.userId, scanner: passes.checkedInBy })
      .from(passes)
      .where(or(inArray(passes.userId, ids), inArray(passes.checkedInBy, ids)));
    const theirGuests = await tx
      .select({ decidedBy: guests.decidedBy, letInBy: guests.letInBy })
      .from(guests)
      .where(or(inArray(guests.decidedBy, ids), inArray(guests.letInBy, ids)));
    const theirScans = await tx
      .selectDistinct({ userId: gateScans.userId, scannedBy: gateScans.scannedBy })
      .from(gateScans)
      .where(or(inArray(gateScans.userId, ids), inArray(gateScans.scannedBy, ids)));
    const hasPasses = new Set([...theirScans.flatMap(({ userId, scannedBy }) => [userId, scannedBy]), ...theirPasses.flatMap(({ holder, scanner }) => [holder, scanner]), ...theirGuests.flatMap(({ decidedBy, letInBy }) => [decidedBy, letInBy])]);

    const toStudent: string[] = [];
    const toDelete: string[] = [];
    const results = people.map(({ id, email, roleName }): AddMemberResult => {
      if (isProtectedDemo(email)) return { email, status: "failed", message: DEMO_KEEPS_ROLE };
      if (roleName === "admin" || env.ADMIN_EMAILS.includes(email.toLowerCase())) {
        return { email, status: "failed", message: ADMINS_IN_SETTINGS };
      }
      if (roleName === "student") return { email, status: "failed", message: STUDENTS_STAY };
      if (isBitsEmail(email)) {
        toStudent.push(id);
        return { email, status: "moved", message: `Moved from ${roleName} to student` };
      }
      if (hasBookings.has(id)) return { email, status: "failed", message: HAS_BOOKINGS };
      if (hasEvents.has(id)) return { email, status: "failed", message: HAS_EVENTS };
      if (hasMoney.has(id)) return { email, status: "failed", message: HAS_MONEY };
      if (hasPasses.has(id)) return { email, status: "failed", message: HAS_PASSES };
      toDelete.push(id);
      return { email, status: "removed", message: "Removed" };
    });

    // Before they are gone, because the log copies their names.
    const roleOf = new Map(people.map(({ id, email, roleName }) => [id, { email, roleName }]));
    await record(tx, [
      ...toDelete.map((id) => ({ action: "people.remove" as const, personId: id, details: `${roleOf.get(id)?.email}, was ${roleOf.get(id)?.roleName}` })),
      ...toStudent.map((id) => ({ action: "people.role" as const, personId: id, changes: [{ what: "Role", before: roleOf.get(id)?.roleName ?? "", after: "student" }] })),
    ]);
    if (toDelete.length > 0) await tx.delete(users).where(inArray(users.id, toDelete));
    if (toStudent.length > 0) {
      const [student] = await tx.select({ id: roles.id }).from(roles).where(eq(roles.name, "student"));
      if (!student) throw new Error('Role "student" is missing from the database');
      await tx.update(users).set({ roleId: student.id }).where(inArray(users.id, toStudent));
    }
    return results;
  });
}
