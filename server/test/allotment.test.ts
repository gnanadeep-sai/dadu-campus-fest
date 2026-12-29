import { type Draft, LIMITS, type SearchLine } from "@fest/shared";
import { eq } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { db, pool } from "../src/db";
import { bookings, festSettings, flexibleRequests, users, venues } from "../src/db/schema";
import { makeDraft } from "../src/modules/allotment/plan";
import { addEventFor, addExactRequest, clearEvents, idOf, loginAs } from "./helpers";

// A fixed hour the day after tomorrow, in Indian time.
const day = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000 + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
const at = (time: string) => new Date(`${day}T${time}:00+05:30`).toISOString();

let hall: string;
let studio: string;
let club: string;
let otherClub: string;
let coordinator: string;
let ownEvent: string; // of the club, without a request

const get = (cookie: string, path: string) => request(app).get(`/api/allotment${path}`).set("Cookie", cookie);
const post = (cookie: string, path: string, body: object = {}) =>
  request(app).post(`/api/allotment${path}`).set("Cookie", cookie).send(body);
const details = (extra: object = {}) => ({
  eventId: ownEvent,
  headcount: 80, // only the hall is big enough
  requirements: "",
  minMinutes: 120,
  maxMinutes: 120,
  earliestStart: at("14:00"),
  latestEnd: at("20:00"),
  choices: [],
  anyRoom: true,
  ...extra,
});
// Every request is for an event of its own.
const ask = async (extra: object = {}, cookie = club): Promise<string> => {
  const eventId = await addEventFor(await idOf(cookie), { name: "Dance practice" });
  return (await post(cookie, "/requests", { ...details(extra), eventId }).expect(201)).body.id;
};
const askExact = (from: string, to: string, cookie = club) =>
  addExactRequest(cookie, { venueId: hall, purpose: "Quiz final", headcount: 50, startsAt: new Date(at(from)), endsAt: new Date(at(to)) });
async function draftFor(cookie = coordinator, body: object = { order: "first", goal: "most" }): Promise<Draft> {
  const reply = await post(cookie, "/search", body)
    .buffer(true)
    .parse((res, done) => {
      let text = "";
      res.on("data", (part) => (text += part));
      res.on("end", () => done(null, text));
    })
    .expect(200);
  const lines: SearchLine[] = String(reply.body).trim().split("\n").map((line) => JSON.parse(line));
  const last = lines.at(-1);
  if (last?.type !== "draft") throw new Error("The search did not end with a draft");
  return last.draft;
}
const planOf = ({ placed }: Draft) => ({
  placed: placed.map(({ id, venue, startsAt, endsAt }) => ({ id, venueId: venue.id, startsAt, endsAt })),
});
const bookingsNow = () => db.select().from(bookings).orderBy(bookings.startsAt);
const statusOf = async (id: string) => (await db.select().from(flexibleRequests).where(eq(flexibleRequests.id, id)))[0]?.status;

async function clear() {
  await clearEvents();
  await db.delete(users);
  await db.delete(venues);
}
beforeEach(async () => {
  await clear();
  await db.update(festSettings).set({ bookingsOpenAt: new Date(at("00:00")), bookingsCloseAt: new Date(at("23:30")) });
  const made = await db.insert(venues).values([{ name: "Hall", capacity: 100 }, { name: "Studio", capacity: 60 }]).returning();
  hall = made[0]?.id ?? "";
  studio = made[1]?.id ?? "";
  club = await loginAs("club", "club@example.com");
  otherClub = await loginAs("club", "other@example.com");
  coordinator = await loginAs("coordinator", "coordinator@example.com");
  ownEvent = await addEventFor(await idOf(club), { name: "Dance practice" });
});
afterAll(async () => {
  await clear(); // other test files delete people, which these would prevent
  await pool.end();
});

