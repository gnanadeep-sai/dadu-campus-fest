import { randomInt } from "node:crypto";
import type { Stall } from "@fest/shared";
import { and, eq } from "drizzle-orm";
import { db, type Transaction } from "../../db";
import { personName } from "../../db/person-name";
import { roles, stalls, users } from "../../db/schema";

const read = (tx: Transaction | typeof db) =>
  tx
    .select({ userId: stalls.userId, code: stalls.code, name: personName() })
    .from(stalls)
    .innerJoin(users, eq(users.id, stalls.userId))
    .innerJoin(roles, eq(roles.id, users.roleId))
    .$dynamic();

// Someone whose role may no longer take payments cannot be paid, although their code stays theirs.
export async function findStall(code: string, tx: Transaction | typeof db = db): Promise<(Stall & { userId: string }) | undefined> {
  const [stall] = await read(tx).where(and(eq(stalls.code, code), eq(roles.canRedeemCoupons, true)));
  return stall;
}

// The code of this person's stall. The first time, it tries random codes until one is free. The
// unique rule in PostgreSQL decides that, so two stalls can never get the same one.
export async function ownStall(userId: string): Promise<Stall> {
  for (let tries = 0; tries < 200; tries++) {
    const [mine] = await read(db).where(eq(stalls.userId, userId));
    if (mine) return { code: mine.code, name: mine.name };
    await db.insert(stalls).values({ userId, code: String(randomInt(1000, 10_000)) }).onConflictDoNothing();
  }
  throw new Error("No free stall code was found");
}
