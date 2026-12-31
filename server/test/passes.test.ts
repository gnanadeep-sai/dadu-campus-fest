import { eq } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { db, pool } from "../src/db";
import { bookings, events, passes, users, venues, wallets, walletTransactions } from "../src/db/schema";
import { removePeople } from "../src/modules/roles/members";
import { addEventFor, clearEvents, idOf, loginAs } from "./helpers";

const inHours = (hours: number) => new Date(Date.now() + hours * 3_600_000);
const get = (cookie: string, path: string) => request(app).get(`/api${path}`).set("Cookie", cookie);
const post = (cookie: string, path: string, body: object = {}) => request(app).post(`/api${path}`).set("Cookie", cookie).send(body);
const remove = (cookie: string, path: string) => request(app).delete(`/api${path}`).set("Cookie", cookie);
const take = (cookie: string, eventId = event, pricePaise = 0, people = 1, count = 1, requestKey: string = crypto.randomUUID()) =>
  post(cookie, "/passes", { eventId, count, pricePaise, people, requestKey });
const scan = (code: string, eventId = event, cookie = club) => post(cookie, "/passes/check-in", { eventId, code });
const codeOf = async (cookie: string): Promise<string> => (await get(cookie, "/passes/mine").expect(200)).body[0].code;
const page = async (eventId = event) => (await get(club, `/events/${eventId}`).expect(200)).body;

let club: string;
let otherClub: string;
let student: string;
let coordinator: string;
let event: string;
let bookingId: string;

async function makeEvent(name: string, hours: number, details: Partial<typeof events.$inferInsert> = {}) {
  const organiserId = await idOf(club);
  const eventId = await addEventFor(organiserId, { name, ...details });
  const [hall] = await db.select().from(venues);
  const [booking] = await db
    .insert(bookings)
    .values({
      eventId, venueId: hall?.id ?? "", requestedBy: organiserId, purpose: name, headcount: 3, startsAt: inHours(hours), endsAt: inHours(hours + 1),
      status: "approved", decidedBy: await idOf(coordinator), decidedAt: new Date(),
    })
    .returning();
  bookingId = booking?.id ?? "";
  return eventId;
}

beforeEach(async () => {
  await clearEvents();
  await db.delete(wallets);
  await db.delete(users);
  await db.delete(venues);
  await db.insert(venues).values({ name: "Small room", capacity: 3 });
  club = await loginAs("club", "club@example.com");
  otherClub = await loginAs("club", "other@example.com");
  student = await loginAs("student", "student@example.com");
  coordinator = await loginAs("coordinator", "coordinator@example.com");
  event = await makeEvent("Star Night", 5);
});
afterAll(async () => {
  await clearEvents();
  await db.delete(wallets);
  await pool.end();
});

