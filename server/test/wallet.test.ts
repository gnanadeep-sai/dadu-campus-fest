import { LIMITS, MAX_BALANCE_PAISE, type Sales, LINES_PER_PAGE, type Wallet } from "@fest/shared";
import { inArray, eq, sql } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { db, pool } from "../src/db";
import { stalls, users, wallets, walletTransactions } from "../src/db/schema";
import { removePeople } from "../src/modules/roles/members";
import { idOf, loginAs, roleNamed } from "./helpers";

const key = () => crypto.randomUUID();
const get = (cookie: string, path = "") => request(app).get(`/api/wallet${path}`).set("Cookie", cookie);
const post = (cookie: string, path: string, body: object = {}) =>
  request(app).post(`/api/wallet${path}`).set("Cookie", cookie).send(body);
const buy = (cookie: string, amountPaise: number, requestKey = key()) => post(cookie, "/coupons", { amountPaise, requestKey });
const codeOf = async (cookie: string): Promise<string> => (await get(cookie, "/stall").expect(200)).body.code;
const pay = (cookie: string, code: string, amountPaise: number, requestKey = key()) =>
  post(cookie, "/pay", { code, amountPaise, note: "Dosa", requestKey });
const balance = async (cookie: string): Promise<number> => (await get(cookie).expect(200)).body.balancePaise;
// Only TRUNCATE can empty the history: the trigger refuses DELETE.
const empty = () => db.execute(sql`truncate wallet_transactions, wallets, passes, sale_notes`);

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
    await request(app).post("/api/wallet/pay").expect(401);
  });

  it("keeps buyers and sellers apart", async () => {
    await get(vendor).expect(403);
    await buy(vendor, 20000).expect(403);
    await pay(vendor, "1234", 100).expect(403);
    await get(vendor, "/stalls/1234").expect(403);
    await get(student, "/stall").expect(403);
    await get(student, "/sales").expect(403);
    await get(student, "/earnings").expect(403);
    await post(student, `/sales/${key()}/refund`).expect(403);
  });
});

