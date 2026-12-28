import { eq } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { db, pool } from "../src/db";
import { bookings, events, flexibleRequests, guests, users, venues } from "../src/db/schema";
import { removePeople } from "../src/modules/roles/members";
import { clearEvents, idOf, loginAs } from "./helpers";

const HOUR = 3_600_000;
const inHours = (hours: number) => new Date(Date.now() + hours * HOUR);
const call = (method: "get" | "post" | "patch" | "delete", cookie: string, path = "", body?: object) =>
  request(app)[method](`/api/events${path}`).set("Cookie", cookie).send(body);
const open = (code: string) => request(app).post("/api/invitations/open").send({ code });
const answer = (code: string, reply: string, message = "") =>
  request(app).post("/api/invitations/answer").send({ code, answer: reply, message });
const cancelBooking = (id: string) => request(app).post(`/api/bookings/${id}/cancel`).set("Cookie", club).expect(200);

let club: string;
let otherClub: string;
let coordinator: string;
let student: string;
let hall: string;

// An approved room for an event.
async function book(cookie: string, eventId: string, details: Partial<typeof bookings.$inferInsert> = {}) {
  const [row] = await db
    .insert(bookings)
    .values({
      eventId, venueId: hall, requestedBy: await idOf(cookie), purpose: "Star Night", headcount: 50, startsAt: inHours(24), endsAt: inHours(26),
      status: "approved", decidedBy: await idOf(coordinator), decidedAt: new Date(), ...details,
    })
    .returning({ id: bookings.id });
  return row?.id ?? "";
}
const about = { name: "Star Night", description: "", visibility: "public", pricePaise: 0, peoplePerPass: 1, passLimit: null, extraPhones: [] };
const makeEvent = async (cookie: string, details: object = {}): Promise<string> =>
  (await call("post", cookie, "", { ...about, ...details }).expect(201)).body.id;
const page = async (eventId: string) => (await call("get", club, `/${eventId}`).expect(200)).body;
const schedule = async (cookie: string) => (await call("get", cookie).expect(200)).body;
const ravi = { kind: "performer", name: "Ravi Star", email: "ravi@example.com", arrivesAt: null, logistics: "Two microphones" };
const invite = async (eventId: string, details: object = {}): Promise<string> =>
  (await call("post", club, `/${eventId}/guests`, { ...ravi, ...details }).expect(201)).body.code;
const setPhones = (cookie: string, phones: string[]) => request(app).patch("/api/auth/me").set("Cookie", cookie).send({ phones });

beforeEach(async () => {
  await clearEvents();
  await db.delete(users);
  await db.delete(venues);
  hall = (await db.insert(venues).values({ name: "Hall", capacity: 100 }).returning())[0]?.id ?? "";
  club = await loginAs("club", "club@example.com");
  otherClub = await loginAs("club", "other@example.com");
  coordinator = await loginAs("coordinator", "coordinator@example.com");
  student = await loginAs("student", "student@example.com");
  await db.update(users).set({ phones: ["+91 00000 11111"] });
});
afterAll(async () => {
  await clearEvents(); // other test files delete bookings and people
  await pool.end();
});

