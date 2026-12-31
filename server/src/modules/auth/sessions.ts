import { randomBytes } from "node:crypto";
import { type CurrentUser, permissionsSchema } from "@fest/shared";
import { and, eq, gt, isNull, lt, ne } from "drizzle-orm";
import { db } from "../../db";
import { roles, sessions, users } from "../../db/schema";
import { env } from "../../env";
import { sha256 } from "../../sha256";
import { record } from "../activity/record";
import { isDemoAccount, isDemoAdmin } from "./demo";

export const SESSION_LENGTH_MS = 7 * 24 * 60 * 60 * 1000;

// Returns the random code that goes in the cookie. The database only keeps its hash.
export async function createSession(userId: string): Promise<string> {
  await db.delete(sessions).where(and(eq(sessions.userId, userId), lt(sessions.expiresAt, new Date())));

  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_LENGTH_MS);
  await db.transaction(async (tx) => {
    await tx.insert(sessions).values({ tokenHash: sha256(token), userId, expiresAt });
    await record(tx, { action: "auth.sign-in" }, { actorId: userId });
  });
  return token;
}

export async function deleteSession(token: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.tokenHash, sha256(token)));
}

// Ends every other sign-in of this person, and says how many there were.
export function deleteOtherSessions(userId: string, token: string): Promise<number> {
  return db.transaction(async (tx) => {
    const ended = await tx
      .delete(sessions)
      .where(and(eq(sessions.userId, userId), ne(sessions.tokenHash, sha256(token))))
      .returning({ expiresAt: sessions.expiresAt });
    const count = ended.filter(({ expiresAt }) => expiresAt > new Date()).length;
    if (count > 0) await record(tx, { action: "auth.sign-out-elsewhere", details: `${count} ${count === 1 ? "device" : "devices"}` });
    return count;
  });
}

// Reads the role on every request, so a changed permission applies immediately.
export async function findSessionUser(token: string): Promise<CurrentUser | null> {
  const [row] = await db
    .select({ user: users, role: roles })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .innerJoin(roles, eq(roles.id, users.roleId))
    .where(and(eq(sessions.tokenHash, sha256(token)), gt(sessions.expiresAt, new Date()), isNull(users.removedAt)));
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
    needsName: user.displayName === null,
    pictureUrl: user.pictureUrl,
    phones: user.phones,
    role: role.name,
    permissions: permissionsSchema.parse(role),
  };
}
