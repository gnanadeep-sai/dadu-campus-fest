import { type Dashboard, dashboardSchema } from "@fest/shared";
import { eq, sql } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { db, pool } from "../src/db";
import { bookings, events, flexibleRequests, passes, users, venues, wallets, walletTransactions } from "../src/db/schema";
import { addEventFor, clearEvents, loginAs } from "./helpers";

const inHours = (hours: number) => new Date(Date.now() + hours * 3_600_000);
const load = async (): Promise<Dashboard> =>
  dashboardSchema.parse((await request(app).get("/api/dashboard").set("Cookie", admin).expect(200)).body);
const idOf = async (email: string) => (await db.select().from(users).where(eq(users.email, email)))[0]?.id ?? "";

let admin: string;
let clubId: string;
let adminId: string;
let studentId: string;
let hallId: string;
let roomId: string;

async function empty() {
  await db.execute(sql`truncate wallet_transactions, wallets, passes, sale_notes`);
  await clearEvents();
}

beforeEach(async () => {
  await empty();
  await db.delete(users);
  await db.delete(venues);
  const added = await db.insert(venues).values([{ name: "Hall", capacity: 100 }, { name: "Room", capacity: 20 }]).returning();
  [hallId = "", roomId = ""] = added.map(({ id }) => id);
  admin = await loginAs("admin", "admin@example.com");
  await loginAs("club", "club@example.com");
  await loginAs("student", "student@example.com");
  [adminId, clubId, studentId] = await Promise.all(["admin@example.com", "club@example.com", "student@example.com"].map(idOf)) as [string, string, string];
});
afterAll(async () => {
  await empty();
  await pool.end();
});

type Status = "pending" | "approved" | "blocked" | "cancelled";
async function book(status: Status, from: number, to: number, venueId = hallId, name = `${status} ${from}`) {
  const eventId = status === "blocked" ? null : await addEventFor(clubId, { name });
  const [booking] = await db
    .insert(bookings)
    .values({ venueId, eventId, requestedBy: clubId, purpose: name, headcount: 5, startsAt: inHours(from), endsAt: inHours(to), status, decidedBy: adminId, decidedAt: new Date() })
    .returning();
  return booking?.id ?? "";
}
const ask = async (purpose: string, latestEnd: number, createdAt: Date, status: "waiting" | "withdrawn" = "waiting") =>
  db.insert(flexibleRequests).values({
    eventId: await addEventFor(clubId, { name: purpose }), requestedBy: clubId, purpose, headcount: 5, minMinutes: 60, maxMinutes: 60, earliestStart: inHours(latestEnd - 5), latestEnd: inHours(latestEnd), anyRoom: true, status, createdAt,
  });