describe("asking for a flexible time", () => {
  it("saves what the club can accept, and shows it to them and the coordinator", async () => {
    const id = await ask({ headcount: 50, choices: [{ venueId: studio, startsAt: at("15:30") }, { venueId: hall, startsAt: null }] });
    const expected = {
      id,
      status: "waiting",
      minMinutes: 120,
      choices: [{ venue: "Studio", startsAt: at("15:30") }, { venue: "Hall", startsAt: null }],
    };
    expect((await get(club, "/requests/mine").expect(200)).body).toMatchObject([expected]);
    expect((await get(coordinator, "/requests/waiting").expect(200)).body).toMatchObject([expected]);
    expect((await get(otherClub, "/requests/mine")).body).toEqual([]);
  });

  it.each([
    ["a longest time below the shortest", { minMinutes: 120, maxMinutes: 60 }],
    ["too little time between the cutoffs", { latestEnd: at("15:00") }],
    ["a time that is not a half hour", { earliestStart: at("14:10") }],
    ["a duration that is not in half hours", { minMinutes: 45 }],
    ["a time outside the fest", { latestEnd: new Date(Date.parse(at("23:30")) + 3_600_000).toISOString() }],
    ["more people than any room holds", { headcount: 101 }],
    ["no room at all", { anyRoom: false }],
  ])("refuses %s", async (_name, extra) => {
    await post(club, "/requests", details(extra)).expect(400);
  });

  it("is only for people who may request rooms", async () => {
    await request(app).post("/api/allotment/requests").send(details()).expect(401);
    for (const cookie of [coordinator, await loginAs("student")]) await post(cookie, "/requests", details()).expect(403);
  });

  it("cannot be used to set the status, the requester or a priority", async () => {
    const id = await ask({ status: "placed", requestedBy: crypto.randomUUID(), priority: 1 });
    const [saved] = await db.select().from(flexibleRequests);
    expect(saved).toMatchObject({ id, status: "waiting", priority: null });
    expect((await get(club, "/requests/mine")).body).toHaveLength(1);
  });

  it("can still ask for one exact slot, up to the edges of the fest", async () => {
    const slot = { earliestStart: at("00:00"), latestEnd: at("02:00"), choices: [{ venueId: hall, startsAt: at("00:00") }], anyRoom: false };
    const id = await ask(slot);
    expect((await draftFor()).placed).toMatchObject([{ id, venue: { name: "Hall" }, startsAt: at("00:00"), endsAt: at("02:00") }]);
    await post(club, "/requests", details({ requirements: "x".repeat(LIMITS.requirements + 1) })).expect(400);
    await post(club, "/requests", details({ headcount: 1.5 })).expect(400);
    await post(club, "/requests", details({ eventId: "my event" })).expect(400);
    await post(club, "/requests", details({ eventId: crypto.randomUUID() })).expect(404);
    await post(otherClub, "/requests", details()).expect(404);
  });

  it("refuses preferences that can never work", async () => {
    const refuse = (choice: object) => post(club, "/requests", details({ choices: [choice] }));
    await refuse({ venueId: hall, startsAt: at("18:30") }).expect(400); // would end after the latest end
    await refuse({ venueId: studio, startsAt: null }).expect(400); // too small
    await refuse({ venueId: crypto.randomUUID(), startsAt: null }).expect(404);
  });

  it("lets only the club itself take its request back", async () => {
    const id = await ask();
    await post(otherClub, `/requests/${id}/withdraw`).expect(404);
    await post(club, `/requests/${id}/withdraw`).expect(200);
    await post(club, `/requests/${id}/withdraw`).expect(409);
    expect((await draftFor()).placed).toEqual([]);
  });

  it("lets a coordinator reject with a reason, but not their own", async () => {
    const id = await ask();
    await post(club, `/requests/${id}/reject`, { reason: "Not now" }).expect(403);
    await post(coordinator, `/requests/${id}/reject`, { reason: "" }).expect(400);
    await post(coordinator, `/requests/${id}/reject`, { reason: "Not now" }).expect(200);
    expect((await get(club, "/requests/mine")).body[0]).toMatchObject({ status: "rejected", rejectionReason: "Not now" });
    const admin = await loginAs("admin", "admin@example.com");
    await post(admin, `/requests/${await ask({}, admin)}/reject`, { reason: "Not now" }).expect(403);
  });
});