describe("getting a pass", () => {
  it("needs a login and the permission", async () => {
    await request(app).get("/api/passes/mine").expect(401);
    const vendor = await loginAs("vendor");
    await take(vendor).expect(403);
  });

  it("adds nothing when the same request comes again", async () => {
    const key = crypto.randomUUID();
    const replies = await Promise.all([1, 2, 3, 4].map(() => take(student, event, 0, 1, 1, key)));
    expect(new Set(replies.map(({ body }) => body.id)).size).toBe(1);
    expect((await get(student, "/passes/mine")).body).toMatchObject([{ checkedInAt: null, cancelled: false, event: { name: "Star Night" } }]);
    expect((await get(student, "/events")).body[0]).toMatchObject({ myPasses: 1 });
  });

  it("gives a pass to everyone who asks, even beyond the size of the room", async () => {
    const people = await Promise.all(Array.from({ length: 8 }, () => loginAs("student")));
    const replies = await Promise.all(people.map((one) => take(one)));
    expect(replies.map(({ status }) => status)).toEqual(Array(8).fill(200));
  });

  it("is kept: its owner cannot delete it, only the club can take it away", async () => {
    const { id } = (await take(student).expect(200)).body;
    await remove(student, `/passes/${id}`).expect(404); // there is no such route
    await remove(student, `/events/${event}/people/${id}`).expect(403);
    expect(await db.$count(passes)).toBe(1);
    await remove(club, `/events/${event}/people/${id}`).expect(200);
    expect(await db.$count(passes)).toBe(0);
  });

  it("works before there is a room, and tells the coordinators whom to call", async () => {
    await db.update(users).set({ phones: ["+91 00000 11111"] }).where(eq(users.email, "club@example.com"));
    const eventId = await addEventFor(await idOf(club), { name: "No room yet", extraPhones: ["+91 00000 22222"] });
    const list = async () => (await get(coordinator, "/events/without-room").expect(200)).body;
    expect(await list()).toEqual([]); // nobody has a pass, so nothing is urgent
    await take(student, eventId).expect(200);
    expect((await get(student, "/passes/mine")).body[0]).toMatchObject({ event: { venue: null, startsAt: null } });
    expect(await list()).toMatchObject([{ name: "No room yet", organiser: "club@example.com", phones: ["+91 00000 11111", "+91 00000 22222"], passes: 1, takenPaise: 0, room: { state: "none" } }]);
    await post(club, `/events/${eventId}/cancel`).expect(200);
    expect(await list()).toEqual([]);
  });

  it("refuses events that are over, cancelled or unknown", async () => {
    await take(student, crypto.randomUUID()).expect(404);
    await db.update(bookings).set({ startsAt: inHours(-2), endsAt: inHours(-1) });
    await take(student).expect(409);
    await db.update(events).set({ cancelledAt: new Date() });
    await take(student).expect(409);
  });
});

describe("checking in", () => {
  let code: string;
  beforeEach(async () => {
    await take(student).expect(200);
    code = await codeOf(student);
  });

  it("lets a pass in and shows who came", async () => {
    expect((await scan(`FESTPASS:${code}`).expect(200)).body).toMatchObject({ name: "student@example.com" });
    expect((await get(club, `/passes/gates/${event}`)).body).toMatchObject({
      capacity: 3, expected: 1, admitted: 1, latest: [{ name: "student@example.com" }],
    });
    expect((await get(student, "/passes/mine")).body[0].checkedInAt).not.toBeNull();
  });

  it("lets a pass in only once when ten gates scan it together", async () => {
    const replies = await Promise.all(Array.from({ length: 10 }, () => scan(code)));
    expect(replies.map(({ status }) => status).sort()).toEqual([200, ...Array(9).fill(409)]);
    expect((await scan(code).expect(409)).body.error).toContain("Already used by student@example.com");
  });

  it("refuses made-up codes, payment codes and passes for another event", async () => {
    await scan("ABCDEFGHJKMN").expect(404);
    await scan("FESTPAY:ABCDEFGHJKMN").expect(400);
    const other = await makeEvent("Quiz", 8);
    expect((await scan(code, other).expect(409)).body.error).toContain("Star Night");
    await scan(code).expect(200); // the wrong gate did not use it up
  });

  it("waits until there is a room", async () => {
    await post(club, `/bookings/${bookingId}/cancel`).expect(200);
    await scan(code).expect(409);
    await get(club, `/passes/gates/${event}`).expect(404);
    expect((await get(student, "/passes/mine")).body[0]).toMatchObject({ cancelled: false, event: { venue: null } }); // the pass stays
  });

  it("is only for the club of the event, whatever anyone else may do", async () => {
    const admin = await loginAs("admin", "admin@example.com");
    for (const cookie of [otherClub, admin, coordinator, student]) {
      await scan(code, event, cookie).expect(404);
      await get(cookie, `/passes/gates/${event}`).expect(404);
      expect((await get(cookie, "/passes/gates").expect(200)).body).toEqual([]);
    }
    // Their own event does not help either: the pass is for another one.
    const theirs = await addEventFor(await idOf(otherClub), { name: "Theirs" });
    await scan(code, theirs, otherClub).expect(409);
    expect((await get(club, "/passes/gates")).body).toHaveLength(1);
    await scan(code).expect(200);
  });

  it("is possible for helpers, for that event only and until they are removed", async () => {
    const helper = await loginAs("student", "helper@example.com");
    const other = await makeEvent("Quiz", 8);
    await post(otherClub, `/events/${event}/helpers`, { emails: ["helper@example.com"] }).expect(404);
    const added = await post(club, `/events/${event}/helpers`, { emails: ["Helper@example.com", "nobody@example.com", "club@example.com"] }).expect(200);
    expect(added.body.map(({ status }: { status: string }) => status)).toEqual(["added", "failed", "failed"]);
    expect((await get(helper, "/passes/gates")).body).toMatchObject([{ id: event }]);
    await scan(code, other, helper).expect(404);
    await scan(code, event, helper).expect(200);
    await remove(club, `/events/${event}/helpers/${await idOf(helper)}`).expect(200);
    await scan(code, event, helper).expect(404);
    await get(helper, `/events/${event}`).expect(403); // helping does not open the club's page
  });

  it("refuses passes of a cancelled event", async () => {
    await post(club, `/events/${event}/cancel`).expect(200);
    await scan(code).expect(409);
    await get(club, `/passes/gates/${event}`).expect(404);
    expect((await get(student, "/passes/mine")).body[0].cancelled).toBe(true);
  });

  it("does not take back a used pass, or delete the person", async () => {
    await scan(code).expect(200);
    const [pass] = await db.select().from(passes);
    await remove(club, `/events/${event}/people/${pass?.id}`).expect(409);
    const attendee = await loginAs("attendee", "attendee@example.com");
    await take(attendee).expect(200);
    const [person] = await db.select().from(users).where(eq(users.email, "attendee@example.com"));
    expect((await removePeople([person?.id ?? ""], false))[0]).toMatchObject({ status: "removed" });
    expect(await db.$count(users, eq(users.email, "attendee@example.com"))).toBe(1); // only marked
  });
});

