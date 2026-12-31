import { eq } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { db, pool } from "../src/db";
import { bookings, festSettings, flexibleRequests, users, venues } from "../src/db/schema";
import { addEventFor, clearEvents, idOf, loginAs } from "./helpers";

const day = new Date(Date.now() + 2 * 86_400_000 + 5.5 * 3_600_000).toISOString().slice(0, 10);
const at = (time: string) => `${day}T${time}:00+05:30`;
const call = (method: "get" | "post" | "patch", cookie: string, path: string, body: object = {}) =>
  request(app)[method](`/api${path}`).set("Cookie", cookie).send(body);
const change = (settings: object, cookie = admin) => call("patch", cookie, "/bookings/settings", settings);
const about = { headcount: 5, requirements: "" };
// Each request is for a new event of the club, unless the test names one.
const event = async () => addEventFor(await idOf(club), { name: "Quiz" });
const normal = async (extra: object = {}, cookie = club) =>
  call("post", cookie, "/bookings", { ...about, eventId: await event(), venueId: hall, startsAt: at("10:15"), endsAt: at("12:00"), ...extra });
const flexible = async (extra: object = {}) =>
  call("post", club, "/allotment/requests", { ...about, eventId: await event(), minMinutes: 60, maxMinutes: 60, earliestStart: at("10:00"), latestEnd: at("14:00"), choices: [], anyRoom: true, ...extra });
function check(reply: request.Response, status: number) {
  expect(reply.body.error ?? "", `expected ${status}`).toEqual(status < 400 ? "" : expect.any(String));
  expect(reply.status).toBe(status);
  return reply;
}
const rules = async () => (await call("get", club, "/bookings/window").expect(200)).body;

let admin: string;
let club: string;
let coordinator: string;
let hall: string;

const empty = async () => {
  await clearEvents();
};
const reset = { bookingsOpenAt: new Date(at("00:00")), bookingsCloseAt: new Date(at("23:30")), flexibleBookings: true, acceptingRequests: true };
beforeEach(async () => {
  await empty();
  await db.delete(users);
  await db.delete(venues);
  await db.update(festSettings).set(reset);
  hall = (await db.insert(venues).values({ name: "Hall", capacity: 100 }).returning())[0]?.id ?? "";
  admin = await loginAs("admin", "admin@example.com");
  club = await loginAs("club", "club@example.com");
  coordinator = await loginAs("coordinator", "coordinator@example.com");
});
afterAll(async () => {
  await empty();
  await db.update(festSettings).set(reset); // other test files expect the usual settings
  await pool.end();
});

describe("booking settings", () => {
  it("are for admins only, but everyone can see what applies", async () => {
    await request(app).patch("/api/bookings/settings").send({ accepting: false }).expect(401);
    for (const cookie of [club, coordinator]) {
      await change({ accepting: false }, cookie).expect(403);
      await call("get", cookie, "/bookings/settings").expect(403);
    }
    expect(await rules()).toMatchObject({ flexible: true, accepting: true });
    await change({ flexible: "yes" }).expect(400);
  });

  it("show only the dates before signing in", async () => {
    const dates = await request(app).get("/api/fest-dates").expect(200);
    expect(dates.body).toEqual({ opensAt: reset.bookingsOpenAt.toISOString(), closesAt: reset.bookingsCloseAt.toISOString() });
  });

  it("take one kind of request at a time", async () => {
    check(await normal(), 409);
    await change({ flexible: false }).expect(200);
    expect(await rules()).toMatchObject({ flexible: false, accepting: true });
    check(await flexible(), 409);
    check(await normal(), 201);
  });

  it("cannot be switched until every waiting request is decided", async () => {
    const { id } = (check(await flexible(), 201)).body;
    const refused = await change({ flexible: false, accepting: false }).expect(409);
    expect(refused.body.error).toContain("1 request is still waiting");
    expect(await rules()).toMatchObject({ flexible: true, accepting: true }); // nothing was half saved
    expect((await call("get", admin, "/bookings/settings").expect(200)).body).toEqual({ flexible: true, accepting: true, waiting: 1 });
    await call("post", coordinator, `/allotment/requests/${id}/reject`, { reason: "No rooms left" }).expect(200);
    await change({ flexible: false }).expect(200);

    const booking = (check(await normal(), 201)).body.id;
    await change({ flexible: true }).expect(409);
    await call("post", coordinator, `/bookings/${booking}/approve`).expect(200);
    await change({ flexible: true }).expect(200);
  });

  it("do not count requests whose time has passed, because nobody can decide them", async () => {
    check(await flexible(), 201);
    const past = (hours: number) => new Date(Date.now() - hours * 3_600_000);
    await db.update(flexibleRequests).set({ earliestStart: past(5), latestEnd: past(1) });
    await change({ flexible: false }).expect(200);
  });

  it("stop and start new requests, while waiting ones can still be decided", async () => {
    const { id } = (check(await flexible(), 201)).body;
    await change({ accepting: false }).expect(200);
    expect((check(await flexible(), 409)).body.error).toBe("Room requests are stopped right now");
    await call("post", coordinator, `/allotment/requests/${id}/reject`, { reason: "No rooms left" }).expect(200);
    await change({ flexible: false }).expect(200);
    check(await normal(), 409);
    await change({ accepting: true }).expect(200);
    check(await normal(), 201);
  });

  it("never leave a request of the old kind behind when both happen at once", async () => {
    for (let round = 0; round < 8; round++) {
      await empty();
      await db.update(festSettings).set(reset);
      const [asked, switched] = await Promise.all([flexible(), change({ flexible: false })]);
      expect([asked.status, switched.status].sort()).toEqual(asked.status === 201 ? [201, 409] : [200, 409]);
      expect(await db.$count(flexibleRequests)).toBe(asked.status === 201 ? 1 : 0);
    }
  });
});