describe("deciding by hand", () => {
  const nothing = { priority: null, venueId: null, startsAt: null, minutes: null };
  const set = (id: string, extra: object, cookie = coordinator) => post(cookie, `/requests/${id}/by-hand`, { ...nothing, priority: 1, ...extra });

  it("is saved, shown to coordinators only, and followed by the draft", async () => {
    const id = await ask({ headcount: 50, maxMinutes: 240, choices: [{ venueId: hall, startsAt: null }] });
    await set(id, { venueId: studio, startsAt: at("15:00"), minutes: 150 }).expect(200);
    const byHand = { priority: 1, venueId: studio, startsAt: at("15:00"), minutes: 150 };
    expect((await get(coordinator, "/requests/waiting")).body).toMatchObject([{ id, byHand }]);
    expect((await get(club, "/requests/mine")).body[0]).not.toHaveProperty("byHand");
    const draft = await draftFor();
    expect(draft.placed).toMatchObject([{ id, priority: 1, venue: { name: "Studio" }, startsAt: at("15:00"), endsAt: at("17:30") }]);
    await post(coordinator, "/confirm", planOf(draft)).expect(200);
  });

  it("is only for people who may approve, and never for their own request", async () => {
    await set(await ask(), {}, club).expect(403);
    const admin = await loginAs("admin", "admin@example.com");
    await set(await ask({}, admin), {}, admin).expect(403);
    await set(crypto.randomUUID(), {}).expect(404);
    const gone = await ask();
    await post(club, `/requests/${gone}/withdraw`).expect(200);
    await set(gone, {}).expect(409);
  });

  it("refuses what the club did not offer, and changes nothing", async () => {
    const id = await ask({ headcount: 50, choices: [{ venueId: hall, startsAt: at("15:00") }], anyRoom: false });
    await set(id, { venueId: studio }).expect(400); // not a room they listed
    await set(id, { startsAt: at("16:00") }).expect(400); // not a start they listed
    await set(id, { startsAt: at("19:00") }).expect(400); // would end too late
    await set(id, { minutes: 180 }).expect(400); // longer than their maximum
    await set(await ask(), { venueId: studio }).expect(400); // too small for 80 people
    await set(id, { priority: null, venueId: hall }).expect(400);
    await set(id, { priority: 0 }).expect(400);
    await set(id, { priority: 10 }).expect(400);
    expect((await get(coordinator, "/requests/waiting")).body[0].byHand).toEqual(nothing);
  });

  it("refuses a time that is booked, or that was already given to someone else", async () => {
    const booked = await askExact("14:00", "16:00", otherClub);
    await request(app).post(`/api/bookings/${booked}/approve`).set("Cookie", coordinator).expect(200);
    const first = await ask();
    const second = await ask({}, otherClub);
    await set(first, { venueId: hall, startsAt: at("15:00") }).expect(409);
    await set(first, { venueId: hall, startsAt: at("16:00") }).expect(200);
    const reply = await set(second, { venueId: hall, startsAt: at("17:00") }).expect(409);
    expect(reply.body.error).toContain("already gave this room");
    await set(second, { venueId: hall, startsAt: at("18:00") }).expect(200);
  });

  it("notices a clash when two coordinators decide at the same moment", async () => {
    const ids = [await ask(), await ask({}, otherClub)];
    const replies = await Promise.all(ids.map((id) => set(id, { venueId: hall, startsAt: at("15:00") })));
    expect(replies.map(({ status }) => status).sort()).toEqual([200, 409]);
  });

  it("closes up the priority numbers when requests leave the list", async () => {
    const ids: string[] = [];
    for (let i = 1; i <= 4; i++) {
      const id = await ask();
      ids.push(id);
      await set(id, { priority: i }).expect(200);
    }
    const [a = "", b = "", c = "", d = ""] = ids;
    const numbers = async () => {
      const waiting: { id: string; byHand: { priority: number | null } }[] = (await get(coordinator, "/requests/waiting")).body;
      return Object.fromEntries(waiting.map(({ id, byHand }) => [id, byHand.priority]));
    };
    expect(await numbers()).toEqual({ [a]: 1, [b]: 2, [c]: 3, [d]: 4 });
    await post(club, `/requests/${a}/withdraw`).expect(200);
    await post(coordinator, `/requests/${c}/reject`, { reason: "Not now" }).expect(200);
    expect(await numbers()).toEqual({ [b]: 1, [d]: 2 });
    expect((await draftFor()).placed).toMatchObject([{ id: expect.any(String) }, { id: expect.any(String) }]);
    // A new one that is put first really goes level with b, and stays ahead of d.
    const e = await ask();
    await set(e, { priority: 1 }).expect(200);
    expect(await numbers()).toEqual({ [b]: 1, [d]: 2, [e]: 1 });
    // One that is settled does not use up a number.
    await set(b, { priority: 1, venueId: hall, startsAt: at("14:00") }).expect(200);
    await set(e, { priority: null }).expect(200);
    expect((await numbers())[d]).toBe(1);
  });

  it("gives the room to the higher priority, and refuses a draft that is out of date", async () => {
    const first = await ask({ latestEnd: at("16:00") });
    const second = await ask({ latestEnd: at("16:00") }, otherClub);
    await set(second, { priority: 1 }).expect(200);
    await set(first, { priority: 2 }).expect(200);
    // Somebody loses here, so the search would use all of its 7 seconds. A short one is enough.
    const [person] = await db.select().from(users).where(eq(users.email, "coordinator@example.com"));
    const quick = { order: "first", goal: "most", milliseconds: 100, onProgress: () => {}, isStopped: () => false } as const;
    const draft = await makeDraft({ ...quick, coordinatorId: person?.id ?? "" });
    expect(draft).toMatchObject({ placed: [{ id: second, priority: 1 }], unplaced: [{ id: first, priority: 2 }] });
    await post(club, `/requests/${first}/withdraw`).expect(200);
    const later = await ask({ earliestStart: at("16:00") });
    const old = planOf(await draftFor());
    const [planned] = old.placed.filter(({ id }) => id === later);
    await set(later, { startsAt: planned?.startsAt === at("17:00") ? at("18:00") : at("17:00") }).expect(200);
    await post(coordinator, "/confirm", old).expect(409);
  });
});

