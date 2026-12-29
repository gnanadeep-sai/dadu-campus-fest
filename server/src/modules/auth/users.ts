import { displayNameSchema, isBitsEmail, LIMITS } from "@fest/shared";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "../../db";
import { roles, users } from "../../db/schema";
import { env } from "../../env";
import { changesBetween, record } from "../activity/record";

interface GooglePerson {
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
        removedAt: users.removedAt,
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

function nameFromGoogle({ name, email }: GooglePerson): string {
  // "O'Neil K." becomes "O Neil K", because nobody asks admins to choose a name that fits the rules.
  const letters = name.replace(/[^\p{L}\p{M}]+/gu, " ").trim();
  const usable = displayNameSchema.safeParse(letters.slice(0, LIMITS.displayName));
  return usable.success ? usable.data : email;
}

// Finds or creates the person's row. Returns their user id, or null if not allowed in.
export async function signInUser(person: GooglePerson): Promise<string | null> {
  const existing = await findUser(person);
  // The email already belongs to a different Google account.
  if (existing?.googleId && existing.googleId !== person.googleId) return null;

  const email = (existing?.email ?? person.email).toLowerCase();
  // Only an admin can bring back someone who was removed. The admin list in the settings wins.
  if (existing?.removedAt && !env.ADMIN_EMAILS.includes(email)) return null;
  const roleName = decideRole(email, existing?.role);
  if (!roleName) return null;

  const [role] = await db.select({ id: roles.id }).from(roles).where(eq(roles.name, roleName));
  if (!role) throw new Error(`Role "${roleName}" is missing from the database`);

  const details = {
    googleId: person.googleId,
    name: person.name,
    // Admins get their Google name. Everyone else is asked to choose one.
    displayName: existing?.displayName ?? (roleName === "admin" ? nameFromGoogle(person) : null),
    roleId: role.id,
  };

  if (existing) {
    await db.update(users).set(existing.removedAt ? { ...details, removedAt: null } : details).where(eq(users.id, existing.id));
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

// Returns false if they already have a name, for example chosen a moment ago in another tab.
export async function chooseFirstName(userId: string, displayName: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const saved = await tx
      .update(users)
      .set({ displayName })
      .where(and(eq(users.id, userId), isNull(users.displayName)))
      .returning({ email: users.email });
    if (saved[0]) await record(tx, { action: "auth.name", details: saved[0].email });
    return saved.length > 0;
  });
}

export async function saveProfile(userId: string, details: { displayName: string; phones: string[] }): Promise<void> {
  await db.transaction(async (tx) => {
    const [before] = await tx.select().from(users).where(eq(users.id, userId)).for("update");
    await tx.update(users).set(details).where(eq(users.id, userId));
    const readable = (name: string | null, phones: string[]) => ({ Name: name ?? "None", "Contact numbers": phones.join(", ") || "None" });
    const changes = changesBetween(readable(before?.displayName ?? null, before?.phones ?? []), readable(details.displayName, details.phones));
    if (changes.length > 0) await record(tx, { action: "auth.profile", changes });
  });
}