describe("the dashboard", () => {
  it("is only for people who may see it", async () => {
    await request(app).get("/api/dashboard").expect(401);
    for (const role of ["student", "attendee", "club", "vendor", "coordinator"]) {
      await request(app).get("/api/dashboard").set("Cookie", await loginAs(role)).expect(403);
    }
  });

  it("works while nothing has happened yet", async () => {
    const page = await load();
    expect(page.approvals).toEqual({ waiting: 0, oldest: [] });
    expect(page.bookings).toEqual({ approved: 0, rooms: 2, roomsInUse: 0 });
    expect(page.sales).toEqual({ todayPaise: 0, totalPaise: 0, couponsPaise: 0, topStalls: [], topClubs: [] });
    expect(page.footfall).toEqual({ today: 0, total: 0, events: [] });
  });

  it("lists requests that can still be decided, the oldest first", async () => {
    await ask("Newer", 10, inHours(-1));
    await ask("Older", 10, inHours(-3));
    await ask("Too late", -1, inHours(-9));
    await ask("Withdrawn", 10, inHours(-9), "withdrawn");
    await db.update(bookings).set({ createdAt: inHours(-2) }).where(eq(bookings.id, await book("pending", 5, 6)));
    await book("pending", -5, -4);
    const { approvals } = await load();
    expect(approvals.waiting).toBe(3);
    expect(approvals.oldest.map(({ purpose }) => purpose)).toEqual(["Older", "pending 5", "Newer"]);
  });

  it("counts the rooms in use now, without blocked or cancelled ones", async () => {
    await book("approved", -1, 1);
    await book("blocked", -1, 1, roomId);
    await book("cancelled", -1, 1, roomId);
    await book("approved", 3, 4);
    await book("approved", -4, -3);
    const page = await load();
    expect(page.bookings).toMatchObject({ approved: 2, rooms: 2, roomsInUse: 1 });
  });

  it("takes refunds off the sales, and keeps today apart from earlier days", async () => {
    const stalls = ["dosa@example.com", "juice@example.com", "refunded@example.com"];
    for (const email of stalls) await loginAs("vendor", email);
    const [dosa = "", juice = "", refunded = ""] = await Promise.all(stalls.map(idOf));
    await db.insert(wallets).values({ userId: studentId, balancePaise: 0 });
    const line = { userId: studentId, balanceAfterPaise: 0 };
    const pay = (sellerId: string, amount: number, createdAt = new Date()) =>
      db.insert(walletTransactions)
        .values({ ...line, kind: "payment", sellerId, amountPaise: -amount, requestKey: crypto.randomUUID(), createdAt })
        .returning({ id: walletTransactions.id });
    await db.insert(walletTransactions).values({ ...line, kind: "coupon", amountPaise: 50000, requestKey: crypto.randomUUID() });
    await pay(juice, 3000);
    await pay(dosa, 8000, inHours(-30)); // always an earlier day
    const [back] = await pay(refunded, 1000);
    await db.insert(walletTransactions).values({ ...line, kind: "refund", sellerId: refunded, amountPaise: 1000, refundOf: back?.id });

    const { sales } = await load();
    expect(sales).toMatchObject({ todayPaise: 3000, totalPaise: 11000, couponsPaise: 50000 });
    expect(sales.topStalls.map(({ id, totalPaise }) => [id, totalPaise])).toEqual([[dosa, 8000], [juice, 3000]]);
    expect(sales.topClubs).toEqual([]);
  });

  it("lists stalls and clubs apart, by what was sold", async () => {
    for (const [role, email] of [["vendor", "stall@example.com"], ["club", "music@example.com"]] as const) await loginAs(role, email);
    const [stall, music] = [await idOf("stall@example.com"), await idOf("music@example.com")];
    const [concert] = await db.insert(events).values({ organiserId: music, name: "Concert", visibility: "public", pricePaise: 5000 }).returning();
    await db.insert(wallets).values({ userId: studentId, balancePaise: 0 });
    const sold = (line: { sellerId: string; amountPaise: number; eventId?: string; kind?: "refund"; refundOf?: string }) =>
      db.insert(walletTransactions).values({ userId: studentId, balanceAfterPaise: 0, kind: "payment", requestKey: line.kind ? undefined : crypto.randomUUID(), ...line }).returning();
    await sold({ sellerId: stall, amountPaise: -2000 });
    await sold({ sellerId: music, amountPaise: -5000, eventId: concert!.id });
    const [back] = await sold({ sellerId: music, amountPaise: -5000, eventId: concert!.id });
    await sold({ sellerId: music, amountPaise: 5000, eventId: concert!.id, kind: "refund", refundOf: back!.id });

    const { sales } = await load();
    expect(sales.topStalls).toMatchObject([{ id: stall, totalPaise: 2000 }]);
    expect(sales.topClubs).toMatchObject([{ id: music, totalPaise: 5000 }]);
    expect(sales.totalPaise).toBe(7000);
  });

  it("starts today at midnight in India", async () => {
    const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
    const midnight = new Date(`${day}T00:00:00+05:30`).getTime();
    await loginAs("vendor", "stall@example.com");
    const sellerId = await idOf("stall@example.com");
    await db.insert(wallets).values({ userId: studentId, balancePaise: 0 });
    for (const [amountPaise, moment] of [[-100, midnight - 1000], [-20, midnight]] as const) {
      await db.insert(walletTransactions).values({
        userId: studentId, kind: "payment", sellerId, amountPaise, balanceAfterPaise: 0,
        requestKey: crypto.randomUUID(), createdAt: new Date(moment),
      });
    }
    expect((await load()).sales).toMatchObject({ todayPaise: 20, totalPaise: 120 });
  });

  it("counts the people let in, for each event and altogether", async () => {
    await book("approved", 1, 2, hallId, "Soon");
    await book("approved", -30, -29, hallId, "Over");
    await addEventFor(clubId, { name: "No room yet" });
    const [soon] = await db.select().from(events).where(eq(events.name, "Soon"));
    const [over] = await db.select().from(events).where(eq(events.name, "Over"));
    const pass = (eventId = "", userId = "", checkedInAt?: Date) =>
      db.insert(passes).values({ eventId, userId, code: crypto.randomUUID(), checkedInAt, checkedInBy: checkedInAt && adminId });
    await pass(soon?.id, studentId, new Date());
    await pass(soon?.id, clubId);
    await pass(over?.id, studentId, inHours(-30));
    const { footfall } = await load();
    expect(footfall).toMatchObject({ today: 1, total: 2 });
    expect(footfall.events).toHaveLength(1);
    expect(footfall.events[0]).toMatchObject({ name: "Soon", admitted: 1, expected: 2 });
  });
});
