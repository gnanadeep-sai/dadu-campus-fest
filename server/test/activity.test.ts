import type { ActivityLine } from "@fest/shared";
import { and, eq, sql } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { db, pool } from "../src/db";
import { fillActivity } from "../src/db/seed-activity";
import { activity, bookings, passes, stalls, users, venues, wallets } from "../src/db/schema";
import { during, record } from "../src/modules/activity/record";
import { addEventFor, clearEvents, idOf, loginAs } from "./helpers";

const get = (cookie: string, path: string) => request(app).get(`/api${path}`).set("Cookie", cookie);
const post = (cookie: string, path: string, body: object = {}) => request(app).post(`/api${path}`).set("Cookie", cookie).send(body);
const patch = (cookie: string, path: string, body: object) => request(app).patch(`/api${path}`).set("Cookie", cookie).send(body);

let admin: string;
let club: string;
let student: string;
let vendor: string;
let event: string;

const log = async (query = "", cookie = admin): Promise<ActivityLine[]> => (await get(cookie, `/activity?${query}`).expect(200)).body.lines;
const actions = async (query = "") => (await log(query)).map(({ action }) => action);
const key = () => crypto.randomUUID();
const coupon = (rupees = 500, cookie = student) => post(cookie, "/wallet/coupons", { amountPaise: rupees * 100, requestKey: key() });
const take = (eventId = event, pricePaise = 0, count = 1, requestKey = key()) => post(student, "/passes", { eventId, count, pricePaise, people: 1, requestKey });
// A refusal is written just after its answer was sent.
const refused = (query = "") => expect.poll(() => log(`outcome=refused&${query}`), { timeout: 3000 });

beforeEach(async () => {
  await clearEvents();
  await db.delete(wallets);
  await db.delete(stalls);
  await db.delete(users);
  await db.delete(venues);
  admin = await loginAs("admin", "admin@example.com");
  club = await loginAs("club", "club@example.com");
  student = await loginAs("student", "student@example.com");
  vendor = await loginAs("vendor", "vendor@example.com");
  event = await addEventFor(await idOf(club));
  await db.execute(sql`truncate activity`);
});
afterAll(async () => {
  await clearEvents();
  await db.delete(wallets);
  await db.delete(stalls);
  await pool.end();
});

describe("what is written", () => {
  it("says who got passes, for which event and for how much", async () => {
    const paid = await addEventFor(await idOf(club), { name: "Gala", pricePaise: 100_00 });
    await coupon().expect(200);
    await take(paid, 100_00, 2).expect(200);
    const [line] = await log("actions=passes.get");
    expect(line).toMatchObject({
      outcome: "done",
      actor: { name: "student@example.com", role: "student" },
      person: { name: "club@example.com" },
      event: { id: paid, name: "Gala" },
      amountPaise: 200_00,
      details: "2 passes",
    });
  });

  it("writes a payment once when the same request comes again", async () => {
    const { code } = (await get(vendor, "/wallet/stall").expect(200)).body;
    await coupon();
    const payment = { code, amountPaise: 50_00, note: "Dosa", requestKey: key() };
    const first = await post(student, "/wallet/pay", payment);
    expect(first.status, JSON.stringify(first.body)).toBeLessThan(300);
    await post(student, "/wallet/pay", payment);
    expect(await actions("actions=wallet.pay")).toHaveLength(1);
  });

  it("writes a scan, and the second scan as refused with whose pass it was", async () => {
    const [hall] = await db.insert(venues).values({ name: "Hall", capacity: 10 }).returning();
    const inHours = (hours: number) => new Date(Date.now() + hours * 3_600_000);
    await db.insert(bookings).values({
      eventId: event, venueId: hall?.id ?? "", requestedBy: await idOf(club), purpose: "Star Night", headcount: 3, startsAt: inHours(1), endsAt: inHours(2),
      status: "approved", decidedBy: await idOf(vendor), decidedAt: new Date(),
    });
    await take().expect(200);
    const [pass] = await db.select().from(passes);
    await post(club, "/passes/check-in", { eventId: event, code: pass?.code }).expect(200);
    expect(await log("actions=passes.scan")).toMatchObject([{ outcome: "done", person: { name: "student@example.com" } }]);
    await post(club, "/passes/check-in", { eventId: event, code: pass?.code }).expect(409);
    await refused("actions=passes.scan").toMatchObject([{ person: { name: "student@example.com" }, event: { id: event } }]);
  });

  it("keeps the values before and after a change", async () => {
    const [venue] = await db.insert(venues).values({ name: "Hall", capacity: 10 }).returning();
    await patch(admin, `/venues/${venue?.id}`, { name: "Hall", capacity: 20 }).expect(200);
    await patch(admin, `/venues/${venue?.id}`, { name: "Hall", capacity: 20 }).expect(200); // nothing new
    const lines = await log("actions=venues.change");
    expect(lines.map(({ changes }) => changes)).toEqual([[{ what: "Capacity", before: "10", after: "20" }]]);
  });

  it("writes an attempt without permission", async () => {
    await post(student, "/roles", { name: "boss" }).expect(403);
    await refused().toMatchObject([{ action: "other.refused", actor: { name: "student@example.com" } }]);
  });

  it("does not write typing mistakes or looking around", async () => {
    await post(student, "/passes", {}).expect(400);
    await get(student, "/events").expect(200);
    expect(await log()).toEqual([]);
  });

  it("writes signing in and out", async () => {
    const cookie = await loginAs("student");
    await post(cookie, "/auth/logout");
    expect(await actions()).toEqual(["auth.sign-out", "auth.sign-in"]);
  });

  it("keeps the name of someone who was removed", async () => {
    const other = await loginAs("security", "leaving@example.com");
    await post(admin, "/members/remove", { userIds: [await idOf(other)] }).expect(200);
    const [line] = await log("actions=people.remove,people.role");
    expect(line?.person?.name ?? line?.details).toContain("leaving@example.com");
  });
});

