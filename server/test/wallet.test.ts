import { MAX_BALANCE_PAISE, PAY_CODE_SECONDS } from "@fest/shared";
import { eq, sql } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { db, pool } from "../src/db";
import { payCodes, users, wallets, walletTransactions } from "../src/db/schema";
import { removePeople } from "../src/modules/roles/members";
import { loginAs } from "./helpers";

const key = () => crypto.randomUUID();
const get = (cookie: string, path = "") => request(app).get(`/api/wallet${path}`).set("Cookie", cookie);
const post = (cookie: string, path: string, body: object = {}) =>
  request(app).post(`/api/wallet${path}`).set("Cookie", cookie).send(body);
const buy = (cookie: string, amountPaise: number, requestKey = key()) => post(cookie, "/coupons", { amountPaise, requestKey });
const newCode = async (cookie: string): Promise<string> => (await post(cookie, "/code").expect(200)).body.code;
const charge = (cookie: string, code: string, amountPaise: number, requestKey = key()) =>
  post(cookie, "/charge", { code, amountPaise, note: "Dosa", requestKey });
const balance = async (cookie: string): Promise<number> => (await get(cookie).expect(200)).body.balancePaise;
// Only TRUNCATE can empty the history: the trigger refuses DELETE.
const empty = () => db.execute(sql`truncate wallet_transactions, wallets, pay_codes, passes`);

let student: string;
let vendor: string;

beforeEach(async () => {
  await empty();
  await db.delete(users);
  student = await loginAs("student", "student@example.com");
  vendor = await loginAs("vendor", "vendor@example.com");
});
afterAll(async () => {
  await empty(); // other test files delete people, which these lines would prevent
  await pool.end();
});

// The most important rule: every balance is exactly what its history adds up to.
async function expectHistoryToAddUp() {
  const rows = await db
    .select({ balance: wallets.balancePaise, total: sql<string>`coalesce(sum(${walletTransactions.amountPaise}), 0)` })
    .from(wallets)
    .leftJoin(walletTransactions, eq(walletTransactions.userId, wallets.userId))
    .groupBy(wallets.userId);
  for (const row of rows) expect(row.balance).toBe(Number(row.total));
}

describe("who may do what", () => {
  it("needs a login", async () => {
    await request(app).get("/api/wallet").expect(401);
    await request(app).post("/api/wallet/charge").expect(401);
  });

  it("keeps buyers and sellers apart", async () => {
    await get(vendor).expect(403);
    await buy(vendor, 20000).expect(403);
    await post(vendor, "/code").expect(403);
    await charge(student, await newCode(student), 100).expect(403);
    await get(student, "/sales").expect(403);
    await post(student, `/sales/${key()}/refund`).expect(403);
  });
});

describe("buying coupons", () => {
  it("starts empty and adds each coupon to the balance", async () => {
    expect((await get(student).expect(200)).body).toEqual({ balancePaise: 0, lines: [] });
    expect((await buy(student, 20000).expect(200)).body).toBe(20000);
    expect((await buy(student, 50000).expect(200)).body).toBe(70000);
    const { lines } = (await get(student)).body;
    expect(lines.map((line: { amountPaise: number; balanceAfterPaise: number }) => [line.amountPaise, line.balanceAfterPaise])).toEqual([
      [50000, 70000],
      [20000, 20000],
    ]);
  });

  it("refuses impossible amounts", async () => {
    for (const amount of [0, -5000, 99, 150.5, 500001, "200", null]) {
      await post(student, "/coupons", { amountPaise: amount, requestKey: key() }).expect(400);
    }
    expect(await balance(student)).toBe(0);
  });

  it("adds a repeated request only once, even when both arrive together", async () => {
    const same = key();
    const replies = await Promise.all(Array.from({ length: 6 }, () => buy(student, 20000, same)));
    expect(replies.map(({ status }) => status)).toEqual(Array(6).fill(200));
    expect(await balance(student)).toBe(20000);
    await buy(student, 50000, same).expect(409);
  });

  it("keeps every one of several purchases at once, and stops at the limit", async () => {
    const replies = await Promise.all(Array.from({ length: 5 }, () => buy(student, 300000)));
    expect(replies.filter(({ status }) => status === 200)).toHaveLength(3);
    expect(await balance(student)).toBe(900000);
    expect(900000).toBeLessThanOrEqual(MAX_BALANCE_PAISE);
    await expectHistoryToAddUp();
  });
});