describe("events", () => {
  it("need a login, and the permission to manage", async () => {
    await request(app).get("/api/events").expect(401);
    await call("get", student).expect(200);
    await call("get", student, "/mine").expect(403);
    await call("post", student, "", about).expect(403);
    await call("get", student, `/${crypto.randomUUID()}`).expect(403);
    await call("get", student, "/without-room").expect(403);
    await call("get", club, "/without-room").expect(403);
  });

  it("come before their room, which is to be announced until a booking is approved", async () => {
    const eventId = await makeEvent(club);
    expect(await schedule(student)).toMatchObject([{ name: "Star Night", organiser: "club@example.com", venue: null, startsAt: null, endsAt: null }]);
    expect((await page(eventId)).room).toEqual({ state: "none", reason: null });
    const id = await book(club, eventId, { status: "pending", decidedBy: null, decidedAt: null });
    expect((await schedule(student))[0].venue).toBeNull(); // asking is not having
    expect((await page(eventId)).room.state).toBe("waiting");
    await request(app).post(`/api/bookings/${id}/approve`).set("Cookie", coordinator).expect(200);
    expect((await schedule(student))[0]).toMatchObject({ venue: "Hall", startsAt: expect.any(String) });
    expect((await page(eventId)).room.state).toBe("booked");
  });

  it("go back to being announced when the room is given up, and say why a request was refused", async () => {
    const eventId = await makeEvent(club);
    await cancelBooking(await book(club, eventId));
    expect(await schedule(student)).toMatchObject([{ venue: null }]);
    await book(club, eventId, { status: "rejected", rejectionReason: "Being painted" });
    expect((await page(eventId)).room).toEqual({ state: "rejected", reason: "Being painted" });
  });

  it("are left out of the schedule when private, over or cancelled", async () => {
    await makeEvent(club, { visibility: "private" });
    await book(club, await makeEvent(club), { startsAt: inHours(-3), endsAt: inHours(-1) });
    await call("post", club, `/${await makeEvent(club)}/cancel`).expect(200);
    for (const cookie of [student, otherClub, coordinator, club]) expect(await schedule(cookie)).toEqual([]);
    expect((await call("get", club, "/mine")).body).toHaveLength(3);
    expect((await call("get", otherClub, "/mine")).body).toEqual([]);
  });

  it("refuse wrong details", async () => {
    for (const wrong of [{ name: "A" }, { pricePaise: -100 }, { pricePaise: 50 }, { pricePaise: 10.5 }, { pricePaise: 9_999_99 }, { visibility: "secret" }, { peoplePerPass: 0 }, { peoplePerPass: 7 }, { peoplePerPass: 1.5 }, { passLimit: 0 }, { passLimit: 2.5 }, { passLimit: undefined }, { visibility: "private", pricePaise: 500 }, { extraPhones: ["call me"] }, { extraPhones: ["1", "2"] }]) {
      await call("post", club, "", { ...about, ...wrong }).expect(400);
    }
    expect(await db.$count(events)).toBe(0);
  });

  it("rename their booking and waiting request too", async () => {
    const eventId = await makeEvent(club);
    const bookingId = await book(club, eventId);
    await call("patch", club, `/${eventId}`, { ...about, name: "Moon Night" }).expect(200);
    expect((await db.select().from(bookings).where(eq(bookings.id, bookingId)))[0]?.purpose).toBe("Moon Night");
  });

  it("free their room and take back their request when cancelled, but not once they have started", async () => {
    const booked = await makeEvent(club);
    await book(club, booked);
    const asking = await makeEvent(club);
    await db.insert(flexibleRequests).values({
      eventId: asking, requestedBy: await idOf(club), purpose: "Star Night", headcount: 5, minMinutes: 60, maxMinutes: 60,
      earliestStart: inHours(5), latestEnd: inHours(9), anyRoom: true,
    });
    await call("post", otherClub, `/${booked}/cancel`).expect(404);
    for (const id of [booked, asking]) await call("post", club, `/${id}/cancel`).expect(200);
    expect((await db.select().from(bookings))[0]?.status).toBe("cancelled");
    expect((await db.select().from(flexibleRequests))[0]?.status).toBe("withdrawn");
    await call("post", club, `/${booked}/cancel`).expect(409);
    const started = await makeEvent(club);
    await book(club, started, { startsAt: inHours(-1), endsAt: inHours(1) });
    await call("post", club, `/${started}/cancel`).expect(409);
  });

  it("keep the name of whoever made them", async () => {
    await makeEvent(club);
    expect((await removePeople([await idOf(club)], false))[0]).toMatchObject({ status: "failed" });
  });
});

describe("contact numbers", () => {
  it("are those of the club, then the extra ones of the event", async () => {
    await setPhones(club, ["+91 00000 22222", "", "+91 00000 33333"]).expect(200);
    await makeEvent(club, { extraPhones: ["+91 00000 44444"] });
    expect((await schedule(student))[0].phones).toEqual(["+91 00000 22222", "+91 00000 33333", "+91 00000 44444"]);
  });

  it("are at most two per club, and only for people who organise events", async () => {
    await setPhones(club, ["+91 00000 1", "abc"]).expect(400);
    await setPhones(club, ["00000 11111", "00000 22222", "00000 33333"]).expect(400);
    await setPhones(student, ["00000 11111"]).expect(403);
    await setPhones(student, []).expect(200);
  });

  it("are needed for a public event", async () => {
    await setPhones(club, []).expect(200);
    await call("post", club, "", about).expect(400);
    await makeEvent(club, { visibility: "private" });
    await makeEvent(club, { extraPhones: ["00000 44444"] });
  });
});