describe("trust", () => {
  it("undoes the line together with the action", async () => {
    const id = await idOf(student);
    const failing = db.transaction(async (tx) => {
      await record(tx, { action: "wallet.coupon" }, { actorId: id });
      throw new Error("stop");
    });
    await expect(failing).rejects.toThrow("stop");
    expect(await log()).toEqual([]);
  });

  it("cannot be changed or deleted, even in the database", async () => {
    await coupon();
    await expect(db.delete(activity)).rejects.toThrow();
    await expect(db.update(activity).set({ details: "x" })).rejects.toThrow();
    expect(await log()).toHaveLength(1);
  });

  it("is only for people who manage users", async () => {
    for (const cookie of [student, club, vendor]) {
      await get(cookie, "/activity").expect(403);
      await get(cookie, "/activity/find/person?search=a").expect(403);
    }
    await request(app).get("/api/activity").expect(401);
  });

  it("knows who is asking even when many ask at once", async () => {
    const people = await Promise.all(Array.from({ length: 8 }, () => loginAs("student")));
    await Promise.all(people.map((cookie, i) => coupon(100 + i, cookie)));
    const lines = await log("actions=wallet.coupon");
    const ids = await Promise.all(people.map(idOf));
    expect(ids.map((id) => lines.find(({ actor }) => actor?.id === id)?.amountPaise)).toEqual(people.map((_, i) => (100 + i) * 100));
  });
});

describe("the demo admin", () => {
  it("sees no line with a real person in it, not even the club of the event", async () => {
    const demo = await loginAs("admin", "demo.admin@example.com");
    const realClub = await idOf(await loginAs("club", "drama@real.test"));
    const realEvent = await addEventFor(realClub, { name: "Real play" });
    await coupon();
    await take(realEvent).expect(200);
    const madeUp = await idOf(student);
    await new Promise<number[]>((done, fail) => during(madeUp, () => void record(db, { action: "gate.in", eventId: realEvent, details: "Guest: Real Person" }).then(done, fail)));
    const seen = await log("", demo);
    expect(seen.map(({ action }) => action)).toContain("wallet.coupon");
    expect(JSON.stringify(seen)).not.toMatch(/real/i);
    expect((await log()).length).toBeGreaterThan(seen.length);
    for (const [kind, search] of [["person", "real"], ["event", "Real"]]) {
      expect((await get(demo, `/activity/find/${kind}?search=${search}`).expect(200)).body).toEqual([]);
      expect((await get(admin, `/activity/find/${kind}?search=${search}`).expect(200)).body).not.toEqual([]);
    }
  });
});

