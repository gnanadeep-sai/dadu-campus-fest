import { createHash, randomBytes } from "node:crypto";
import { type CurrentUser, permissionsSchema } from "@fest/shared";
import { and, eq, gt, lt } from "drizzle-orm";
import { db } from "../../db";
import { roles, sessions, users } from "../../db/schema";
import { env } from "../../env";
import { isDemoAccount, isDemoAdmin } from "./demo";

export const SESSION_LENGTH_MS = 7 * 24 * 60 * 60 * 1000;

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

// Returns the random code that goes in the cookie. The database only keeps its hash.
export async function createSession(userId: string): Promise<string> {
  await db.delete(sessions).where(and(eq(sessions.userId, userId), lt(sessions.expiresAt, new Date())));

  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_LENGTH_MS);
  await db.insert(sessions).values({ tokenHash: hash(token), userId, expiresAt });
  return token;
}

export async function deleteSession(token: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.tokenHash, hash(token)));
}

// Reads the role on every request, so a changed permission applies immediately.
export async function findSessionUser(token: string): Promise<CurrentUser | null> {
  const [row] = await db
    .select({ user: users, role: roles })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .innerJoin(roles, eq(roles.id, users.roleId))
    .where(and(eq(sessions.tokenHash, hash(token)), gt(sessions.expiresAt, new Date())));
  if (!row) return null;

  const { user, role } = row;
  // Turning demo login off ends every demo session.
  if (isDemoAccount(user.email) && !env.DEMO_LOGIN) return null;
  // Someone taken off the admin list loses access without waiting for their session to end.
  const mayBeAdmin = env.ADMIN_EMAILS.includes(user.email.toLowerCase()) || isDemoAdmin(user.email);
  if (role.name === "admin" && !mayBeAdmin) return null;

  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName ?? user.email,
    pictureUrl: user.pictureUrl,
    phones: user.phones,
    role: role.name,
    permissions: permissionsSchema.parse(role),
  };
}
