import { type BuyCoupon, type Earnings, formatRupees, MAX_BALANCE_PAISE, type Payment, paymentNumber, type payStallSchema, type Sales, LINES_PER_PAGE, pagesFor, type Wallet } from "@fest/shared";
import { and, asc, count, desc, eq, inArray, isNull, type SQL, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { z } from "zod";
import { db, type Transaction } from "../../db";
import { dbErrorCode, UNIQUE_VIOLATION } from "../../db/errors";
import { personName } from "../../db/person-name";
import { type events, passes, users, wallets, walletTransactions } from "../../db/schema";
import { record, thisIsAbout } from "../activity/record";
import { findStall, stallClosed } from "./stalls";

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

async function attempt<T>(work: (tx: Transaction) => Promise<T>): Promise<Outcome<T>> {
  try {
    return { ok: true, value: await db.transaction(work) };
  } catch (err) {
    if (err instanceof Refused) return { ok: false, status: err.status, error: err.message };
    throw err;
  }
}

const seller = alias(users, "seller");

export async function getWallet(userId: string, askedPage: number): Promise<Wallet> {
  // One moment for all reads, so the balance always matches the newest line.
  return db.transaction(
    async (tx) => {
      const [wallet] = await tx.select().from(wallets).where(eq(wallets.userId, userId));
      const mine = eq(walletTransactions.userId, userId);
      const place = pagesFor(await tx.$count(walletTransactions, mine), askedPage);
      const lines = await tx
        .select({ line: walletTransactions, seller: sql<string | null>`${personName(seller)}` })
        .from(walletTransactions)
        .leftJoin(seller, eq(seller.id, walletTransactions.sellerId))
        .where(mine)
        .orderBy(desc(walletTransactions.line))
        .limit(LINES_PER_PAGE)
        .offset((place.page - 1) * LINES_PER_PAGE);
      return {
        balancePaise: wallet?.balancePaise ?? 0,
        lines: lines.map(({ line, seller }) => ({
          id: line.id,
          kind: line.kind,
          amountPaise: line.amountPaise,
          balanceAfterPaise: line.balanceAfterPaise,
          seller,
          note: line.note,
          createdAt: line.createdAt.toISOString(),
        })),
        ...place,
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
    await record(tx, { action: "wallet.coupon", amountPaise });
    return balance;
  });
}

// Pays a stall. All of it happens or none of it does. Only the buyer's own request can do this, so
// a stall can never take money by itself.
export function payStall(userId: string, { code, amountPaise, note, requestKey }: z.output<typeof payStallSchema>): Promise<Outcome<Payment>> {
  return attempt(async (tx) => {
    const stall = await findStall(code, tx);
    if (!stall) throw new Refused(404, "No stall has this code");
    if (stall.userId === userId) throw new Refused(409, "You cannot pay yourself");
    thisIsAbout({ personId: stall.userId, amountPaise });

    // Locks this wallet: a second payment from the same person waits here until we finish, so two
    // payments can never spend the same money.
    const [wallet] = await tx.select().from(wallets).where(eq(wallets.userId, userId)).for("update");
    const result = (line: typeof walletTransactions.$inferSelect): Payment => ({
      id: line.id,
      stall: stall.name,
      amountPaise: -line.amountPaise,
      balanceAfterPaise: line.balanceAfterPaise,
      note: line.note,
    });

    // The same request again, because the first reply got lost: answer as the first time.
    const [done] = await tx
      .select()
      .from(walletTransactions)
      .where(and(eq(walletTransactions.userId, userId), eq(walletTransactions.requestKey, requestKey)));
    if (done) {
      if (done.kind === "payment" && done.sellerId === stall.userId && done.amountPaise === -amountPaise) return result(done);
      throw new Refused(409, "This payment was already made with other details");
    }

    // Only now, so that repeating a payment that went through still gets its answer.
    if (!stall.open) throw new Refused(409, `${stallClosed(stall)}. Nothing was paid`);
    if (!wallet || wallet.balancePaise < amountPaise) throw new Refused(409, "Not enough money in your wallet. Nothing was paid");
    const balanceAfterPaise = wallet.balancePaise - amountPaise;
    await tx.update(wallets).set({ balancePaise: balanceAfterPaise }).where(eq(wallets.userId, userId));
    const [saved] = await tx
      .insert(walletTransactions)
      .values({ userId, kind: "payment", amountPaise: -amountPaise, balanceAfterPaise, sellerId: stall.userId, note: note || null, requestKey })
      .returning();
    if (!saved) throw new Error("The payment was not saved");
    await record(tx, { action: "wallet.pay", personId: stall.userId, amountPaise, details: `${paymentNumber(saved.id)}${note ? ` · ${note}` : ""}` });
    return result(saved);
  });
}

// Buys an event pass from the balance. The caller has locked the wallet and seen that there is
// enough, and saves the pass in the same transaction. Returns the id of the payment.
export async function payForPasses(tx: Transaction, { userId, event, count }: { userId: string; event: typeof events.$inferSelect; count: number }): Promise<string[]> {
  const [wallet] = await tx
    .update(wallets)
    .set({ balancePaise: sql`${wallets.balancePaise} - ${event.pricePaise * count}` })
    .where(eq(wallets.userId, userId))
    .returning();
  if (!wallet) throw new Error("The caller locks the wallet first");
  const lines = Array.from({ length: count }, (_, i) => ({
    userId,
    kind: "payment" as const,
    amountPaise: -event.pricePaise,
    balanceAfterPaise: wallet.balancePaise + event.pricePaise * (count - 1 - i),
    sellerId: event.organiserId,
    eventId: event.id,
    note: event.name,
    requestKey: crypto.randomUUID(), // the key of the passes already stops repeats
  }));
  const saved = await tx.insert(walletTransactions).values(lines).returning({ id: walletTransactions.id });
  return saved.map(({ id }) => id);
}

// Pays back every pass that matches: one that a club takes away, or all of a cancelled event.
export async function refundPasses(tx: Transaction, which: SQL | undefined): Promise<void> {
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
  await record(tx, lines.map(({ userId, eventId, amountPaise }) => ({ action: "wallet.refund", personId: userId, eventId, amountPaise, details: "Event pass" })));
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
            isNull(walletTransactions.eventId),
          ),
        );
      if (!payment) throw new Refused(404, "This payment does not exist");
      thisIsAbout({ personId: payment.userId, amountPaise: -payment.amountPaise });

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
      await record(tx, { action: "wallet.refund", personId: payment.userId, amountPaise, details: `${paymentNumber(payment.id)}${payment.note ? ` · ${payment.note}` : ""}` });
      return null;
    });
  } catch (err) {
    // The unique rule on refund_of refused a second refund, which also undid the balance.
    if (dbErrorCode(err) === UNIQUE_VIOLATION) return { ok: false, status: 409, error: "This payment was already refunded" };
    throw err;
  }
}