describe("filters", () => {
  const at = (hour: number) => new Date(Date.UTC(2026, 11, 20, hour));
  let studentId: string;
  let clubId: string;
  let hall: string;

  beforeEach(async () => {
    studentId = await idOf(student);
    clubId = await idOf(club);
    const [venue] = await db.insert(venues).values({ name: "Hall", capacity: 10 }).returning();
    hall = venue?.id ?? "";
    const base = { madeUp: true, actorId: studentId, actorName: "Asha", actorRole: "student" };
    await db.insert(activity).values([
      { ...base, at: at(1), action: "wallet.coupon", amountPaise: 100_00 },
      { ...base, at: at(2), action: "passes.get", amountPaise: 300_00, personId: clubId, personName: "Drama Club", eventId: event, eventName: "Star Night" },
      { ...base, at: at(3), action: "passes.scan", refused: true, details: "100% used", eventId: event, eventName: "Star Night" },
      { ...base, at: at(4), action: "rooms.request", actorId: clubId, actorName: "Drama Club", actorRole: "club", venueId: hall, venueName: "Hall" },
    ]);
  });

  it.each<[string, () => string, string[]]>([
    ["nothing", () => "", ["rooms.request", "passes.scan", "passes.get", "wallet.coupon"]],
    ["oldest first", () => "order=oldest", ["wallet.coupon", "passes.get", "passes.scan", "rooms.request"]],
    ["several actions", () => "actions=wallet.coupon,passes.get,nonsense", ["passes.get", "wallet.coupon"]],
    ["refused", () => "outcome=refused", ["passes.scan"]],
    ["done", () => "outcome=done", ["rooms.request", "passes.get", "wallet.coupon"]],
    ["a person in any part", () => `person=${clubId}`, ["rooms.request", "passes.get"]],
    ["a person who did it", () => `person=${clubId}&part=actor`, ["rooms.request"]],
    ["a person it happened to", () => `person=${clubId}&part=person`, ["passes.get"]],
    ["a role", () => "role=club", ["rooms.request"]],
    ["an event", () => `event=${event}`, ["passes.scan", "passes.get"]],
    ["a venue", () => `venue=${hall}`, ["rooms.request"]],
    ["a time", () => `from=${at(2).toISOString()}&until=${at(4).toISOString()}`, ["passes.scan", "passes.get"]],
    ["an amount", () => "least=20000&most=30000", ["passes.get"]],
    ["the smallest amount", () => "least=30001", []],
    ["words, in any order", () => "search=night+drama", ["passes.get"]],
    ["the name of an action", () => "search=coupon", ["wallet.coupon"]],
    ["a sign that means anything in SQL", () => "search=100%25", ["passes.scan"]],
    ["all together", () => `person=${studentId}&event=${event}&outcome=done&least=1&search=star`, ["passes.get"]],
    ["odd values, which are left out", () => "person=me&from=today&least=lots&outcome=maybe&page=-4", ["rooms.request", "passes.scan", "passes.get", "wallet.coupon"]],
  ])("by %s", async (_name, query, expected) => {
    expect(await actions(query())).toEqual(expected);
  });

  it("comes in pages", async () => {
    await db.insert(activity).values(Array.from({ length: 120 }, () => ({ action: "auth.sign-in", madeUp: true, actorId: studentId, actorName: "Asha" })));
    const { body } = await get(admin, "/activity?actions=auth.sign-in&page=3").expect(200);
    expect(body).toMatchObject({ page: 3, pages: 3, total: 120 });
    expect(body.lines).toHaveLength(20);
  });
});

it("fills the log from what already happened, once", async () => {
  await coupon();
  await take().expect(200);
  await db.execute(sql`truncate activity`);
  expect(await fillActivity()).toBeGreaterThanOrEqual(3);
  expect(await actions()).toEqual(expect.arrayContaining(["wallet.coupon", "passes.get", "events.add"]));
  expect(await fillActivity()).toBe(0);
  expect(await db.$count(activity, and(eq(activity.madeUp, false)))).toBe(0);
});