describe("the draft", () => {
  it("is only for people who may approve bookings", async () => {
    await request(app).post("/api/allotment/search").send({ order: "first", goal: "most" }).expect(401);
    await post(club, "/search", { order: "first", goal: "most" }).expect(403);
    await post(club, "/confirm", { placed: [] }).expect(403);
    await post(coordinator, "/search", { order: "alphabet", goal: "most" }).expect(400);
  });

  it("places requests around what is already booked, and saves nothing", async () => {
    const oneSlot = await ask({ latestEnd: at("16:00"), choices: [{ venueId: hall, startsAt: at("14:00") }], anyRoom: false }, otherClub);
    const flexible = await ask();
    const blocked = { venueId: hall, purpose: "Repairs", headcount: 1, startsAt: new Date(at("18:00")), endsAt: new Date(at("20:00")) };
    const [someone] = await db.select().from(users).limit(1);
    await db.insert(bookings).values({ ...blocked, requestedBy: someone?.id ?? "", status: "blocked" });

    const draft = await draftFor();
    expect(draft.unplaced).toEqual([]);
    expect(draft.placed).toMatchObject([
      { id: oneSlot, startsAt: at("14:00"), choice: 1 },
      { id: flexible, startsAt: at("16:00"), endsAt: at("18:00"), choice: null, venue: { name: "Hall" } },
    ]);
    expect(await statusOf(flexible)).toBe("waiting");
    expect((await bookingsNow()).filter(({ status }) => status === "approved")).toEqual([]);
  });

  it("explains why a request has no room", async () => {
    await askExact("14:00", "20:00", otherClub);
    const [first] = await bookingsNow();
    await request(app).post(`/api/bookings/${first?.id}/approve`).set("Cookie", coordinator).expect(200);
    await ask();
    const draft = await draftFor();
    expect(draft.unplaced).toMatchObject([{ purpose: "Dance practice", reason: expect.stringContaining("already booked") }]);
  });

  it("leaves out the coordinator's own requests, and says so", async () => {
    const admin = await loginAs("admin", "admin@example.com");
    await ask({}, admin);
    expect(await draftFor(admin)).toMatchObject({ placed: [], ownLeftOut: 1 });
    expect(await draftFor(coordinator)).toMatchObject({ placed: [{ purpose: "Dance practice" }], ownLeftOut: 0 });
  });
});