describe("buying coupons", () => {
  it("starts empty and adds each coupon to the balance", async () => {
    expect((await get(student).expect(200)).body).toEqual({ balancePaise: 0, lines: [], page: 1, pages: 1, total: 0 });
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

describe("a stall's code", () => {
  it("has 4 digits and never changes", async () => {
    const stall = (await get(vendor, "/stall").expect(200)).body;
    expect(stall).toEqual({ code: expect.stringMatching(/^[1-9]\d{3}$/), name: "vendor@example.com", open: true });
    expect((await get(vendor, "/stall")).body).toEqual(stall);
  });

  it("is one per stall, even when the page opens many times together", async () => {
    const codes = await Promise.all(Array.from({ length: 8 }, () => codeOf(vendor)));
    expect(new Set(codes).size).toBe(1);
    const others = await Promise.all(Array.from({ length: 10 }, async () => codeOf(await loginAs("vendor"))));
    expect(new Set([...others, codes[0]]).size).toBe(11);
  });

  it("tells the buyer whose it is", async () => {
    const code = await codeOf(vendor);
    expect((await get(student, `/stalls/${code}`).expect(200)).body).toEqual({ code, name: "vendor@example.com" });
    expect((await get(student, `/stalls/FESTPAY:${code}`).expect(200)).body.code).toBe(code);
    await get(student, `/stalls/${code === "1000" ? "1001" : "1000"}`).expect(404);
    for (const wrong of ["123", "12345", "abcd", "0123"]) await get(student, `/stalls/${wrong}`).expect(404);
  });

  it("stops working when the person may no longer take payments", async () => {
    await buy(student, 20000).expect(200);
    const code = await codeOf(vendor);
    await db.update(users).set({ roleId: (await roleNamed("attendee")).id }).where(eq(users.email, "vendor@example.com"));
    await get(student, `/stalls/${code}`).expect(404);
    await pay(student, code, 1000).expect(404);
    expect(await balance(student)).toBe(20000);
  });
});

describe("the list of stalls", () => {
  const names = async (cookie: string) => (await get(cookie, "/stalls").expect(200)).body.map(({ name, open }: { name: string; open: boolean }) => [name, open]);

  it("shows open ones first, and the code from it can be paid", async () => {
    const second = await loginAs("vendor", "another@example.com");
    await codeOf(vendor);
    await codeOf(second);
    await post(second, "/stall/open", { open: false }).expect(200);
    expect(await names(student)).toEqual([["vendor@example.com", true], ["another@example.com", false]]);
    await buy(student, 200_00).expect(200);
    const [stall] = (await get(student, "/stalls")).body;
    await pay(student, stall.code, 50_00).expect(200);
  });

  it("leaves out admins, yourself, and people who may no longer take payments", async () => {
    const admin = await loginAs("admin", "admin@example.com");
    await codeOf(admin);
    await codeOf(vendor);
    expect(await names(student)).toEqual([["vendor@example.com", true]]);
    await db.update(users).set({ roleId: (await roleNamed("student")).id }).where(eq(users.id, await idOf(vendor)));
    expect(await names(student)).toEqual([]);
  });

  it("needs the permission to pay", async () => {
    await request(app).get("/api/wallet/stalls").expect(401);
    await get(vendor, "/stalls").expect(403);
  });
});

describe("paying a stall", () => {
  let code: string;
  beforeEach(async () => {
    await buy(student, 20000).expect(200);
    code = await codeOf(vendor);
  });

  it("moves the money and tells both sides", async () => {
    const paid = (await pay(student, code, 8000).expect(200)).body;
    expect(paid).toMatchObject({ stall: "vendor@example.com", amountPaise: 8000, balanceAfterPaise: 12000, note: "Dosa" });
    const wallet = (await get(student)).body;
    expect(wallet.balancePaise).toBe(12000);
    expect(wallet.lines[0]).toMatchObject({ id: paid.id, kind: "payment", amountPaise: -8000, seller: "vendor@example.com" });
    expect((await get(vendor, "/sales")).body.sales).toMatchObject([
      { id: paid.id, buyer: "student@example.com", amountPaise: 8000, note: "Dosa", refunded: false },
    ]);
  });

  // Many at once, straight in the database: a request for each would use up the computer's ports.
  async function addPayments(amounts: number[]) {
    const [userId, sellerId] = [await idOf(student), await idOf(vendor)];
    await db.insert(walletTransactions).values(amounts.map((amount) => ({ userId, sellerId, kind: "payment" as const, amountPaise: -amount, balanceAfterPaise: 0, requestKey: key() })));
  }

  it("lists every payment, in pages", async () => {
    const amounts = Array.from({ length: LINES_PER_PAGE + 2 }, (_, n) => 100 + n);
    await addPayments(amounts);
    const page = async (asked: string): Promise<Sales> => (await get(vendor, `/sales?page=${asked}`).expect(200)).body;
    const [first, second] = [await page("1"), await page("2")];
    expect(first).toMatchObject({ page: 1, pages: 2, total: amounts.length });
    expect([...first.sales, ...second.sales].map(({ amountPaise }) => amountPaise)).toEqual(amounts.reverse());
    expect(first.sales).toHaveLength(LINES_PER_PAGE);
    expect(await page("99")).toEqual(second); // past the end means the last page
    expect(await page("abc")).toEqual(first);
  });

  it("keeps the buyer's whole history, in pages", async () => {
    await addPayments(Array(LINES_PER_PAGE + 1).fill(100));
    const page = async (asked: number): Promise<Wallet> => (await get(student, `?page=${asked}`).expect(200)).body;
    const [first, second] = [await page(1), await page(2)];
    expect(first).toMatchObject({ page: 1, pages: 2, total: LINES_PER_PAGE + 2 }); // and one coupon
    expect(second.balancePaise).toBe(first.balancePaise); // the balance now, whatever page is open
    expect(second.lines.map(({ kind }) => kind)).toEqual(["payment", "coupon"]);
    expect(new Set([...first.lines, ...second.lines].map(({ id }) => id)).size).toBe(LINES_PER_PAGE + 2);
    expect(await page(99)).toEqual(second);
  });

  it("accepts the text of the QR too", async () => {
    await pay(student, `FESTPAY:${code}`, 100).expect(200);
  });

  it("lets many people pay one stall at the same moment", async () => {
    const buyers = await Promise.all(Array.from({ length: 10 }, () => loginAs("student")));
    await Promise.all(buyers.map((buyer) => buy(buyer, 5000).expect(200)));
    const replies = await Promise.all(buyers.map((buyer) => pay(buyer, code, 1000)));
    expect(replies.map(({ status }) => status)).toEqual(Array(10).fill(200));
    expect((await get(vendor, "/earnings")).body).toMatchObject({ totalPaise: 10000, payments: 10 });
    await expectHistoryToAddUp();
  });

  it("never spends the same money twice, when paying from many phones together", async () => {
    const replies = await Promise.all(Array.from({ length: 6 }, () => pay(student, code, 8000)));
    expect(replies.map(({ status }) => status).sort()).toEqual([200, 200, 409, 409, 409, 409]);
    expect(await balance(student)).toBe(4000);
    await expectHistoryToAddUp();
  });

  it("pays a repeated request only once, even when all arrive together", async () => {
    const same = key();
    const replies = await Promise.all(Array.from({ length: 6 }, () => pay(student, code, 1000, same)));
    expect(replies.map(({ status }) => status)).toEqual(Array(6).fill(200));
    expect(new Set(replies.map(({ body }) => body.id)).size).toBe(1);
    expect(await balance(student)).toBe(19000);
    await pay(student, code, 2000, same).expect(409);
    await pay(student, await codeOf(await loginAs("vendor")), 1000, same).expect(409);
    expect(await balance(student)).toBe(19000);
  });

  it("pays nothing when there is not enough", async () => {
    await pay(student, code, 20001).expect(409);
    await pay(await loginAs("student"), code, 100).expect(409); // has no wallet yet
    expect(await balance(student)).toBe(20000);
    await pay(student, code, 20000).expect(200);
    expect(await balance(student)).toBe(0);
  });

  it("does not let anyone pay themselves", async () => {
    const admin = await loginAs("admin", "admin@example.com"); // may both pay and sell
    await buy(admin, 5000).expect(200);
    await pay(admin, await codeOf(admin), 1000).expect(409);
    expect(await balance(admin)).toBe(5000);
  });

  it("does not let clubs sell, not even with a code from before", async () => {
    const id = crypto.randomUUID();
    const club = await loginAs("club", `${id}@example.com`);
    const [user] = await db.select().from(users).where(eq(users.email, `${id}@example.com`));
    await db.insert(stalls).values({ userId: user!.id, code: "7007" });
    await request(app).get("/api/wallet/stall").set("Cookie", club).expect(403);
    await request(app).get("/api/wallet/sales").set("Cookie", club).expect(403);
    await pay(student, "7007", 1000).expect(404);
    expect(await balance(student)).toBe(20000);
    const listed = await request(app).get("/api/wallet/stalls").set("Cookie", student).expect(200);
    expect(JSON.stringify(listed.body)).not.toContain("7007");
  });

  it("refuses impossible prices", async () => {
    for (const amount of [0, -1000, 50, 10.5]) await pay(student, code, amount).expect(400);
    expect(await balance(student)).toBe(20000);
  });
});

describe("refunds", () => {
  let saleId: string;
  beforeEach(async () => {
    await buy(student, 20000).expect(200);
    saleId = (await pay(student, await codeOf(vendor), 8000).expect(200)).body.id;
  });

  it("gives the money back once, even when asked many times together", async () => {
    const replies = await Promise.all(Array.from({ length: 6 }, () => post(vendor, `/sales/${saleId}/refund`)));
    expect(replies.map(({ status }) => status).sort()).toEqual([200, ...Array(5).fill(409)]);
    expect(await balance(student)).toBe(20000);
    expect((await get(vendor, "/sales")).body.sales).toMatchObject([{ refunded: true }]);
    // The buyer's history names the payment that was given back
    expect((await get(student, "")).body.lines[0]).toMatchObject({ kind: "refund", refundOf: saleId });
    expect((await get(vendor, "/earnings")).body).toEqual({ totalPaise: 8000, refundedPaise: 8000, payments: 1, refunds: 1 });
    await expectHistoryToAddUp();
  });

  it("is taken off the earnings, which count only this stall", async () => {
    expect((await get(await loginAs("vendor"), "/earnings").expect(200)).body).toEqual({ totalPaise: 0, refundedPaise: 0, payments: 0, refunds: 0 });
    await pay(student, await codeOf(vendor), 5000).expect(200);
    await pay(student, await codeOf(await loginAs("vendor")), 700).expect(200);
    await post(vendor, `/sales/${saleId}/refund`).expect(200);
    expect((await get(vendor, "/earnings")).body).toEqual({ totalPaise: 13000, refundedPaise: 8000, payments: 2, refunds: 1 });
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
    await pay(student, await codeOf(vendor), 1000).expect(200);
    const attendee = await loginAs("attendee", "attendee@example.com");
    await buy(attendee, 1000).expect(200);
    const people = await db.select().from(users);
    const ids = people.filter(({ email }) => ["vendor@example.com", "attendee@example.com"].includes(email)).map(({ id }) => id);
    const results = await removePeople(ids, false);
    expect(results.map(({ status }) => status)).toEqual(["removed", "removed"]);
    expect(await db.$count(users, inArray(users.id, ids))).toBe(2); // only marked
  });
});

describe("the last purchase at a stall", () => {
  const last = async (cookie: string, code: string) => (await get(cookie, `/stalls/${code}/last`).expect(200)).body;

  it("is the newest one of this person at this stall, and not a refunded one", async () => {
    await buy(student, 20000).expect(200);
    const code = await codeOf(vendor);
    expect(await last(student, code)).toBeNull();
    await pay(student, code, 1000).expect(200);
    const { id } = (await pay(student, code, 2500).expect(200)).body;
    await pay(student, await codeOf(await loginAs("vendor")), 700).expect(200);
    expect(await last(student, code)).toEqual({ amountPaise: 2500, createdAt: expect.any(String) });
    expect(await last(await loginAs("student"), code)).toBeNull();
    await post(vendor, `/sales/${id}/refund`).expect(200);
    expect(await last(student, code)).toMatchObject({ amountPaise: 1000 });
  });

  it("is only for people with a wallet", async () => {
    await get(vendor, "/stalls/1234/last").expect(403);
    expect(await last(student, "abc")).toBeNull();
  });
});

describe("the stall's own list", () => {
  const list = async (search = "", cookie = vendor): Promise<Sales> => (await get(cookie, `/sales?search=${encodeURIComponent(search)}`).expect(200)).body;
  const note = (id: string, text: unknown, cookie = vendor) => post(cookie, `/sales/${id}/note`, { note: text });
  let id: string;
  beforeEach(async () => {
    await buy(student, 200000).expect(200);
    const code = await codeOf(vendor);
    id = (await pay(student, code, 8000).expect(200)).body.id;
    await post(student, "/pay", { code, amountPaise: 120000, note: "100% juice", requestKey: key() }).expect(200);
  });

  it("finds a payment by buyer, description, number or amount", async () => {
    expect((await list()).total).toBe(2);
    expect((await list("STUDENT@")).total).toBe(2);
    for (const search of ["dosa", "student dosa", "₹80", "80.00", `#${id.slice(0, 4)}`, `#${id.slice(0, 4).toUpperCase()}`]) {
      expect((await list(search)).sales.map((sale) => sale.id), search).toContain(id);
    }
    expect(await list("₹1,200")).toMatchObject({ total: 1, sales: [{ note: "100% juice" }] });
    expect((await list("0%")).total).toBe(1); // a sign, not "anything"
    expect(await list("dosa juice")).toMatchObject({ total: 0, sales: [], page: 1, pages: 1 });
    expect((await list("dosa", await loginAs("vendor"))).total).toBe(0);
  });

  it("keeps a note that only the stall sees, and finds it", async () => {
    await note(id, "  Table 4 ").expect(200);
    expect((await list("table")).sales).toMatchObject([{ id, note: "Dosa", ownNote: "Table 4" }]);
    expect(JSON.stringify((await get(student)).body)).not.toContain("Table 4");
    await note(id, "Table 5").expect(200);
    expect((await list("table 5")).sales).toMatchObject([{ ownNote: "Table 5" }]);
    await post(vendor, `/sales/${id}/refund`).expect(200);
    await note(id, " ").expect(200); // also after a refund
    expect((await list("dosa")).sales).toMatchObject([{ ownNote: null, refunded: true }]);
    await expectHistoryToAddUp();
  });

  it("refuses notes on payments of others, and too long ones", async () => {
    await note(id, "Mine", await loginAs("vendor")).expect(404);
    await note(id, "Mine", student).expect(403);
    await note(key(), "Mine").expect(404);
    await note("abc", "Mine").expect(404);
    const [coupon] = await db.select().from(walletTransactions).where(eq(walletTransactions.kind, "coupon"));
    await note(coupon?.id ?? "", "Mine").expect(404);
    await note(id, "x".repeat(LIMITS.saleNote + 1)).expect(400);
    await note(id, 5).expect(400);
    expect((await list("dosa")).sales).toMatchObject([{ ownNote: null }]);
  });
});

describe("stopping payments", () => {
  const setOpen = (cookie: string, open: unknown) => post(cookie, "/stall/open", { open });

  it("refuses new payments until the stall starts again, and keeps its code", async () => {
    await buy(student, 20000).expect(200);
    const code = await codeOf(vendor);
    const sent = key();
    const paid = (await pay(student, code, 1000, sent).expect(200)).body;

    expect((await setOpen(vendor, false).expect(200)).body).toMatchObject({ code, open: false });
    expect((await get(student, `/stalls/${code}`).expect(409)).body.error).toContain("not taking payments");
    await pay(student, code, 1000).expect(409);
    expect((await pay(student, code, 1000, sent).expect(200)).body.id).toBe(paid.id); // a repeat of the earlier one
    expect(await balance(student)).toBe(19000);
    await post(vendor, `/sales/${paid.id}/refund`).expect(200); // refunds still work

    await setOpen(vendor, true).expect(200);
    await pay(student, code, 1000).expect(200);
  });

  it("stops only this stall, and only its owner can do it", async () => {
    await buy(student, 20000).expect(200);
    const other = await loginAs("vendor");
    await setOpen(other, false).expect(200);
    await pay(student, await codeOf(other), 1000).expect(409);
    await pay(student, await codeOf(vendor), 1000).expect(200);
    await setOpen(student, false).expect(403);
    await setOpen(vendor, 1).expect(400);
  });
});
