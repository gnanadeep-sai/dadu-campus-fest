import { type AddMemberResult, isBitsEmail, type Role } from "@fest/shared";
import { and, count, eq, ilike, or, sql } from "drizzle-orm";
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

async function addMember(role: Role, email: string): Promise<AddMemberResult> {
  const failed = (message: string): AddMemberResult => ({ email, status: "failed", message });
  if (!z.email().safeParse(email).success) return failed("Not a valid email");
  if (env.ADMIN_EMAILS.includes(email)) return failed("Admins are set in the server settings");
  if (role.name === "student" && !isBitsEmail(email)) return failed("Only BITS emails can be students");

  const [existing] = await db
    .select({ id: users.id, roleId: users.roleId, roleName: roles.name })
    .from(users)
    .innerJoin(roles, eq(roles.id, users.roleId))
    .where(sql`lower(${users.email}) = ${email}`);

  if (existing?.roleId === role.id) return { email, status: "unchanged", message: `Already ${role.name}` };
  if (existing) {
    await db.update(users).set({ roleId: role.id }).where(eq(users.id, existing.id));
    return { email, status: "moved", message: `Moved from ${existing.roleName}` };
  }
  const [created] = await db
    .insert(users)
    .values({ email, roleId: role.id })
    .onConflictDoNothing()
    .returning({ id: users.id });
  // The person signed in, or another admin added them, at this very moment.
  if (!created) return failed("Someone else just changed this person. Please try again");
  return { email, status: "added", message: "Added" };
}

export async function addMembers(role: Role, emails: string[]): Promise<AddMemberResult[]> {
  const unique = new Set(emails.map((email) => email.trim().toLowerCase()).filter(Boolean));
  const results: AddMemberResult[] = [];
  for (const email of unique) results.push(await addMember(role, email));
  return results;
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
