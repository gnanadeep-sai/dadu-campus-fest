import { type BuyCoupon, type chargeSchema, formatRupees, MAX_BALANCE_PAISE, type Sale, type Sales, type Wallet } from "@fest/shared";
import { and, asc, count, desc, eq, gte, inArray, isNotNull, isNull, type SQL, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { z } from "zod";
import { db } from "../../db";
import { dbErrorCode, UNIQUE_VIOLATION } from "../../db/errors";
import { type events, passes, payCodes, users, wallets, walletTransactions } from "../../db/schema";
import { hashCode } from "./codes";

const LINES_SHOWN = 100;
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type Refusal = { ok: false; status: 404 | 409; error: string };
export type Outcome<T> = { ok: true; value: T } | Refusal;

// Thrown inside a transaction, because throwing is what makes PostgreSQL undo everything in it.
class Refused extends Error {
  constructor(
    readonly status: Refusal["status"],
    message: string,
  ) {
    super(message);
  }
}

async function attempt<T>(work: (tx: Tx) => Promise<T>): Promise<Outcome<T>> {
  try {
    return { ok: true, value: await db.transaction(work) };
  } catch (err) {
    if (err instanceof Refused) return { ok: false, status: err.status, error: err.message };
    throw err;
  }
}

const nameOf = (person: { displayName: typeof users.displayName; email: typeof users.email }) =>
  sql<string>`coalesce(${person.displayName}, ${person.email})`;

const seller = alias(users, "seller");

export async function getWallet(userId: string): Promise<Wallet> {
  // One moment for both reads, so the balance always matches the newest line.
  return db.transaction(
    async (tx) => {
      const [wallet] = await tx.select().from(wallets).where(eq(wallets.userId, userId));
      const lines = await tx
        .select({ line: walletTransactions, seller: sql<string | null>`coalesce(${seller.displayName}, ${seller.email})` })
        .from(walletTransactions)
        .leftJoin(seller, eq(seller.id, walletTransactions.sellerId))
        .where(eq(walletTransactions.userId, userId))
        .orderBy(desc(walletTransactions.line))
        .limit(LINES_SHOWN);
      return {
        balancePaise: wallet?.balancePaise ?? 0,
        lines: lines.map(({ line, seller }) => ({
          id: line.id,
          kind: line.kind,
          amountPaise: line.amountPaise,
          balanceAfterPaise: line.balanceAfterPaise,
          seller,
          note: line.note,
          payCodeId: line.payCodeHash,
          createdAt: line.createdAt.toISOString(),
        })),
      };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}

// Adds the coupon's value to the balance. Returns the new balance.
export function buyCoupon(userId: string, { amountPaise, requestKey }: BuyCoupon): Promise<Outcome<number>> {
  return attempt(async (tx) => {
    await tx.insert(wallets).values({ userId }).onConflictDoNothing();
    // Locks this wallet: a second purchase for the same person waits here until we finish.
    const [wallet] = await tx.select().from(wallets).where(eq(wallets.userId, userId)).for("update");
    if (!wallet) throw new Error("The wallet was not created");

    const [done] = await tx
      .select()
      .from(walletTransactions)
      .where(and(eq(walletTransactions.userId, userId), eq(walletTransactions.requestKey, requestKey)));
    if (done) {
      if (done.kind === "coupon" && done.amountPaise === amountPaise) return wallet.balancePaise;
      throw new Refused(409, "This purchase was already made with another amount");
    }

    const balance = wallet.balancePaise + amountPaise;
    if (balance > MAX_BALANCE_PAISE) {
      throw new Refused(409, `A wallet can hold at most ${formatRupees(MAX_BALANCE_PAISE)}`);
    }
    await tx.update(wallets).set({ balancePaise: balance }).where(eq(wallets.userId, userId));
    await tx
      .insert(walletTransactions)
      .values({ userId, kind: "coupon", amountPaise, balanceAfterPaise: balance, requestKey });
    return balance;
  });
}

async function readSale(tx: Tx, id: string): Promise<Sale> {
  const [row] = await tx
    .select({ line: walletTransactions, buyer: nameOf(users) })
    .from(walletTransactions)
    .innerJoin(users, eq(users.id, walletTransactions.userId))
    .where(eq(walletTransactions.id, id));
  if (!row) throw new Error("The payment was not saved");
  return {
    id,
    buyer: row.buyer,
    amountPaise: -row.line.amountPaise,
    note: row.line.note,
    refunded: false,
    createdAt: row.line.createdAt.toISOString(),
  };
}

// Takes a payment with the code from someone's QR. All of it happens or none of it does.
export function charge(sellerId: string, { code, amountPaise, note, requestKey }: z.output<typeof chargeSchema>): Promise<Outcome<Sale>> {
  const payCodeHash = hashCode(code);
  return attempt(async (tx) => {
    // Deleting the code is what uses it up. When two scans arrive together, PostgreSQL makes the
    // second wait, and then it finds nothing left to delete.
    const [used] = await tx.delete(payCodes).where(eq(payCodes.codeHash, payCodeHash)).returning();
    if (!used) {
      const [paid] = await tx.select().from(walletTransactions).where(eq(walletTransactions.payCodeHash, payCodeHash));
      // The same request again, because the first reply got lost: answer as the first time.
      if (paid && paid.sellerId === sellerId && paid.requestKey === requestKey && paid.amountPaise === -amountPaise) {
        return readSale(tx, paid.id);
      }
      throw paid
        ? new Refused(409, "This code was already used. Ask for a new one")
        : new Refused(404, "This code is not valid. Ask for a new one");
    }
    if (used.expiresAt <= new Date()) throw new Refused(409, "This code has expired. Ask for a new one");
    if (used.userId === sellerId) throw new Refused(409, "You cannot take a payment from yourself");

    // Checks and lowers the balance in one step, so two payments can never spend the same money.
    const [wallet] = await tx
      .update(wallets)
      .set({ balancePaise: sql`${wallets.balancePaise} - ${amountPaise}` })
      .where(and(eq(wallets.userId, used.userId), gte(wallets.balancePaise, amountPaise)))
      .returning();
    // Undoing brings the code back too, so they can buy a coupon and use the same code.
    if (!wallet) throw new Refused(409, "Not enough money in their wallet. Nothing was charged");

    const [saved] = await tx
      .insert(walletTransactions)
      .values({
        userId: used.userId,
        kind: "payment",
        amountPaise: -amountPaise,
        balanceAfterPaise: wallet.balancePaise,
        sellerId,
        note: note || null,
        requestKey,
        payCodeHash,
      })
      .returning({ id: walletTransactions.id });
    if (!saved) throw new Error("The payment was not saved");
    return readSale(tx, saved.id);
  });
}

// Buys an event pass from the balance. The caller has locked the wallet and seen that there is
// enough, and saves the pass in the same transaction. Returns the id of the payment.
export async function payForPass(tx: Tx, { userId, event }: { userId: string; event: typeof events.$inferSelect }): Promise<string> {
  const [wallet] = await tx
    .update(wallets)
    .set({ balancePaise: sql`${wallets.balancePaise} - ${event.pricePaise}` })
    .where(eq(wallets.userId, userId))
    .returning();
  if (!wallet) throw new Error("The caller locks the wallet first");
  const [saved] = await tx
    .insert(walletTransactions)
    .values({
      userId,
      kind: "payment",
      amountPaise: -event.pricePaise,
      balanceAfterPaise: wallet.balancePaise,
      sellerId: event.organiserId,
      eventId: event.id,
      note: event.name,
      requestKey: crypto.randomUUID(), // one pass per person and event already stops repeats
    })
    .returning({ id: walletTransactions.id });
  if (!saved) throw new Error("The payment was not saved");
  return saved.id;
}

// Pays back every pass that matches: one that a club takes away, or all of a cancelled event.
export async function refundPasses(tx: Tx, which: SQL | undefined): Promise<void> {
  const payments = await tx
    .select({ payment: walletTransactions })
    .from(passes)
    .innerJoin(walletTransactions, eq(walletTransactions.id, passes.paymentId))
    .where(which);
  if (payments.length === 0) return;
  // All wallets first, always in the same order, so two refunds never wait for each other.
  const buyers = payments.map(({ payment }) => payment.userId);
  const locked = await tx.select().from(wallets).where(inArray(wallets.userId, buyers)).orderBy(asc(wallets.userId)).for("update");
  const balances = new Map(locked.map(({ userId, balancePaise }) => [userId, balancePaise]));
  const lines = payments.map(({ payment }) => {
    const amountPaise = -payment.amountPaise;
    const balanceAfterPaise = (balances.get(payment.userId) ?? 0) + amountPaise;
    balances.set(payment.userId, balanceAfterPaise);
    const { userId, sellerId, eventId, note } = payment;
    return { userId, kind: "refund" as const, amountPaise, balanceAfterPaise, sellerId, eventId, note, refundOf: payment.id };
  });
  for (const userId of new Set(buyers)) {
    await tx.update(wallets).set({ balancePaise: balances.get(userId) }).where(eq(wallets.userId, userId));
  }
  await tx.insert(walletTransactions).values(lines);
}

// Gives back the whole amount of one of the seller's own payments at the stall. Event passes are
// refunded from the event instead, so that the pass goes too.
export async function refund(sellerId: string, paymentId: string): Promise<Outcome<null>> {
  try {
    return await attempt(async (tx) => {
      const [payment] = await tx
        .select()
        .from(walletTransactions)
        .where(
          and(
            eq(walletTransactions.id, paymentId),
            eq(walletTransactions.sellerId, sellerId),
            eq(walletTransactions.kind, "payment"),
            isNotNull(walletTransactions.payCodeHash),
          ),
        );
      if (!payment) throw new Refused(404, "This payment does not exist");

      const amountPaise = -payment.amountPaise;
      const [wallet] = await tx
        .update(wallets)
        .set({ balancePaise: sql`${wallets.balancePaise} + ${amountPaise}` })
        .where(eq(wallets.userId, payment.userId))
        .returning();
      if (!wallet) throw new Error("A payment always has a wallet");
      await tx.insert(walletTransactions).values({
        userId: payment.userId,
        kind: "refund",
        amountPaise,
        balanceAfterPaise: wallet.balancePaise,
        sellerId,
        note: payment.note,
        refundOf: payment.id,
      });
      return null;
    });
  } catch (err) {
    // The unique rule on refund_of refused a second refund, which also undid the balance.
    if (dbErrorCode(err) === UNIQUE_VIOLATION) return { ok: false, status: 409, error: "This payment was already refunded" };
    throw err;
  }
}

const refundLine = alias(walletTransactions, "refund_line");

export async function listSales(sellerId: string): Promise<Sales> {
  const theirs = and(eq(walletTransactions.sellerId, sellerId), isNull(walletTransactions.eventId)); // passes are listed with their event
  const [totals] = await db
    .select({
      // Payments are negative for the buyer, so the seller took the opposite of the sum.
      takenPaise: sql<number>`coalesce(-sum(${walletTransactions.amountPaise}), 0)`.mapWith(Number),
      count: count(sql`case when ${walletTransactions.kind} = 'payment' then 1 end`),
    })
    .from(walletTransactions)
    .where(theirs);

  const rows = await db
    .select({ line: walletTransactions, buyer: nameOf(users), refundId: refundLine.id })
    .from(walletTransactions)
    .innerJoin(users, eq(users.id, walletTransactions.userId))
    .leftJoin(refundLine, eq(refundLine.refundOf, walletTransactions.id))
    .where(and(theirs, eq(walletTransactions.kind, "payment")))
    .orderBy(desc(walletTransactions.line))
    .limit(LINES_SHOWN);
  return {
    takenPaise: totals?.takenPaise ?? 0,
    count: totals?.count ?? 0,
    sales: rows.map(({ line, buyer, refundId }) => ({
      id: line.id,
      buyer,
      amountPaise: -line.amountPaise,
      note: line.note,
      refunded: refundId !== null,
      createdAt: line.createdAt.toISOString(),
    })),
  };
}
