import type { VenueResult } from "@fest/shared";
import { eq, gt } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { readCsv } from "../src/csv";
import { db, pool } from "../src/db";
import { bookings, festSettings, flexibleChoices, flexibleRequests, passes, users, venues } from "../src/db/schema";
import { addEventFor, addExactRequest, clearEvents, idOf, loginAs } from "./helpers";

const call = (method: "get" | "post" | "patch", path: string, body: object = {}, cookie = admin) =>
  request(app)[method](`/api/venues${path}`).set("Cookie", cookie).send(body);
const upload = async (csv: string) =>
  (await call("post", "/import", { csv }).expect(200)).body.map(({ line, status }: VenueResult) => [line, status]);
const all = async () => Object.fromEntries((await db.select().from(venues)).map(({ name, capacity }) => [name, capacity]));
const inHours = (hours: number) => new Date(Date.now() + hours * 3_600_000);

let admin: string;
let hall: string;

beforeEach(async () => {
  await clearEvents();
  await db.delete(users);
  await db.delete(venues);
  hall = (await db.insert(venues).values({ name: "Hall", capacity: 100 }).returning())[0]?.id ?? "";
  admin = await loginAs("admin", "admin@example.com");
});
afterAll(async () => {
  await clearEvents();
  await pool.end();
});

async function bookHall(headcount: number, from: number) {
  const club = await loginAs("club");
  await loginAs("coordinator", `c${from}@example.com`);
  const decider = (await db.select().from(users)).find(({ email }) => email === `c${from}@example.com`);
  await addExactRequest(club, {
    venueId: hall, purpose: "Quiz", headcount, startsAt: inHours(from), endsAt: inHours(from + 1),
    status: "approved", decidedBy: decider?.id, decidedAt: new Date(),
  });
}

it("lets only admins change venues", async () => {
  await request(app).post("/api/venues").send({ name: "New", capacity: 5 }).expect(401);
  for (const role of ["club", "coordinator", "student"]) {
    const cookie = await loginAs(role);
    await call("post", "", { name: "New", capacity: 5 }, cookie).expect(403);
    await call("patch", `/${hall}`, { name: "New", capacity: 5 }, cookie).expect(403);
    await call("post", "/import", { csv: "New,5" }, cookie).expect(403);
    await call("post", `/${hall}/delete`, { cancelIds: [] }, cookie).expect(403);
    await call("get", "", {}, cookie).expect(role === "student" ? 403 : 200); // students see rooms only in the schedule
  }
  expect(await all()).toEqual({ Hall: 100 });
});

describe("one venue", () => {
  it("can be added and changed", async () => {
    await call("post", "", { name: " Studio ", capacity: 40 }).expect(201);
    expect((await call("patch", `/${hall}`, { name: "HALL", capacity: 120 }).expect(200)).body).toEqual({ bookingsTooLarge: 0 });
    expect(await all()).toEqual({ HALL: 120, Studio: 40 });
  });

  it("keeps names different, ignoring capitals", async () => {
    await call("post", "", { name: "hall", capacity: 5 }).expect(409);
    const { id } = (await call("post", "", { name: "Studio", capacity: 5 }).expect(201)).body;
    await call("patch", `/${id}`, { name: "hall", capacity: 5 }).expect(409);
  });

  it("refuses impossible values and unknown venues", async () => {
    for (const body of [{ name: " ", capacity: 5 }, { name: "A", capacity: 0 }, { name: "A", capacity: 1.5 }, { name: "A" }]) {
      await call("post", "", body).expect(400);
    }
    await call("patch", `/${crypto.randomUUID()}`, { name: "A", capacity: 5 }).expect(404);
    await call("patch", "/nonsense", { name: "A", capacity: 5 }).expect(404);
  });

  it("keeps bookings when the room gets smaller, and says how many no longer fit", async () => {
    await bookHall(80, 5);
    await bookHall(40, 10);
    await bookHall(90, -5); // over
    expect((await call("patch", `/${hall}`, { name: "Hall", capacity: 50 }).expect(200)).body).toEqual({ bookingsTooLarge: 1 });
    expect(await db.$count(bookings)).toBe(3);
  });
});

