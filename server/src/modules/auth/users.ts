import { isBitsEmail, type Profile } from "@fest/shared";
import { eq, sql } from "drizzle-orm";
import { db } from "../../db";
import { roles, users } from "../../db/schema";
import { env } from "../../env";

export interface GooglePerson {
  googleId: string;
  email: string;
  name: string;
}

// Decides the role at each login. Returns null for someone who is not allowed in.
function decideRole(email: string, currentRole: string | undefined): string | null {
  if (env.ADMIN_EMAILS.includes(email)) return "admin";
  // Keep the role they have, unless it is admin: only the list above gives that.
  if (currentRole && currentRole !== "admin") return currentRole;
  if (isBitsEmail(email)) return "student";
  return null;
}

async function findUser(person: GooglePerson) {
  const query = () =>
    db
      .select({
        id: users.id,
        email: users.email,
        googleId: users.googleId,
        displayName: users.displayName,
        role: roles.name,
      })
      .from(users)
      .innerJoin(roles, eq(roles.id, users.roleId));

  const [byGoogleId] = await query().where(eq(users.googleId, person.googleId));
  if (byGoogleId) return byGoogleId;
  // Someone an admin added, signing in for the first time.
  const [byEmail] = await query().where(sql`lower(${users.email}) = lower(${person.email})`);
  return byEmail;
}

// Finds or creates the person's row. Returns their user id, or null if not allowed in.
export async function signInUser(person: GooglePerson): Promise<string | null> {
  const existing = await findUser(person);
  // The email already belongs to a different Google account.
  if (existing?.googleId && existing.googleId !== person.googleId) return null;

  const email = (existing?.email ?? person.email).toLowerCase();
  const roleName = decideRole(email, existing?.role);
  if (!roleName) return null;

  const [role] = await db.select({ id: roles.id }).from(roles).where(eq(roles.name, roleName));
  if (!role) throw new Error(`Role "${roleName}" is missing from the database`);

  const details = {
    googleId: person.googleId,
    name: person.name,
    displayName: existing?.displayName ?? person.name,
    roleId: role.id,
  };

  if (existing) {
    await db.update(users).set(details).where(eq(users.id, existing.id));
    return existing.id;
  }

  const [created] = await db
    .insert(users)
    .values({ email, ...details })
    .onConflictDoNothing()
    .returning({ id: users.id });
  // Nothing inserted means another login created the row a moment ago, so use that one.
  return created?.id ?? signInUser(person);
}

export async function updateProfile(userId: string, profile: Profile): Promise<void> {
  await db.update(users).set({ displayName: profile.displayName }).where(eq(users.id, userId));
}
