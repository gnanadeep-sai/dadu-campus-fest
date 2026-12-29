import { randomInt } from "node:crypto";
import type { OwnStall } from "@fest/shared";
import { and, desc, eq, isNull, ne, sql } from "drizzle-orm";
import { db, type Transaction } from "../../db";
import { personName } from "../../db/person-name";
import { roles, stalls, users } from "../../db/schema";
import { record } from "../activity/record";

const read = (tx: Transaction | typeof db) =>
  tx
    .select({ userId: stalls.userId, code: stalls.code, open: stalls.open, name: personName() })
    .from(stalls)
    .innerJoin(users, eq(users.id, stalls.userId))
    .innerJoin(roles, eq(roles.id, users.roleId))
    .$dynamic();

// Someone whose role may no longer take payments cannot be paid, although their code stays theirs.
export async function findStall(code: string, tx: Transaction | typeof db = db): Promise<(OwnStall & { userId: string }) | undefined> {
  const [stall] = await read(tx).where(and(eq(stalls.code, code), eq(roles.canRedeemCoupons, true), isNull(users.removedAt)));
  return stall;
}

// For the list in the wallet: open ones first. Admins can take payments too, but are not a stall.
export async function listStalls(buyerId: string): Promise<OwnStall[]> {
  const found = await read(db)
    .where(and(eq(roles.canRedeemCoupons, true), eq(roles.canManageUsers, false), isNull(users.removedAt), ne(stalls.userId, buyerId)))
    .orderBy(desc(stalls.open), sql`lower(${personName()})`, stalls.code);
  return found.map(({ code, name, open }) => ({ code, name, open }));
}

// The code of this person's stall. The first time, it tries random codes until one is free. The
// unique rule in PostgreSQL decides that, so two stalls can never get the same one.
export async function ownStall(userId: string): Promise<OwnStall> {
  for (let tries = 0; tries < 200; tries++) {
    const [mine] = await read(db).where(eq(stalls.userId, userId));
    if (mine) return { code: mine.code, name: mine.name, open: mine.open };
    await db.insert(stalls).values({ userId, code: String(randomInt(1000, 10_000)) }).onConflictDoNothing();
  }
  throw new Error("No free stall code was found");
}

export const stallClosed = ({ name }: OwnStall) => `${name} is not taking payments right now`;

export async function setStallOpen(userId: string, open: boolean): Promise<OwnStall> {
  await ownStall(userId); // makes the stall if this is the first time
  await db.transaction(async (tx) => {
    const changed = await tx.update(stalls).set({ open }).where(and(eq(stalls.userId, userId), ne(stalls.open, open))).returning({ code: stalls.code });
    if (changed.length > 0) await record(tx, { action: "wallet.stall", details: open ? "Started payments" : "Stopped payments" });
  });
  return ownStall(userId);
}