const refundLine = alias(walletTransactions, "refund_line");

// Passes are listed with their event instead.
const atStall = (sellerId: string) => and(eq(walletTransactions.sellerId, sellerId), isNull(walletTransactions.eventId));

export async function listSales(sellerId: string, askedPage: number): Promise<Sales> {
  const theirs = and(atStall(sellerId), eq(walletTransactions.kind, "payment"));
  const place = pagesFor(await db.$count(walletTransactions, theirs), askedPage);
  const rows = await db
    .select({ line: walletTransactions, buyer: personName(), refundId: refundLine.id })
    .from(walletTransactions)
    .innerJoin(users, eq(users.id, walletTransactions.userId))
    .leftJoin(refundLine, eq(refundLine.refundOf, walletTransactions.id))
    .where(theirs)
    .orderBy(desc(walletTransactions.line))
    .limit(LINES_PER_PAGE)
    .offset((place.page - 1) * LINES_PER_PAGE);
  const sales = rows.map(({ line, buyer, refundId }) => ({
    id: line.id,
    buyer,
    amountPaise: -line.amountPaise,
    note: line.note,
    refunded: refundId !== null,
    createdAt: line.createdAt.toISOString(),
  }));
  return { sales, ...place };
}

export async function getEarnings(sellerId: string): Promise<Earnings> {
  const kinds = await db
    .select({
      kind: walletTransactions.kind,
      lines: count(),
      paise: sql<number>`abs(sum(${walletTransactions.amountPaise}))`.mapWith(Number), // payments are negative for the buyer
    })
    .from(walletTransactions)
    .where(atStall(sellerId))
    .groupBy(walletTransactions.kind);
  const taken = kinds.find(({ kind }) => kind === "payment");
  const givenBack = kinds.find(({ kind }) => kind === "refund");
  return {
    totalPaise: taken?.paise ?? 0,
    refundedPaise: givenBack?.paise ?? 0,
    payments: taken?.lines ?? 0,
    refunds: givenBack?.lines ?? 0,
  };
}