describe("the guest list", () => {
  let eventId: string;
  beforeEach(async () => {
    eventId = await makeEvent(club);
    await book(club, eventId);
  });

  it("is closed to other clubs, in every way", async () => {
    await invite(eventId);
    const guestId = (await call("get", club, `/${eventId}`)).body.guests[0].id;
    await call("get", otherClub, `/${eventId}`).expect(404);
    await call("patch", otherClub, `/${eventId}`, { ...about, name: "Taken over" }).expect(404);
    await call("post", otherClub, `/${eventId}/guests`, ravi).expect(404);
    await call("patch", otherClub, `/${eventId}/guests/${guestId}`, ravi).expect(404);
    await call("post", otherClub, `/${eventId}/guests/${guestId}/link`).expect(404);
    await call("delete", otherClub, `/${eventId}/guests/${guestId}`).expect(404);
    // Naming your own event does not reach a guest of someone else's.
    const theirs = await makeEvent(otherClub);
    await call("delete", otherClub, `/${theirs}/guests/${guestId}`).expect(404);
    await call("post", otherClub, `/${theirs}/guests/${guestId}/link`).expect(404);
    expect((await call("get", club, `/${eventId}`)).body.guests).toHaveLength(1);
  });

  it("has each email once, whatever its capitals", async () => {
    await invite(eventId);
    await call("post", club, `/${eventId}/guests`, { ...ravi, email: "RAVI@Example.com" }).expect(409);
    await invite(eventId, { email: "meera@example.com" });
    const list = (await call("get", club, `/${eventId}`)).body.guests;
    await call("patch", club, `/${eventId}/guests/${list[0].id}`, { ...ravi, email: list[1].email }).expect(409);
  });

  it("refuses wrong details", async () => {
    for (const wrong of [{ email: "ravi" }, { name: " " }, { kind: "boss" }, { arrivesAt: "tomorrow" }, { arrivesAt: inHours(27).toISOString() }]) {
      await call("post", club, `/${eventId}/guests`, { ...ravi, ...wrong }).expect(400);
    }
  });

  it("stores no working link", async () => {
    const code = await invite(eventId);
    expect(JSON.stringify(await db.select().from(guests))).not.toContain(code);
    expect(JSON.stringify((await call("get", club, `/${eventId}`)).body)).not.toContain("linkHash");
  });
});

describe("invitations", () => {
  let eventId: string;
  let bookingId: string;
  let code: string;
  beforeEach(async () => {
    eventId = await makeEvent(club);
    bookingId = await book(club, eventId);
    code = await invite(eventId);
  });

  it("shows the guest their own invitation without a login, and nothing else", async () => {
    await invite(eventId, { name: "Meera Other", email: "meera@example.com" });
    const { body } = await open(code).expect(200);
    expect(body).toMatchObject({ state: "open", event: { name: "Star Night", venue: "Hall" }, guest: { name: "Ravi Star", status: "invited", logistics: "Two microphones" } });
    expect(JSON.stringify(body)).not.toMatch(/Meera|@example\.com.*ravi/);
    await open("wrong").expect(404);
    await request(app).post("/api/invitations/open").send({}).expect(404);
  });

  it("saves the answer, which can change until the start", async () => {
    await answer(code, "accepted", "Coming by train").expect(200);
    const page = (await call("get", club, `/${eventId}`)).body;
    expect(page).toMatchObject({ invited: 1, accepted: 1, guests: [{ status: "accepted", message: "Coming by train" }] });
    await answer(code, "declined").expect(200);
    expect((await open(code)).body.guest).toMatchObject({ status: "declined", message: null });
    await answer(code, "maybe").expect(400);
    await answer("wrong", "accepted").expect(404);
    await db.update(bookings).set({ startsAt: inHours(-1) });
    await answer(code, "accepted").expect(409);
    expect((await open(code)).body.state).toBe("started");
  });

  it("stops an old link when there is a new one, and keeps the answer", async () => {
    await answer(code, "accepted").expect(200);
    const guestId = (await call("get", club, `/${eventId}`)).body.guests[0].id;
    const next = (await call("post", club, `/${eventId}/guests/${guestId}/link`).expect(200)).body.code;
    await open(code).expect(404);
    await answer(code, "declined").expect(404);
    expect((await open(next).expect(200)).body.guest.status).toBe("accepted");
  });

  it("can be answered while the room is still to be announced", async () => {
    await cancelBooking(bookingId);
    expect((await open(code)).body).toMatchObject({ state: "open", event: { venue: null, startsAt: null } });
    await answer(code, "accepted").expect(200);
  });

  it("stops working when the guest is removed, and says so when the event is cancelled", async () => {
    await db.update(events).set({ cancelledAt: new Date() });
    expect((await open(code)).body.state).toBe("cancelled");
    await answer(code, "accepted").expect(409);
    await db.update(events).set({ cancelledAt: null });
    const guestId = (await call("get", club, `/${eventId}`)).body.guests[0].id;
    await call("delete", club, `/${eventId}/guests/${guestId}`).expect(200);
    await open(code).expect(404);
  });
});