describe("deleting a room", () => {
  const remove = (cancelIds: string[] = [], id = hall) => call("post", `/${id}/delete`, { cancelIds });
  const uses = async () => (await call("get", `/${hall}/uses`).expect(200)).body;
  const listed = async () => (await call("get", "").expect(200)).body.map(({ name }: { name: string }) => name);
  const ask = async (details: object, cookie?: string) =>
    addExactRequest(cookie ?? (await loginAs("club")), { venueId: hall, purpose: "Play", headcount: 10, startsAt: inHours(20), endsAt: inHours(21), ...details });
  const saved = async (id: string) => (await db.select().from(bookings).where(eq(bookings.id, id)))[0];

  it("takes it off the list, and frees its name", async () => {
    expect((await remove().expect(200)).body).toEqual({ deleted: true });
    expect(await listed()).toEqual([]);
    await remove().expect(404);
    await call("patch", `/${hall}`, { name: "Hall", capacity: 5 }).expect(404);
    await call("post", "", { name: "hall", capacity: 5 }).expect(201);
    expect(await upload("Hall,6")).toEqual([[1, "changed"]]);
    expect(await listed()).toEqual(["hall"]);
  });

  it("changes nothing until every booking ahead was agreed to", async () => {
    await bookHall(80, 5);
    const waiting = await ask({});
    expect((await remove().expect(200)).body.deleted).toBe(false);
    expect((await uses()).inTheWay.map(({ purpose }: { purpose: string }) => purpose)).toEqual(["Quiz", "Play"]);
    expect((await remove([waiting]).expect(200)).body.deleted).toBe(false);
    expect(await listed()).toEqual(["Hall"]);
    expect((await saved(waiting))?.status).toBe("pending");
  });

  it("cancels bookings, rejects requests and leaves past ones alone", async () => {
    await bookHall(80, 5);
    await bookHall(80, -5);
    const waiting = await ask({});
    const own = await ask({}, admin);
    const { inTheWay } = await uses();
    expect((await remove(inTheWay.map(({ id }: { id: string }) => id)).expect(200)).body.deleted).toBe(true);
    expect(await saved(waiting)).toMatchObject({ status: "rejected", rejectionReason: "The room was deleted" });
    expect(await saved(own)).toMatchObject({ status: "cancelled", cancellationReason: "The room was deleted" });
    const quizzes = await db.select().from(bookings).where(eq(bookings.purpose, "Quiz")).orderBy(bookings.startsAt);
    expect(quizzes.map(({ status }) => status)).toEqual(["approved", "cancelled"]);
  });

  it("says first what would be lost", async () => {
    expect(await uses()).toEqual({ inTheWay: [], blocks: 0, flexible: 0, onlyHere: 0 });
    await bookHall(80, 5);
    await bookHall(80, -5); // over, so it is not lost
    const [quiz] = await db.select().from(bookings).where(gt(bookings.startsAt, new Date()));
    await db.insert(passes).values(["a", "b"].map((code) => ({ eventId: quiz?.eventId ?? "", userId: quiz?.requestedBy ?? "", code: `${code}`.repeat(8) })));
    await ask({});
    await db.insert(bookings).values({ venueId: hall, requestedBy: await idOf(admin), purpose: "Painting", headcount: 1, startsAt: inHours(30), endsAt: inHours(31), status: "blocked" });
    const [other] = await db.insert(venues).values({ name: "Other", capacity: 50 }).returning();
    for (const [anyRoom, rooms] of [[false, [hall]], [true, [hall]], [false, [hall, other?.id ?? ""]], [true, [other?.id ?? ""]]] as const) {
      const requestedBy = await idOf(await loginAs("club"));
      const eventId = await addEventFor(requestedBy);
      const [request] = await db
        .insert(flexibleRequests)
        .values({ requestedBy, eventId, purpose: "Star Night", headcount: 5, minMinutes: 60, maxMinutes: 60, earliestStart: inHours(5), latestEnd: inHours(9), anyRoom })
        .returning();
      await db.insert(flexibleChoices).values(rooms.map((venueId, rank) => ({ requestId: request?.id ?? "", rank, venueId })));
    }
    const lost = await uses();
    expect(lost).toMatchObject({ blocks: 1, flexible: 3, onlyHere: 1 });
    expect(lost.inTheWay).toMatchObject([{ purpose: "Quiz", waiting: false, passes: 2 }, { purpose: "Play", waiting: true, passes: 0 }]);
    await call("get", `/${hall}/uses`, {}, await loginAs("club")).expect(403);
  });

  it("takes no new requests, also when both happen at the same moment", async () => {
    const club = await loginAs("club");
    await db.update(festSettings).set({ flexibleBookings: false, bookingsOpenAt: inHours(-24), bookingsCloseAt: inHours(48) });
    const eventId = await addEventFor(await idOf(club));
    const request_ = () =>
      request(app).post("/api/bookings").set("Cookie", club).send({ eventId, venueId: hall, headcount: 5, requirements: "", startsAt: inHours(5), endsAt: inHours(6) });
    const [asked, deleted] = await Promise.all([request_(), remove()]);
    // Whoever came first wins: either the request is shown to the admin, or it is refused.
    expect([[201, false], [404, true]]).toContainEqual([asked.status, deleted.body.deleted]);
    if (!deleted.body.deleted) await remove((await uses()).inTheWay.map(({ id }: { id: string }) => id)).expect(200);
    await request_().expect(404);
  });
});

describe("a CSV of venues", () => {
  it("adds new ones and updates the size of known ones", async () => {
    expect(await upload('name,capacity\r\nStudio,40\r\nhall,150\r\n\r\n"Lab, Block A",30\r\n')).toEqual([[2, "added"], [3, "changed"], [5, "added"]]);
    expect(await all()).toEqual({ Hall: 150, Studio: 40, "Lab, Block A": 30 });
    expect(await upload("Hall,150")).toEqual([[1, "unchanged"]]);
  });

  it("saves the good lines and explains the bad ones", async () => {
    expect(await upload("Good,5\nNo size\nMany,ten\nZero,0\nTwice,5\ntwice,6\nExtra,5,6\nMinus,-4")).toEqual([
      [1, "added"], [2, "failed"], [3, "failed"], [4, "failed"], [5, "failed"], [6, "failed"], [7, "failed"], [8, "failed"],
    ]);
    expect(await all()).toEqual({ Hall: 100, Good: 5 });
  });

  it("does not quietly make a room too small for a booking", async () => {
    await bookHall(80, 5);
    expect(await upload("Hall,79")).toEqual([[1, "failed"]]);
    expect(await upload("Hall,80")).toEqual([[1, "changed"]]);
  });

  it("refuses empty and endless files", async () => {
    await call("post", "/import", { csv: "name,capacity\n" }).expect(400);
    await call("post", "/import", { csv: Array.from({ length: 501 }, (_, i) => `R${i},5`).join("\n") }).expect(400);
    expect((await upload(Array.from({ length: 500 }, (_, i) => `R${i},5`).join("\n"))).length).toBe(500);
  });

  it("reads quotes the way spreadsheets write them", () => {
    expect(readCsv('\uFEFF"The ""Big"" Hall", 20\n , \nA"B,3')).toEqual([
      { line: 1, cells: ['The "Big" Hall', "20"] },
      { line: 3, cells: ['A"B', "3"] },
    ]);
  });
});
