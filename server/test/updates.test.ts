import type { Update } from "@fest/shared";
import { sql } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { db, pool } from "../src/db";
import { bookings, festSettings, flexibleRequests, passes, users, venues, wallets } from "../src/db/schema";
import { addEventFor, addExactRequest, clearEvents, idOf, loginAs } from "./helpers";

const get = (cookie: string, path: string) => request(app).get(`/api${path}`).set("Cookie", cookie);
const post = (cookie: string, path: string, body: object = {}) => request(app).post(`/api${path}`).set("Cookie", cookie).send(body);
const patch = (cookie: string, path: string, body: object) => request(app).patch(`/api${path}`).set("Cookie", cookie).send(body);
const inHours = (hours: number) => new Date(Date.now() + hours * 3_600_000);
const load = async (cookie: string): Promise<{ seen: number; updates: Update[] }> => (await get(cookie, "/updates").expect(200)).body;
const titles = async (cookie: string) => (await load(cookie)).updates.map(({ title }) => title);
const take = (cookie: string, eventId: string, pricePaise = 0) =>
  post(cookie, "/passes", { eventId, count: 1, pricePaise, people: 1, requestKey: crypto.randomUUID() }).expect(200);

let club: string;
let student: string;
let other: string;
let coordinator: string;
let hall: string;

beforeEach(async () => {
  await clearEvents();
  await db.delete(wallets);
  await db.delete(users);
  await db.delete(venues);
  await db.execute(sql`truncate activity`);
  const [venue] = await db.insert(venues).values({ name: "Main Hall", capacity: 100 }).returning();
  hall = venue?.id ?? "";
  club = await loginAs("club", "club@example.com");
  student = await loginAs("student", "student@example.com");
  other = await loginAs("student", "other@example.com");
  coordinator = await loginAs("coordinator", "coordinator@example.com");
});
afterAll(async () => {
  await clearEvents();
  await db.delete(wallets);
  await pool.end();
});

const requestRoom = (purpose = "Star Night") =>
  addExactRequest(club, { venueId: hall, purpose, headcount: 5, startsAt: inHours(5), endsAt: inHours(6) });
const eventOf = async (bookingId: string) => (await db.select().from(bookings)).find(({ id }) => id === bookingId)?.eventId ?? "";

describe("a room", () => {
  it("tells the club about an approval, and people with a pass where it is", async () => {
    const booking = await requestRoom();
    await take(student, await eventOf(booking));
    await post(coordinator, `/bookings/${booking}/approve`).expect(200);
    expect((await load(club)).updates[0]).toMatchObject({ title: "Room approved for Star Night", to: `/event/${await eventOf(booking)}` });
    const [update] = (await load(student)).updates;
    expect(update).toMatchObject({ title: "Star Night has a room", to: "/events/passes" });
    expect(update?.text).toContain("Main Hall");
    expect(await titles(other)).toEqual([]);
    expect(await titles(coordinator)).toEqual([]); // they did it themselves
  });

  it("gives the reason of a rejection to the club only", async () => {
    const booking = await requestRoom();
    await take(student, await eventOf(booking));
    await post(coordinator, `/bookings/${booking}/reject`, { reason: "Exam that day" }).expect(200);
    expect((await load(club)).updates[0]?.text).toContain("Exam that day");
    expect(await titles(student)).toEqual([]);
  });

  it("says when an approved one is gone, but not when a waiting request is", async () => {
    const waiting = await requestRoom("Quiz");
    await take(student, await eventOf(waiting));
    await post(club, `/bookings/${waiting}/cancel`).expect(200);
    expect(await titles(student)).toEqual([]);

    const approved = await requestRoom();
    await take(student, await eventOf(approved));
    await post(coordinator, `/bookings/${approved}/approve`).expect(200);
    await post(club, `/bookings/${approved}/cancel`).expect(200);
    expect(await titles(student)).toEqual(["Star Night lost its room", "Star Night has a room"]);
  });
});

describe("an event", () => {
  it("tells everyone with a pass that it was cancelled, free or paid", async () => {
    const free = await addEventFor(await idOf(club), { name: "Free show" });
    const paid = await addEventFor(await idOf(club), { name: "Gala", pricePaise: 100_00 });
    await post(student, "/wallet/coupons", { amountPaise: 500_00, requestKey: crypto.randomUUID() }).expect(200);
    await take(student, free);
    await take(student, paid, 100_00);
    await post(club, `/events/${free}/cancel`).expect(200);
    await post(club, `/events/${paid}/cancel`).expect(200);
    expect(await titles(student)).toEqual(["₹100 was refunded", "Gala was cancelled", "Free show was cancelled"]);
    expect(await titles(club)).toEqual([]);
  });

  it("says nothing about what happened before they had a pass", async () => {
    const event = await addEventFor(await idOf(club));
    const change = (name: string) =>
      patch(club, `/events/${event}`, { name, description: "", visibility: "public", pricePaise: 0, peoplePerPass: 1, passLimit: null, passesPerPerson: null, extraPhones: ["9876543210"] });
    const first = await change("Moon Night");
    expect(first.status, JSON.stringify(first.body)).toBe(200);
    await take(student, event);
    await change("Sun Night").expect(200);
    expect((await load(student)).updates).toMatchObject([{ title: "Moon Night has a new name", text: "It is now called Sun Night." }]);
  });

  it("tells one person about their own pass only", async () => {
    const event = await addEventFor(await idOf(club), { visibility: "private" });
    await post(club, `/events/${event}/people`, { emails: ["student@example.com", "other@example.com"] }).expect(200);
    const mine = (await db.select().from(passes)).find(({ userId }) => userId);
    const holder = mine?.userId === (await idOf(student)) ? student : other;
    await request(app).delete(`/api/events/${event}/people/${mine?.id}`).set("Cookie", club).expect(200);
    expect(await titles(holder)).toEqual(["Your pass for Star Night was taken back", "You got a pass for Star Night"]);
    expect(await titles(holder === student ? other : student)).toEqual(["You got a pass for Star Night"]);
  });
});