describe("paying with a code", () => {
  beforeEach(async () => {
    await buy(student, 20000).expect(200);
  });

  it("moves the money and tells both sides", async () => {
    const made = (await post(student, "/code").expect(200)).body;
    const sale = (await charge(vendor, made.code, 8000).expect(200)).body;
    expect(sale).toMatchObject({ buyer: "student@example.com", amountPaise: 8000, note: "Dosa", refunded: false });
    const wallet = (await get(student)).body;
    expect(wallet.balancePaise).toBe(12000);
    expect(wallet.lines[0]).toMatchObject({ kind: "payment", amountPaise: -8000, seller: "vendor@example.com", payCodeId: made.id });
    expect((await get(vendor, "/sales")).body).toMatchObject({ takenPaise: 8000, count: 1, sales: [{ id: sale.id }] });
  });

  it("accepts the QR text and a typed code", async () => {
    await charge(vendor, `FESTPAY:${await newCode(student)}`, 100).expect(200);
    const code = await newCode(student);
    await charge(vendor, ` ${code.slice(0, 4).toLowerCase()}-${code.slice(4, 8)} ${code.slice(8)}`, 100).expect(200);
  });

  it("uses a code only once when ten stalls scan it together", async () => {
    const code = await newCode(student);
    const stalls = await Promise.all(Array.from({ length: 10 }, () => loginAs("vendor")));
    const replies = await Promise.all(stalls.map((stall) => charge(stall, code, 1000)));
    expect(replies.map(({ status }) => status).sort()).toEqual([200, ...Array(9).fill(409)]);
    expect(await balance(student)).toBe(19000);
    await expectHistoryToAddUp();
  });

  it("refuses a used code later, from a screenshot for example", async () => {
    const code = await newCode(student);
    await charge(vendor, code, 1000).expect(200);
    expect((await charge(vendor, code, 1000).expect(409)).body.error).toContain("already used");
    await newCode(student); // a newer code does not bring the old one back
    await charge(vendor, code, 1000).expect(409);
    expect(await balance(student)).toBe(19000);
  });

  it("answers a repeated request without charging again", async () => {
    const code = await newCode(student);
    const same = key();
    const first = await charge(vendor, code, 1000, same).expect(200);
    expect((await charge(vendor, code, 1000, same).expect(200)).body).toEqual(first.body);
    await charge(vendor, code, 2000, same).expect(409);
    await charge(await loginAs("vendor"), code, 1000, same).expect(409);
    expect(await balance(student)).toBe(19000);
  });

  it("refuses made-up, replaced and expired codes", async () => {
    await charge(vendor, "ABCDEFGHJKMN", 1000).expect(404);
    await charge(vendor, "not a code", 1000).expect(400);
    const old = await newCode(student);
    const current = await newCode(student);
    await charge(vendor, old, 1000).expect(404);
    await db.update(payCodes).set({ expiresAt: new Date(Date.now() - 1) });
    expect((await charge(vendor, current, 1000).expect(409)).body.error).toContain("expired");
    expect(await balance(student)).toBe(20000);
  });

  it("gives codes a short life and stores only their hash", async () => {
    const { code, expiresAt } = (await post(student, "/code").expect(200)).body;
    expect(Date.parse(expiresAt) - Date.now()).toBeLessThanOrEqual(PAY_CODE_SECONDS * 1000);
    const [stored] = await db.select().from(payCodes);
    expect(JSON.stringify(stored)).not.toContain(code);
  });

  it("charges nothing when there is not enough, and the code still works afterwards", async () => {
    const code = await newCode(student);
    await charge(vendor, code, 20001).expect(409);
    expect(await balance(student)).toBe(20000);
    await charge(vendor, code, 20000).expect(200);
    expect(await balance(student)).toBe(0);
  });

  it("does not let anyone take money from themselves", async () => {
    const club = await loginAs("club"); // may both pay and sell
    await buy(club, 5000).expect(200);
    await charge(club, await newCode(club), 1000).expect(409);
    expect(await balance(club)).toBe(5000);
  });

  it("refuses impossible prices", async () => {
    const code = await newCode(student);
    for (const amount of [0, -1000, 50, 10.5]) await charge(vendor, code, amount).expect(400);
    expect(await balance(student)).toBe(20000);
  });
});

describe("refunds", () => {
  let saleId: string;
  beforeEach(async () => {
    await buy(student, 20000).expect(200);
    saleId = (await charge(vendor, await newCode(student), 8000).expect(200)).body.id;
  });

  it("gives the money back once, even when asked many times together", async () => {
    const replies = await Promise.all(Array.from({ length: 6 }, () => post(vendor, `/sales/${saleId}/refund`)));
    expect(replies.map(({ status }) => status).sort()).toEqual([200, ...Array(5).fill(409)]);
    expect(await balance(student)).toBe(20000);
    expect((await get(vendor, "/sales")).body).toMatchObject({ takenPaise: 0, sales: [{ refunded: true }] });
    await expectHistoryToAddUp();
  });

  it("is only for the stall that took the payment", async () => {
    await post(await loginAs("vendor"), `/sales/${saleId}/refund`).expect(404);
    await post(vendor, `/sales/${key()}/refund`).expect(404);
    await post(vendor, "/sales/abc/refund").expect(404);
    const { lines } = (await get(student)).body;
    await post(vendor, `/sales/${lines[1].id}/refund`).expect(404); // a coupon is not a payment
    expect(await balance(student)).toBe(12000);
  });
});

describe("rules inside PostgreSQL", () => {
  beforeEach(async () => {
    await buy(student, 20000).expect(200);
  });

  it("never lets a balance go below zero", async () => {
    await expect(db.update(wallets).set({ balancePaise: -1 })).rejects.toThrow();
  });

  it("never changes or deletes history", async () => {
    await expect(db.update(walletTransactions).set({ note: "changed" })).rejects.toThrow();
    await expect(db.delete(walletTransactions)).rejects.toThrow();
    expect((await get(student)).body.lines).toHaveLength(1);
  });

  it("keeps people who have a wallet or took payments", async () => {
    await charge(vendor, await newCode(student), 1000).expect(200);
    const attendee = await loginAs("attendee", "attendee@example.com");
    await buy(attendee, 1000).expect(200);
    const people = await db.select().from(users);
    const ids = people.filter(({ email }) => ["vendor@example.com", "attendee@example.com"].includes(email)).map(({ id }) => id);
    const results = await removePeople(ids, false);
    expect(results.map(({ status, message }) => [status, message.includes("wallet payments")])).toEqual([
      ["failed", true],
      ["failed", true],
    ]);
  });
});
