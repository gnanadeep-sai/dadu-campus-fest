import { type AddMemberResult, isBitsEmail, type Role } from "@fest/shared";
import { and, count, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../../db";
import { roles, users } from "../../db/schema";
import { env } from "../../env";

const PAGE_SIZE = 50;

export async function listMembers(roleId: string, search: string) {
  // % and _ mean "anything" in a search, so mark typed ones as ordinary characters.
  const pattern = `%${search.replace(/[\\%_]/g, "\\$&")}%`;
  const matches = and(
    eq(users.roleId, roleId),
    or(ilike(users.email, pattern), ilike(users.displayName, pattern)),
  );
  const [members, [totals]] = await Promise.all([
    db
      .select({
        id: users.id,
        email: users.email,
        displayName: users.displayName,
        pictureUrl: users.pictureUrl,
      })
      .from(users)
      .where(matches)
      .orderBy(sql`lower(coalesce(${users.displayName}, ${users.email}))`, users.id)
      .limit(PAGE_SIZE),
    db.select({ total: count() }).from(users).where(matches),
  ]);
  return { members, total: totals?.total ?? 0 };
}

function whyRefused({ email, role }: Person): string | undefined {
  if (!z.email().safeParse(email).success) return "Not a valid email";
  if (role.name === "admin" || env.ADMIN_EMAILS.includes(email)) return "Admins are set in the server settings";
  if (role.name === "student" && !isBitsEmail(email)) return "Only BITS emails can be students";
  return undefined;
}

interface Person {
  email: string;
  role: Role;
}

// Gives each person their role and returns one result per person, in the same order.
// Works on the whole list at once, so 1000 people need only a handful of queries.
export async function addPeople(list: Person[]): Promise<AddMemberResult[]> {
  const people = list.map(({ email, role }) => ({ email: email.toLowerCase(), role }));
  const allowed = new Map(people.filter((person) => !whyRefused(person)).map(({ email, role }) => [email, role]));
  if (allowed.size === 0) {
    return people.map((person) => ({ email: person.email, status: "failed", message: whyRefused(person) ?? "" }));
  }

  // A transaction: if the database fails halfway, nothing is saved.
  const { before, saved } = await db.transaction(async (tx) => {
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
        .returning({ email: users.email });
      for (const { email } of created) saved.add(email);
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
        .returning({ email: lowerEmail });
      for (const { email } of moved) saved.add(email);
    }
    return { before, saved };
  });

  const done = new Set<string>();
  return people.map(({ email, role }): AddMemberResult => {
    const refused = whyRefused({ email, role });
    if (refused) return { email, status: "failed", message: refused };
    const old = before.get(email);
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

export async function addMembers(role: Role, emails: string[]): Promise<AddMemberResult[]> {
  const unique = new Set(emails.map((email) => email.trim().toLowerCase()).filter(Boolean));
  return addPeople([...unique].map((email) => ({ email, role })));
}

// BITS people go back to being students. Anyone else loses access, because only an
// admin can let them in. Returns false if the person does not have this role.
export async function removeMember(role: Role, userId: string): Promise<boolean> {
  const [member] = await db
    .select({ email: users.email })
    .from(users)
    .where(and(eq(users.id, userId), eq(users.roleId, role.id)));
  if (!member) return false;

  const thisMember = and(eq(users.id, userId), eq(users.roleId, role.id));
  if (!isBitsEmail(member.email)) {
    await db.delete(users).where(thisMember);
    return true;
  }
  const [student] = await db.select({ id: roles.id }).from(roles).where(eq(roles.name, "student"));
  if (!student) throw new Error('Role "student" is missing from the database');
  await db.update(users).set({ roleId: student.id }).where(thisMember);
  return true;
}