describe("the number on the bell", () => {
  it("counts from what was seen, and never goes back", async () => {
    const event = await addEventFor(await idOf(club), { visibility: "private" });
    await post(club, `/events/${event}/people`, { emails: ["student@example.com"] }).expect(200);
    const { seen, updates } = await load(student);
    const newest = updates[0]?.id ?? 0;
    expect(newest).toBeGreaterThan(seen);
    await post(student, "/updates/seen", { upTo: newest }).expect(200);
    await post(student, "/updates/seen", { upTo: 0 }).expect(200);
    expect((await load(student)).seen).toBe(newest);
    expect((await load(other)).seen).toBe(0);
  });

  it("cannot be set past what exists", async () => {
    await post(student, "/updates/seen", { upTo: 999_999_999 }).expect(200);
    await post(student, "/updates/seen", { upTo: "all" }).expect(400);
    const event = await addEventFor(await idOf(club), { visibility: "private" });
    await post(club, `/events/${event}/people`, { emails: ["student@example.com"] }).expect(200);
    const { seen, updates } = await load(student);
    expect(updates[0]?.id).toBeGreaterThan(seen);
  });

  it("needs a login", async () => {
    await request(app).get("/api/updates").expect(401);
    await request(app).post("/api/updates/seen").send({ upTo: 1 }).expect(401);
  });
});

describe("a booking changed by a coordinator", () => {
  it("tells people with a pass about a move and about losing the room", async () => {
    const booking = await requestRoom();
    const event = await eventOf(booking);
    await post(coordinator, `/bookings/${booking}/approve`).expect(200);
    await take(student, event);
    const [small] = await db.insert(venues).values({ name: "Small Hall", capacity: 20 }).returning();
    await db.insert(flexibleRequests).values({
      requestedBy: await idOf(club), eventId: event, purpose: "Star Night", headcount: 5, minMinutes: 60, maxMinutes: 60,
      earliestStart: inHours(1), latestEnd: inHours(12), anyRoom: true, status: "placed", bookingId: booking,
    });
    const start = Math.ceil(inHours(7).getTime() / 1_800_000) * 1_800_000;
    const place = { venueId: small?.id, startsAt: new Date(start).toISOString(), endsAt: new Date(start + 3_600_000).toISOString() };
    await db.update(festSettings).set({ bookingsOpenAt: inHours(-24), bookingsCloseAt: inHours(48) });
    await post(coordinator, `/allotment/bookings/${booking}/move`, place).expect(200);
    const [moved] = (await load(student)).updates;
    expect(moved).toMatchObject({ title: "Star Night was moved", to: "/events/passes" });
    expect(moved?.text).toContain("New room: Small Hall");
    await post(coordinator, `/bookings/${booking}/delete`, { reason: "Water leak" }).expect(200);
    const [lost] = (await load(student)).updates;
    expect(lost?.title).toBe("Star Night lost its room");
    expect(lost?.text).not.toContain("Water leak"); // written for the club
    expect(await titles(other)).toEqual([]);
  });
});

describe("a note with an approval", () => {
  it("reaches the club in the bell, its requests and its event page, but not people with a pass", async () => {
    const booking = await requestRoom();
    const event = await eventOf(booking);
    await take(student, event);
    await post(coordinator, `/bookings/${booking}/approve`, { note: "x".repeat(201) }).expect(400);
    await post(coordinator, `/bookings/${booking}/approve`, { note: " Collect the key at 9 " }).expect(200);
    expect((await load(club)).updates[0]?.text).toContain("Note: Collect the key at 9");
    expect((await get(club, "/bookings/mine").expect(200)).body[0].approvalNote).toBe("Collect the key at 9");
    expect((await get(club, `/events/${event}`).expect(200)).body.room).toEqual({ state: "booked", reason: "Collect the key at 9" });
    expect((await load(student)).updates[0]?.title).toBe("Star Night has a room");
    expect(JSON.stringify(await load(student))).not.toContain("Collect the key");
    expect(JSON.stringify((await get(student, "/events").expect(200)).body)).not.toContain("Collect the key");
    // It stays harmless when the booking is cancelled later.
    await post(coordinator, `/bookings/${booking}/delete`, { reason: "Water leak" }).expect(200);
    expect((await get(club, `/events/${event}`).expect(200)).body.room).toEqual({ state: "cancelled", reason: "Water leak" });
  });

  it("is optional", async () => {
    for (const body of [{}, { note: "  " }]) {
      const booking = await addExactRequest(club, { venueId: hall, purpose: crypto.randomUUID().slice(0, 8), headcount: 5, startsAt: inHours(5), endsAt: inHours(6) });
      await post(coordinator, `/bookings/${booking}/approve`, body).expect(200);
      expect((await get(club, "/bookings/mine").expect(200)).body.find(({ id }: { id: string }) => id === booking).approvalNote).toBeNull();
      await db.delete(bookings);
    }
  });
});