describe("confirming", () => {
  it("turns the plan into approved bookings", async () => {
    const flexible = await ask({ requirements: "Projector" });
    const oneSlot = await ask({ latestEnd: at("16:00"), choices: [{ venueId: hall, startsAt: at("14:00") }], anyRoom: false }, otherClub);
    const plan = planOf(await draftFor());
    await post(coordinator, "/confirm", plan).expect(200);
    expect(await bookingsNow()).toMatchObject([
      { status: "approved", startsAt: new Date(at("14:00")) },
      { status: "approved", purpose: "Dance practice", requirements: "Projector", startsAt: new Date(at("16:00")) },
    ]);
    expect([await statusOf(flexible), await statusOf(oneSlot)]).toEqual(["placed", "placed"]);
    expect((await get(club, "/requests/mine")).body).toEqual([]);
    await post(coordinator, "/confirm", plan).expect(409); // a second click changes nothing
    expect(await bookingsNow()).toHaveLength(2);
  });

  it("saves nothing if a room was taken in the meantime", async () => {
    const first = await ask({ latestEnd: at("16:00") });
    const second = await ask({ earliestStart: at("16:00"), latestEnd: at("18:00") }, otherClub);
    const plan = planOf(await draftFor());
    expect(plan.placed).toHaveLength(2);
    const late = await askExact("16:30", "17:30");
    await request(app).post(`/api/bookings/${late}/approve`).set("Cookie", coordinator).expect(200);
    await post(coordinator, "/confirm", plan).expect(409);
    expect([await statusOf(first), await statusOf(second)]).toEqual(["waiting", "waiting"]);
    expect(await bookingsNow()).toHaveLength(1);
  });

  it("refuses a plan that was changed by hand, and keeps nothing of it", async () => {
    const good = await ask({ latestEnd: at("16:00") });
    const bad = await ask({ earliestStart: at("16:00"), latestEnd: at("20:00"), choices: [{ venueId: hall, startsAt: at("17:00") }], anyRoom: false }, otherClub);
    const booking = (id: string, from: string, to: string, venueId = hall) => ({ id, venueId, startsAt: at(from), endsAt: at(to) });
    const right = booking(good, "14:00", "16:00");
    for (const wrong of [
      booking(bad, "15:00", "17:00"), // before the earliest start
      booking(bad, "17:00", "20:00"), // longer than the maximum
      booking(bad, "17:00", "18:00"), // shorter than the minimum
      booking(bad, "18:00", "20:00"), // not a start they listed
      booking(bad, "17:00", "19:00", studio), // not a room they listed
      right, // twice in one plan
    ]) {
      await post(coordinator, "/confirm", { placed: [right, wrong] }).expect(400);
    }
    expect(await bookingsNow()).toEqual([]);
    expect(await statusOf(good)).toBe("waiting");
    await post(coordinator, "/confirm", { placed: [right, booking(bad, "17:00", "19:00")] }).expect(200);
  });

  it("accepts a booking that was changed in the draft, but only within what the club asked for", async () => {
    const id = await ask({ headcount: 50 });
    const byHand = { priority: 1, venueId: hall, startsAt: at("14:00"), minutes: null };
    await post(coordinator, `/requests/${id}/by-hand`, byHand).expect(200);
    const moved = { id, venueId: studio, startsAt: at("16:00"), endsAt: at("18:00") };
    await post(coordinator, "/confirm", { placed: [moved] }).expect(409); // not marked, so it looks out of date
    await post(coordinator, "/confirm", { placed: [{ ...moved, edited: true, endsAt: at("19:00") }] }).expect(400);
    await post(coordinator, "/confirm", { placed: [{ ...moved, edited: true, startsAt: at("19:00"), endsAt: at("21:00") }] }).expect(400);
    await post(coordinator, "/confirm", { placed: [{ ...moved, edited: true }] }).expect(200);
    expect(await bookingsNow()).toMatchObject([{ venueId: studio, startsAt: new Date(at("16:00")), status: "approved" }]);
  });

  it("refuses a changed booking that lands on another one", async () => {
    const ids = [await ask(), await ask({}, otherClub)];
    const placed = ids.map((id) => ({ id, venueId: hall, startsAt: at("14:00"), endsAt: at("16:00"), edited: true }));
    await post(coordinator, "/confirm", { placed }).expect(409);
    expect(await bookingsNow()).toEqual([]);
  });

  it("never lets anyone confirm their own request", async () => {
    const admin = await loginAs("admin", "admin@example.com");
    const own = { id: await ask({}, admin), venueId: hall, startsAt: at("14:00"), endsAt: at("16:00") };
    await post(admin, "/confirm", { placed: [own] }).expect(403);
    expect(await bookingsNow()).toEqual([]);
  });

  it("saves only one of two plans that are confirmed at the same moment", async () => {
    await ask();
    const plan = planOf(await draftFor());
    const replies = await Promise.all([post(coordinator, "/confirm", plan), post(coordinator, "/confirm", plan)]);
    expect(replies.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect(await bookingsNow()).toHaveLength(1);
  });
});

it("keeps the name of people who asked for a room", async () => {
  await ask();
  const admin = await loginAs("admin", "admin@example.com");
  const [person] = await db.select().from(users).where(eq(users.email, "club@example.com"));
  const reply = await request(app).post("/api/members/remove").set("Cookie", admin).send({ userIds: [person?.id] }).expect(200);
  expect(reply.body).toMatchObject([{ status: "failed", message: expect.stringContaining("The club has to cancel") }]);
  expect(await db.select().from(users).where(eq(users.email, "club@example.com"))).toHaveLength(1);
});

it("no longer gives out a room that was deleted", async () => {
  const id = await ask({ choices: [{ venueId: hall, startsAt: null }], anyRoom: false });
  const before = await draftFor();
  expect(before.placed.length).toBe(1);
  const admin = await loginAs("admin", "admin@example.com");
  await request(app).post(`/api/venues/${hall}/delete`).set("Cookie", admin).send({ cancelIds: [] }).expect(200);
  expect((await draftFor()).unplaced.map((one) => one.id)).toEqual([id]);
  await post(coordinator, "/confirm", planOf(before)).expect(409);
  const [waiting] = (await get(coordinator, "/requests/waiting").expect(200)).body;
  expect(waiting.choices[0].venue).toBe("Hall (deleted)");
});

describe("changing an approved booking", () => {
  // Allots everything that waits, and returns the only booking.
  const allot = async (extra: object = {}) => {
    await ask(extra);
    await post(coordinator, "/confirm", planOf(await draftFor())).expect(200);
    const [booking] = await bookingsNow();
    if (!booking) throw new Error("Nothing was allotted");
    return booking;
  };
  const move = (id: string, from: string, to: string, cookie = coordinator, venueId = hall) =>
    post(cookie, `/bookings/${id}/move`, { venueId, startsAt: at(from), endsAt: at(to) });
  const remove = (id: string, cookie = coordinator, reason = "Water leak") =>
    request(app).post(`/api/bookings/${id}/delete`).set("Cookie", cookie).send({ reason });

  it("moves it within what the club asked for, and tells the club", async () => {
    const { id } = await allot({ headcount: 50, choices: [{ venueId: hall, startsAt: null }] });
    expect((await get(coordinator, `/bookings/${id}/wishes`).expect(200)).body).toMatchObject({ minMinutes: 120, anyRoom: true });
    await move(id, "17:00", "19:00", coordinator, studio).expect(200);
    expect((await bookingsNow())[0]).toMatchObject({ venueId: studio, startsAt: new Date(at("17:00")), status: "approved" });
    const [update] = (await request(app).get("/api/updates").set("Cookie", club).expect(200)).body.updates;
    expect(update.title).toBe("Dance practice was moved");
    expect(update.text).toContain("New room: Studio");
    expect(update.text).toContain("New time: ");
  });

  it("refuses anything the club did not accept", async () => {
    const { id } = await allot({ choices: [{ venueId: hall, startsAt: null }], anyRoom: false, headcount: 50 });
    await move(id, "13:00", "15:00").expect(400); // too early
    await move(id, "19:00", "21:00").expect(400); // too late
    await move(id, "15:00", "18:00").expect(400); // too long
    await move(id, "15:00", "17:00", coordinator, studio).expect(400); // another room
    await move(id, "15:10", "17:10").expect(400); // not on the half hour
    await move(id, "15:00", "17:00").expect(200);
  });

  it("refuses a room that is too small, taken or deleted", async () => {
    const { id } = await allot({ latestEnd: at("16:00") });
    await move(id, "14:00", "16:00", coordinator, studio).expect(400); // 80 people, 60 fit
    await db.update(flexibleRequests).set({ headcount: 10, latestEnd: new Date(at("20:00")) });
    const other = await askExact("17:00", "18:00");
    await request(app).post(`/api/bookings/${other}/approve`).set("Cookie", coordinator).expect(200);
    await move(id, "16:30", "18:30").expect(409);
    await move(id, "15:00", "17:00").expect(200); // overlaps only itself
    await db.update(venues).set({ deletedAt: new Date() }).where(eq(venues.id, studio));
    await move(id, "14:00", "16:00", coordinator, studio).expect(404);
  });

  it("is for others with the permission, and only before the start", async () => {
    const { id } = await allot();
    for (const cookie of [club, otherClub]) {
      await get(cookie, `/bookings/${id}/wishes`).expect(403);
      await move(id, "15:00", "17:00", cookie).expect(403);
      await remove(id, cookie).expect(403);
    }
    // Nobody changes their own, whatever their role.
    const own = await askExact("09:00", "10:00", coordinator);
    const second = await loginAs("coordinator", "second@example.com");
    await request(app).post(`/api/bookings/${own}/approve`).set("Cookie", second).expect(200);
    await move(own, "15:00", "17:00").expect(403);
    await remove(own).expect(403);
    await db.update(bookings).set({ startsAt: new Date(Date.now() - 60_000), endsAt: new Date(Date.now() + 60_000) }).where(eq(bookings.id, id));
    await move(id, "15:00", "17:00").expect(409);
    await remove(id).expect(409);
  });

  it("cannot move a normal booking, but can delete it", async () => {
    const id = await askExact("10:00", "11:00");
    await move(id, "15:00", "17:00").expect(409); // still waiting
    await remove(id).expect(409);
    await request(app).post(`/api/bookings/${id}/approve`).set("Cookie", coordinator).expect(200);
    await get(coordinator, `/bookings/${id}/wishes`).expect(404);
    await move(id, "15:00", "17:00").expect(409);
    await remove(id, coordinator, "").expect(400);
    await remove(id).expect(200);
    await remove(id).expect(409);
    expect((await bookingsNow())[0]).toMatchObject({ status: "cancelled", cancellationReason: "Water leak" });
  });

  it("frees the event for a new request after deleting", async () => {
    const { id, eventId } = await allot();
    await remove(id).expect(200);
    await post(club, "/requests", { ...details(), eventId }).expect(201);
    const [update] = (await request(app).get("/api/updates").set("Cookie", club).expect(200)).body.updates;
    expect(update).toMatchObject({ title: "Dance practice lost its room" });
    expect(update.text).toContain("Water leak");
  });

  it("never ends up in two rooms' way when two people move at once", async () => {
    const { id } = await allot({ headcount: 50 });
    const other = await askExact("09:00", "10:00", otherClub);
    await request(app).post(`/api/bookings/${other}/approve`).set("Cookie", coordinator).expect(200);
    const replies = await Promise.all([move(id, "14:00", "16:00", coordinator, studio), move(id, "16:00", "18:00", coordinator, studio), remove(id)]);
    expect(replies.every(({ status }) => status === 200 || status === 409)).toBe(true);
    const mine = (await bookingsNow()).filter((one) => one.id === id);
    expect(mine[0]?.status).toBe("cancelled");
  });
});

it("saves a note for one club of the plan only", async () => {
  await ask({ headcount: 50 });
  await ask({ headcount: 50 });
  const { placed } = planOf(await draftFor());
  await post(coordinator, "/confirm", { placed: placed.map((one, i) => (i === 0 ? { ...one, note: "Bring your own cables" } : one)) }).expect(200);
  expect((await bookingsNow()).map(({ approvalNote }) => approvalNote).sort()).toEqual(["Bring your own cables", null]);
  const { updates } = (await request(app).get("/api/updates").set("Cookie", club).expect(200)).body;
  expect(updates.filter(({ text }: { text: string }) => text.includes("Note: Bring your own cables"))).toHaveLength(1);
});