describe("a normal request", () => {
  beforeEach(() => db.update(festSettings).set({ flexibleBookings: false }));

  it("waits for approval, and belongs to the club that sent it", async () => {
    check(await normal({ status: "approved", requestedBy: hall }), 201);
    const [mine] = (await call("get", club, "/bookings/mine").expect(200)).body;
    expect(mine).toMatchObject({ purpose: "Quiz", status: "pending", requirements: null, venue: { name: "Hall" } });
    expect((await call("get", coordinator, "/bookings/waiting").expect(200)).body).toHaveLength(1);
  });

  it("needs a login and the permission", async () => {
    await request(app).post("/api/bookings").expect(401);
    check(await normal({}, await loginAs("student")), 403);
  });

  it("is only for your own event, one room at a time", async () => {
    const theirs = await addEventFor(await idOf(await loginAs("club")));
    check(await normal({ eventId: theirs }), 404);
    check(await normal({ eventId: await addEventFor(await idOf(club), { cancelledAt: new Date() }) }), 409);
    const eventId = await event();
    const replies = await Promise.all([1, 2, 3].map(() => normal({ eventId })));
    expect(replies.map(({ status }) => status).sort()).toEqual([201, 409, 409]);
    const { id } = replies.find(({ status }) => status === 201)?.body;
    await call("post", coordinator, `/bookings/${id}/reject`, { reason: "Being painted" }).expect(200);
    check(await normal({ eventId }), 201); // after a rejection they can ask again
    await db.update(festSettings).set({ flexibleBookings: true });
    check(await flexible({ eventId }), 409); // still waiting for the normal one
  });

  it("does not wait for ever when nobody decided in time", async () => {
    const eventId = await event();
    check(await normal({ eventId }), 201);
    await db.update(bookings).set({ startsAt: new Date(Date.now() - 7_200_000), endsAt: new Date(Date.now() - 3_600_000) });
    const [mine] = (await call("get", club, "/events/mine").expect(200)).body.filter((one: { id: string }) => one.id === eventId);
    expect(mine.room.state).toBe("late");
    check(await normal({ eventId }), 201);
  });

  it("refuses what can never work", async () => {
    check(await normal({ headcount: 101 }), 400);
    check(await normal({ endsAt: at("10:15") }), 400);
    check(await normal({ endsAt: at("23:45") }), 400); // the fest is over by then
    check(await normal({ venueId: crypto.randomUUID() }), 404);
    await db.update(festSettings).set({ bookingsOpenAt: new Date(Date.now() - 86_400_000) });
    const soon = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();
    check(await normal({ startsAt: soon(-5), endsAt: soon(60) }), 400);
    expect(await db.$count(bookings)).toBe(0);
  });

  it("refuses a room that is taken, but not one that was only asked for", async () => {
    const first = (check(await normal(), 201)).body.id;
    check(await normal(), 201);
    await call("post", coordinator, `/bookings/${first}/approve`).expect(200);
    check(await normal({ startsAt: at("11:00"), endsAt: at("13:00") }), 409);
    check(await normal({ startsAt: at("12:00"), endsAt: at("13:00") }), 201); // they only touch
    await db.update(bookings).set({ status: "blocked", eventId: null }).where(eq(bookings.id, first));
    check(await normal(), 409);
  });
});
