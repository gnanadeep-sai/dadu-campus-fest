import { type DemoRole, demoRoles } from "@fest/shared";
import { eq, sql } from "drizzle-orm";
import { db } from "../../db";
import { roles, users } from "../../db/schema";
import { env } from "../../env";

// One shared account per role, for trying the app without a Google account.
// example.com is reserved for examples, so nobody can own these addresses.
const emailFor = (role: DemoRole) => `demo.${role}@example.com`;
const demoEmails = new Set(demoRoles.map(emailFor));

export const isDemoAccount = (email: string) => demoEmails.has(email.toLowerCase());
export const isDemoAdmin = (email: string) => email.toLowerCase() === emailFor("admin");

// Everyone in the seed data, and every demo account.
export const isMadeUp = (email: string) => email.toLowerCase().endsWith("@example.com");

// The demo accounts on offer: none when demo login is off. An admin may have deleted a role.
export async function listDemoRoles(): Promise<DemoRole[]> {
  if (!env.DEMO_LOGIN) return [];
  const existing = new Set((await db.select({ name: roles.name }).from(roles)).map(({ name }) => name.toLowerCase()));
  return demoRoles.filter((role) => existing.has(role));
}

// Creates the account the first time, and puts its name and role back every time after that,
// so each visitor starts from the same place. Returns null if this role is not on offer.
export async function openDemoAccount(name: DemoRole): Promise<string | null> {
  if (!env.DEMO_LOGIN) return null;
  const [role] = await db.select({ id: roles.id }).from(roles).where(eq(sql`lower(${roles.name})`, name));
  if (!role) return null;

  const displayName = `Demo ${name[0]?.toUpperCase()}${name.slice(1)}`;
  const details = { name: displayName, displayName, roleId: role.id };
  await db.insert(users).values({ email: emailFor(name), ...details }).onConflictDoNothing();
  const [user] = await db
    .update(users)
    .set({ ...details, removedAt: null })
    .where(eq(users.email, emailFor(name)))
    .returning({ id: users.id });
  return user?.id ?? null;
}