describe("paid passes", () => {
  const PRICE = 150_00;
  let paid: string;
  const fill = (cookie: string, amountPaise: number) => post(cookie, "/wallet/coupons", { amountPaise, requestKey: crypto.randomUUID() }).expect(200);
  const balance = async (cookie: string): Promise<number> => (await get(cookie, "/wallet").expect(200)).body.balancePaise;
  beforeEach(async () => {
    paid = await makeEvent("Concert", 9, { pricePaise: PRICE });
    await fill(student, 500_00);
  });

  it("take the price from the wallet once when the same request comes again", async () => {
    const key = crypto.randomUUID();
    const replies = await Promise.all([1, 2, 3, 4, 5].map(() => take(student, paid, PRICE, 1, 1, key)));
    expect(replies.map(({ status }) => status)).toEqual(Array(5).fill(200));
    expect(await balance(student)).toBe(350_00);
    expect((await get(student, "/wallet")).body.lines[0]).toMatchObject({ kind: "payment", amountPaise: -PRICE, seller: "club@example.com", note: "Concert" });
    expect(await page(paid)).toMatchObject({ passes: 1, takenPaise: PRICE, people: [{ email: "student@example.com", paidPaise: PRICE }] });
  });

  it("are not given without enough money, or for another price than the person saw", async () => {
    const poor = await loginAs("student");
    await take(poor, paid, PRICE).expect(409);
    await fill(poor, 149_00);
    await take(poor, paid, PRICE).expect(409);
    await take(student, paid, 0).expect(409);
    await take(student, paid, 100_00).expect(409);
    expect(await db.$count(passes)).toBe(0);
    expect([await balance(poor), await balance(student)]).toEqual([149_00, 500_00]);
  });

  it("never let one balance pay for two events at the same moment", async () => {
    const other = await makeEvent("Another", 11, { pricePaise: 400_00 });
    const replies = await Promise.all([take(student, paid, PRICE), take(student, other, 400_00)]);
    expect(replies.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect(await balance(student)).toBeGreaterThanOrEqual(0);
    expect(await db.$count(passes)).toBe(1);
  });

  it("are refunded by the club only, once", async () => {
    const { id } = (await take(student, paid, PRICE).expect(200)).body;
    await remove(student, `/events/${paid}/people/${id}`).expect(403);
    await remove(otherClub, `/events/${paid}/people/${id}`).expect(404);
    const line = (await get(student, "/wallet")).body.lines[0].id;
    await post(club, `/wallet/sales/${line}/refund`).expect(403); // only stalls refund there, and it would leave them with the pass
    const replies = await Promise.all([1, 2, 3].map(() => remove(club, `/events/${paid}/people/${id}`)));
    expect(replies.map(({ status }) => status).sort()).toEqual([200, 404, 404]);
    expect(await balance(student)).toBe(500_00);
    expect(await page(paid)).toMatchObject({ passes: 0, takenPaise: 0 });
    await take(student, paid, PRICE).expect(200); // and they can buy it again
  });

  it("are not refunded once used, whichever comes first", async () => {
    for (let round = 0; round < 5; round++) {
      const { id } = (await take(student, paid, PRICE).expect(200)).body;
      const code = (await get(student, "/passes/mine")).body[0].code;
      const [let_in, refunded] = await Promise.all([scan(code, paid), remove(club, `/events/${paid}/people/${id}`)]);
      expect([let_in.status, refunded.status]).toEqual(let_in.status === 200 ? [200, 409] : [404, 200]);
      expect(await balance(student)).toBe(let_in.status === 200 ? 350_00 : 500_00);
      if (let_in.status === 200) return;
    }
  });

  it("are all paid back when the event is cancelled, even one bought at that moment", async () => {
    const others = await Promise.all(Array.from({ length: 6 }, () => loginAs("student")));
    await Promise.all(others.map((one) => fill(one, 200_00)));
    await Promise.all(others.map((one) => take(one, paid, PRICE).expect(200)));
    const [late, cancelled] = await Promise.all([take(student, paid, PRICE), post(club, `/events/${paid}/cancel`)]);
    expect(cancelled.status).toBe(200);
    expect([200, 409]).toContain(late.status);
    for (const one of others) expect(await balance(one)).toBe(200_00);
    expect(await balance(student)).toBe(500_00);
    expect(await page(paid)).toMatchObject({ cancelled: true, takenPaise: 0 });
    await post(club, `/events/${paid}/cancel`).expect(409);
    expect(await db.$count(walletTransactions, eq(walletTransactions.kind, "refund"))).toBe(await db.$count(passes));
  });

  it("stay valid when only the room is given up", async () => {
    await take(student, paid, PRICE).expect(200);
    await post(club, `/bookings/${bookingId}/cancel`).expect(200);
    expect(await balance(student)).toBe(350_00);
    expect((await get(coordinator, "/events/without-room")).body).toMatchObject([{ name: "Concert", takenPaise: PRICE }]);
  });

  it("cannot be bought from yourself", async () => {
    await take(student, paid, PRICE).expect(200);
    await fill(club, 500_00);
    await take(club, paid, PRICE).expect(409);
  });
});

describe("the last purchase for an event", () => {
  it("adds up passes bought together, and leaves out refunded ones", async () => {
    const paid = await makeEvent("Concert", 9, { pricePaise: 50_00 });
    const last = async () => (await get(student, `/wallet/events/${paid}/last`).expect(200)).body;
    await post(student, "/wallet/coupons", { amountPaise: 1000_00, requestKey: crypto.randomUUID() }).expect(200);
    expect(await last()).toBeNull();
    await take(student, paid, 50_00).expect(200);
    const { id } = (await take(student, paid, 50_00, 1, 3).expect(200)).body;
    expect(await last()).toEqual({ amountPaise: 150_00, createdAt: expect.any(String) });
    await remove(club, `/events/${paid}/people/${id}`).expect(200);
    expect(await last()).toMatchObject({ amountPaise: 100_00 });
  });
});

describe("passes for several people", () => {
  const gate = async (eventId: string) => (await get(club, `/passes/gates/${eventId}`).expect(200)).body;
  const setPeople = (eventId: string, peoplePerPass: number) => db.update(events).set({ peoplePerPass }).where(eq(events.id, eventId));

  it("let everyone in with one scan, and count the people", async () => {
    await setPeople(event, 4);
    await take(student, event, 0, 4).expect(200);
    expect(await gate(event)).toMatchObject({ expected: 4, admitted: 0 });
    const code = await codeOf(student);
    expect((await scan(code).expect(200)).body).toMatchObject({ people: 4 });
    await scan(code).expect(409); // the whole pass is used, whoever came
    expect(await gate(event)).toMatchObject({ expected: 4, admitted: 4, latest: [{ people: 4 }] });
  });

  it("cost the price once, and are given only as the person saw them", async () => {
    const eventId = await makeEvent("Concert", 9, { pricePaise: 200_00, peoplePerPass: 6 });
    await post(student, "/wallet/coupons", { amountPaise: 500_00, requestKey: crypto.randomUUID() }).expect(200);
    await take(student, eventId, 200_00, 1).expect(409);
    await take(student, eventId, 200_00, 6).expect(200);
    expect((await get(student, "/wallet")).body.balancePaise).toBe(300_00);
  });

  it("stay what they were when the club changes the event", async () => {
    await setPeople(event, 3);
    await take(student, event, 0, 3).expect(200);
    await setPeople(event, 1);
    expect((await get(student, "/passes/mine")).body[0].people).toBe(3);
    expect(await page()).toMatchObject({ peoplePerPass: 1, people: [{ people: 3 }] });
  });

  it("also go to people added to a private event", async () => {
    const secret = await makeEvent("Backstage", 9, { visibility: "private", peoplePerPass: 2 });
    await post(club, `/events/${secret}/people`, { emails: ["student@example.com"] }).expect(200);
    expect((await get(student, "/passes/mine")).body[0].people).toBe(2);
  });

  it("can never be for more than six", async () => {
    await expect(setPeople(event, 7)).rejects.toThrow();
  });
});

describe("private events", () => {
  let secret: string;
  const add = (emails: string[], cookie = club) => post(cookie, `/events/${secret}/people`, { emails });
  beforeEach(async () => {
    secret = await makeEvent("Backstage", 9, { visibility: "private" });
  });

  it("can only be entered by the people the club adds", async () => {
    await take(student, secret).expect(404); // as if it did not exist
    await add(["student@example.com"], otherClub).expect(404);
    expect((await add(["student@example.com", "STUDENT@example.com", "nobody@example.com", "oops"]).expect(200)).body).toMatchObject([
      { status: "added" }, { email: "nobody@example.com", status: "failed" }, { status: "failed" },
    ]);
    expect((await add(["student@example.com"])).body).toMatchObject([{ status: "unchanged" }]);
    expect((await get(student, "/events")).body.map(({ name }: { name: string }) => name)).toEqual(["Star Night", "Backstage"]);
    expect((await get(await loginAs("student"), "/events")).body).toHaveLength(1);
    await scan(await codeOf(student), secret).expect(200);
  });

  it("show the pass to anyone added, whatever their role", async () => {
    const vendor = await loginAs("vendor", "vendor@example.com"); // cannot get passes on their own
    await add(["vendor@example.com"]).expect(200);
    expect((await get(vendor, "/passes/mine").expect(200)).body).toHaveLength(1);
  });

  it("can have students who never signed in", async () => {
    expect((await add(["f20260001@hyderabad.bits-pilani.ac.in"])).body).toMatchObject([{ status: "added" }]);
    const [added] = await db.select().from(users).where(eq(users.email, "f20260001@hyderabad.bits-pilani.ac.in"));
    expect(added?.googleId).toBeNull();
  });

  it("take someone off the list again", async () => {
    await add(["student@example.com"]).expect(200);
    const [person] = (await page(secret)).people;
    await remove(club, `/events/${secret}/people/${person.id}`).expect(200);
    expect((await get(student, "/passes/mine")).body).toEqual([]);
    await take(student, secret).expect(404);
  });

  it("are the only ones people are added to", async () => {
    await post(club, `/events/${event}/people`, { emails: ["student@example.com"] }).expect(409);
  });

  it("do not give their name away at another gate", async () => {
    await add(["student@example.com"]).expect(200);
    const theirs = await addEventFor(await idOf(otherClub), { name: "Theirs" });
    expect((await scan(await codeOf(student), theirs, otherClub).expect(409)).body.error).not.toContain("Backstage");
  });
});

describe("a limited number of passes", () => {
  const limit = (passLimit: number | null) => db.update(events).set({ passLimit }).where(eq(events.id, event));
  const students = (count: number) => Promise.all(Array.from({ length: count }, () => loginAs("student")));
  const left = async () => (await get(student, "/events").expect(200)).body[0].passesLeft;

  it("never gives out more, even when many ask together", async () => {
    await limit(3);
    const replies = await Promise.all((await students(10)).map((cookie) => take(cookie)));
    expect(replies.map(({ status }) => status).sort()).toEqual([...Array(3).fill(200), ...Array(7).fill(409)]);
    expect(await left()).toBe(0);
  });

  it("takes no money when they are gone", async () => {
    const paid = await makeEvent("Concert", 9, { pricePaise: 200_00, passLimit: 1 });
    const buyers = await students(2);
    for (const cookie of buyers) await post(cookie, "/wallet/coupons", { amountPaise: 500_00, requestKey: crypto.randomUUID() }).expect(200);
    const replies = await Promise.all(buyers.map((cookie) => take(cookie, paid, 200_00)));
    expect(replies.map(({ status }) => status).sort()).toEqual([200, 409]);
    const balances = await Promise.all(buyers.map(async (cookie) => (await get(cookie, "/wallet")).body.balancePaise));
    expect(balances.sort()).toEqual([300_00, 500_00]);
  });

  it("can be raised, lowered and removed by the club, and nobody loses a pass", async () => {
    const [first = "", second = "", third = "", fourth = ""] = await students(4);
    const change = (passLimit: number | null) =>
      request(app).patch(`/api/events/${event}`).set("Cookie", club)
        .send({ name: "Star Night", description: "", visibility: "public", pricePaise: 0, peoplePerPass: 1, passLimit, passesPerPerson: null, extraPhones: ["+91 00000 11111"] }).expect(200);
    await change(1);
    await take(first).expect(200);
    await take(second).expect(409);
    await change(2);
    await take(second).expect(200);
    await change(1); // below what is out already
    expect(await left()).toBe(0);
    expect((await page()).passes).toBe(2);
    await take(first).expect(409); // they keep theirs, but get no more
    await take(third).expect(409);
    await change(null);
    expect(await left()).toBeNull();
    await take(third).expect(200);
    await take(fourth).expect(200);
  });

  it("has room again when the club takes a pass away", async () => {
    await limit(1);
    await take(student).expect(200);
    const next = await loginAs("student");
    await take(next).expect(409);
    await remove(club, `/events/${event}/people/${(await page()).people[0].id}`).expect(200);
    await take(next).expect(200);
  });
});

describe("stopping passes", () => {
  const setOpen = (cookie: string, value: unknown, eventId = event) => post(cookie, `/events/${eventId}/passes-open`, { open: value });

  it("keeps new people out until the club starts again, and passes keep working", async () => {
    await take(student).expect(200);
    await setOpen(club, false).expect(200);
    expect((await get(student, "/events")).body[0]).toMatchObject({ passesOpen: false, passesLeft: null });
    const other = await loginAs("student");
    expect((await take(other).expect(409)).body.error).toContain("stopped");
    await take(student).expect(409); // no more for those who have one either
    await db.update(bookings).set({ startsAt: inHours(0.2) }).where(eq(bookings.id, bookingId));
    await scan(await codeOf(student)).expect(200);
    await setOpen(club, true).expect(200);
    await take(other).expect(200);
  });

  it("is only for the club of the event", async () => {
    await setOpen(otherClub, false).expect(404);
    await setOpen(student, false).expect(403);
    await setOpen(club, "no").expect(400);
  });
});

describe("several passes for one person", () => {
  const PRICE = 100_00;
  const setLimit = (passesPerPerson: number | null) => db.update(events).set({ passesPerPerson }).where(eq(events.id, event));
  const fill = (cookie: string) => post(cookie, "/wallet/coupons", { amountPaise: 500_00, requestKey: crypto.randomUUID() }).expect(200);
  const wallet = async () => (await get(student, "/wallet").expect(200)).body;

  it("each have their own code, and are scanned one by one", async () => {
    await take(student, event, 0, 1, 3).expect(200);
    const mine = (await get(student, "/passes/mine").expect(200)).body;
    expect(new Set(mine.map(({ code }: { code: string }) => code)).size).toBe(3);
    await scan(mine[0].code).expect(200);
    await scan(mine[0].code).expect(409);
    await scan(mine[1].code).expect(200);
    expect((await get(club, `/passes/gates/${event}`)).body).toMatchObject({ expected: 3, admitted: 2 });
    await take(student).expect(200); // and they can get more later
    expect((await get(student, "/events")).body[0]).toMatchObject({ myPasses: 4 });
  });

  it("cost the price each, and are refunded one by one", async () => {
    const paid = await makeEvent("Concert", 9, { pricePaise: PRICE });
    await fill(student);
    await take(student, paid, PRICE, 1, 3).expect(200);
    const { balancePaise, lines } = await wallet();
    expect(balancePaise).toBe(200_00);
    expect(lines.map(({ balanceAfterPaise }: { balanceAfterPaise: number }) => balanceAfterPaise)).toEqual([200_00, 300_00, 400_00, 500_00]);
    const { people, takenPaise } = await page(paid);
    expect([people.length, takenPaise]).toEqual([3, 300_00]);
    await remove(club, `/events/${paid}/people/${people[0].id}`).expect(200);
    expect((await wallet()).balancePaise).toBe(300_00);
    expect(await db.$count(passes)).toBe(2);
    await post(club, `/events/${paid}/cancel`).expect(200);
    expect((await wallet()).balancePaise).toBe(500_00);
  });

  it("are all given or none, when there is too little money or too few are left", async () => {
    const paid = await makeEvent("Concert", 9, { pricePaise: 200_00, passLimit: 2 });
    await fill(student);
    await take(student, paid, 200_00, 1, 3).expect(409); // only 2 are left
    await db.update(events).set({ passLimit: null });
    await take(student, paid, 200_00, 1, 3).expect(409); // 600 rupees
    expect(await db.$count(passes)).toBe(0);
    expect((await wallet()).balancePaise).toBe(500_00);
  });

  it("stay within the limit per person, even when asking many times at once", async () => {
    await setLimit(3);
    expect((await take(student, event, 0, 1, 4).expect(409)).body.error).toContain("at most 3 passes");
    const replies = await Promise.all(Array.from({ length: 8 }, () => take(student)));
    expect(replies.filter(({ status }) => status === 200)).toHaveLength(3);
    await take(await loginAs("student"), event, 0, 1, 3).expect(200); // it is counted for each person
    await setLimit(1); // lowered: they keep what they have
    expect((await get(student, "/passes/mine")).body).toHaveLength(3);
    await take(student).expect(409);
    await setLimit(null);
    await take(student, event, 0, 1, 5).expect(200);
  });

  it("need a sensible number", async () => {
    for (const count of [0, -1, 1.5, 101]) await take(student, event, 0, 1, count).expect(400);
    await expect(setLimit(0)).rejects.toThrow();
  });

  it("are not for private events, where the club gives one to each", async () => {
    const secret = await makeEvent("Backstage", 9, { visibility: "private" });
    for (const status of ["added", "unchanged"]) {
      expect((await post(club, `/events/${secret}/people`, { emails: ["student@example.com"] }).expect(200)).body).toMatchObject([{ status }]);
    }
    await take(student, secret).expect(409);
    expect(await db.$count(passes)).toBe(1);
  });
});
