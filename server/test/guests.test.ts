import { GATE_QR_PREFIX } from "@fest/shared";
import { eq, isNotNull } from "drizzle-orm";
import request from "supertest";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { app } from "../src/app";
import { db, pool } from "../src/db";
import { bookings, events, guests, roles, users, venues } from "../src/db/schema";
import { env } from "../src/env";
import { guestEmail } from "../src/modules/guests/email";
import { removePeople } from "../src/modules/roles/members";
import { addEventFor, clearEvents, idOf, loginAs } from "./helpers";

const inHours = (hours: number) => new Date(Date.now() + hours * 3_600_000);
const get = (cookie: string, path: string) => request(app).get(`/api${path}`).set("Cookie", cookie);
const post = (cookie: string, path: string, body: object = {}) => request(app).post(`/api${path}`).set("Cookie", cookie).send(body);
const change = (id: string, details: object, cookie = club) => request(app).patch(`/api/events/${event}/guests/${id}`).set("Cookie", cookie).send(details);
const remove = (id: string, cookie = club) => request(app).delete(`/api/events/${event}/guests/${id}`).set("Cookie", cookie);
const tara = { name: "Tara Whitfield", reason: "Judges the finals", workLink: "behance.net/tara", requirements: "A projector", email: "tara@guests.example.org" };
const ask = (details: object = {}, cookie = club, eventId = event) => post(cookie, `/events/${eventId}/guests`, { ...tara, ...details });
const waiting = async (cookie = admin) => (await get(cookie, "/guests/waiting").expect(200)).body.guests;
const decided = async (cookie = admin) => (await get(cookie, "/guests/decided").expect(200)).body.guests;
const approve = ({ id, askedAt }: { id: string; askedAt: string }, cookie = admin) => post(cookie, `/guests/${id}/approve`, { askedAt });
const reject = ({ id, askedAt }: { id: string; askedAt: string }, reason = "No budget") => post(admin, `/guests/${id}/reject`, { askedAt, reason });
const openPass = (code: string) => request(app).post("/api/guest-pass/open").send({ code });
const scan = (code: string, cookie = admin) => post(cookie, "/main-gate", { code, direction: "in" });
async function approved(): Promise<{ id: string; code: string }> {
  await ask().expect(201);
  await approve((await waiting())[0]).expect(200);
  return (await decided())[0];
}

let club: string;
let otherClub: string;
let admin: string;
let event: string;

async function giveRoom(startsIn = 5) {
  const [hall] = await db.insert(venues).values({ name: "Hall", capacity: 100 }).returning();
  const by = await idOf(admin);
  await db.insert(bookings).values({
    eventId: event, venueId: hall?.id ?? "", requestedBy: await idOf(club), purpose: "Star Night", headcount: 5,
    startsAt: inHours(startsIn), endsAt: inHours(startsIn + 1), status: "approved", decidedBy: by, decidedAt: new Date(),
  });
}

beforeEach(async () => {
  await clearEvents();
  await db.delete(users);
  await db.delete(venues);
  club = await loginAs("club", "club@example.com");
  otherClub = await loginAs("club", "other@example.com");
  admin = await loginAs("admin", "admin@example.com");
  await db.update(users).set({ phones: ["+91 00000 11111"] }).where(eq(users.email, "club@example.com"));
  event = await addEventFor(await idOf(club));
});
afterEach(() => {
  vi.unstubAllGlobals();
  Object.assign(env, { BREVO_API_KEY: undefined, EMAIL_FROM: undefined });
});
afterAll(async () => {
  await clearEvents();
  await db.update(roles).set({ canCheckInGuests: false }).where(eq(roles.name, "vendor"));
  await pool.end();
});

describe("asking for a guest", () => {
  it("sends the request to the admins", async () => {
    await ask().expect(201);
    expect(await waiting()).toMatchObject([
      { name: "Tara Whitfield", reason: "Judges the finals", workLink: "https://behance.net/tara", requirements: "A projector", event: "Star Night", club: "club@example.com", phones: ["+91 00000 11111"], room: null, status: "waiting", code: null },
    ]);
    expect((await get(club, `/events/${event}`)).body).toMatchObject({ guestCount: 1, guests: [{ status: "waiting", emailed: false }] });
  });

  it("needs a name, a reason and an email, but no link or requirements", async () => {
    for (const wrong of [{ name: " " }, { reason: "" }, { email: "tara" }, { workLink: "javascript:alert(1)" }, { workLink: "my portfolio" }, { workLink: "nothing" }]) {
      await ask(wrong).expect(400);
    }
    await ask({ workLink: "", requirements: "" }).expect(201);
  });

  it("is only for the club of the event, in every way", async () => {
    await ask().expect(201);
    const [{ id }] = await waiting();
    await ask({ email: "b@guests.example.org" }, otherClub).expect(404);
    await change(id, tara, otherClub).expect(404);
    await remove(id, otherClub).expect(404);
    const theirs = await addEventFor(await idOf(otherClub));
    await request(app).delete(`/api/events/${theirs}/guests/${id}`).set("Cookie", otherClub).expect(404);
    expect(await waiting()).toHaveLength(1);
  });

  it("takes each email once per event, whatever its capitals", async () => {
    await ask().expect(201);
    await ask({ email: "TARA@guests.example.org" }).expect(409);
  });
});

describe("deciding", () => {
  it("is only for admins", async () => {
    await ask().expect(201);
    const [guest] = await waiting();
    for (const cookie of [club, await loginAs("coordinator"), await loginAs("student")]) {
      await get(cookie, "/guests/waiting").expect(403);
      await approve(guest, cookie).expect(403);
    }
    await request(app).get("/api/guests/waiting").expect(401);
  });

  it("happens once, even when two admins press together", async () => {
    await ask().expect(201);
    const [guest] = await waiting();
    const replies = await Promise.all([approve(guest), reject(guest), approve(guest)]);
    expect(replies.map(({ status }) => status).sort()).toEqual([200, 409, 409]);
  });

  it("needs a reason for a no, which the club sees and can answer with a changed request", async () => {
    await ask().expect(201);
    const [guest] = await waiting();
    await reject(guest, "").expect(400);
    await reject(guest).expect(200);
    expect((await get(club, `/events/${event}`)).body.guests[0]).toMatchObject({ status: "rejected", rejectionReason: "No budget" });
    await change(guest.id, { ...tara, reason: "Pays for the trip" }).expect(200);
    expect(await waiting()).toMatchObject([{ reason: "Pays for the trip", rejectionReason: null }]);
  });

  it("never approves something the club changed after the admin looked", async () => {
    await ask().expect(201);
    const [seen] = await waiting();
    await change(seen.id, { ...tara, email: "someone.else@guests.example.org" }).expect(200);
    expect((await approve(seen).expect(409)).body.error).toContain("just changed");
    await approve((await waiting())[0]).expect(200);
  });

  it("keeps an approved request as it is", async () => {
    const { id } = await approved();
    await change(id, { ...tara, email: "someone.else@guests.example.org" }).expect(409);
  });

  it("leaves out events that are cancelled or over", async () => {
    await ask().expect(201);
    const [guest] = await waiting();
    await db.update(events).set({ cancelledAt: new Date() });
    expect(await waiting()).toHaveLength(0);
    await approve(guest).expect(409);
    await db.update(events).set({ cancelledAt: null });
    await giveRoom(-3);
    expect(await waiting()).toHaveLength(0);
  });
});

describe("the demo accounts", () => {
  const demo = async (role: string) => (await request(app).post("/api/auth/demo").send({ role }).expect(200)).headers["set-cookie"]?.[0]?.split(";")[0] ?? "";

  it("never reach a real guest", async () => {
    await ask().expect(201);
    const [real] = await waiting();
    const demoAdmin = await demo("admin");
    expect(await waiting(demoAdmin)).toHaveLength(0);
    await approve(real, demoAdmin).expect(404);
    await approve(real).expect(200);
    const [{ code }] = await decided();
    expect(await decided(demoAdmin)).toHaveLength(0);
    await post(demoAdmin, `/guests/${real.id}/email`).expect(404);
    await scan(code, demoAdmin).expect(404);
    await scan(code).expect(200);
    expect((await get(demoAdmin, "/main-gate/history/guests")).body).toMatchObject({ total: 0, lines: [] });

    const demoClub = await demo("club");
    const theirs = await addEventFor(await idOf(demoClub));
    await ask({}, demoClub, theirs).expect(409);
    await ask({ email: "tara@example.com" }, demoClub, theirs).expect(201);
    expect(await waiting(demoAdmin)).toHaveLength(1);
  });
});

describe("the pass", () => {
  it("shows the guest only their name, event, club, contact and room", async () => {
    const { code } = await approved();
    expect((await openPass(code).expect(200)).body).toEqual({
      name: "Tara Whitfield", event: "Star Night", club: "club@example.com", phones: ["+91 00000 11111"], room: null, cancelled: false, revoked: false, code, arrivedAt: null,
    });
    await giveRoom();
    expect((await openPass(code)).body.room).toBe("Hall");
    await openPass("ABCDEFGHJKMN").expect(404);
    await openPass("x").expect(404);
  });

  it("is not shown to the club, and stops working when the club removes the guest", async () => {
    const { id, code } = await approved();
    expect(JSON.stringify((await get(club, `/events/${event}`)).body)).not.toContain(code);
    await remove(id).expect(200);
    await openPass(code).expect(404);
    await scan(code).expect(404);
  });
});

describe("the main gate", () => {
  it("needs its own permission, which an admin can give to any role", async () => {
    const { code } = await approved();
    const guard = await loginAs("vendor");
    await scan(code, guard).expect(403);
    await scan(code, club).expect(403);
    await db.update(roles).set({ canCheckInGuests: true }).where(eq(roles.name, "vendor"));
    await scan(code, guard).expect(200);
    await get(guard, "/guests/waiting").expect(403);
    // Whoever let people in keeps their account, so the history keeps the name.
    const [result] = await removePeople([await idOf(guard)], false);
    expect(result?.status).toBe("removed");
    expect(await db.select().from(users).where(isNotNull(users.removedAt))).toHaveLength(1);
  });

  it("lets each guest in once, also before there is a room", async () => {
    const { id, code } = await approved();
    const replies = await Promise.all([1, 2, 3, 4].map(() => scan(GATE_QR_PREFIX + code)));
    expect(replies.map(({ status }) => status).sort()).toEqual([200, 409, 409, 409]);
    expect(replies.find(({ status }) => status === 200)?.body).toMatchObject({ name: "Tara Whitfield", guest: { club: "club@example.com", phones: ["+91 00000 11111"], room: null } });
    expect(replies.find(({ status }) => status === 409)?.body.error).toContain("Already used by Tara Whitfield");
    expect((await get(admin, "/main-gate/history/guests")).body).toMatchObject({ total: 1, lines: [{ name: "Tara Whitfield", direction: "in", guest: { club: "club@example.com" }, by: "admin@example.com" }] });
    expect((await post(admin, "/main-gate", { code, direction: "out" }).expect(409)).body.error).toContain("can just leave");
    expect((await get(club, `/events/${event}`)).body.guests[0].arrivedAt).not.toBeNull();
    await remove(id).expect(409);
  });

  it("refuses guests of cancelled and finished events, and QRs of other kinds", async () => {
    const { code } = await approved();
    await scan(`FESTPASS:${code}`).expect(400);
    await db.update(events).set({ cancelledAt: new Date() });
    expect((await scan(code).expect(409)).body.error).toContain("cancelled");
    expect((await openPass(code)).body.cancelled).toBe(true);
    await db.update(events).set({ cancelledAt: null });
    await giveRoom(-3);
    await scan(code).expect(409);
  });
});

describe("revoking a QR", () => {
  const revoke = (id: string, cookie = admin, reason = "Not coming any more") => post(cookie, `/guests/${id}/revoke`, { reason });

  it("stops it at the main gate and on the guest's own page, and tells the club why", async () => {
    const { id, code } = await approved();
    await revoke(id).expect(200);
    const refusal = await scan(code).expect(409);
    expect(refusal.body.error).toContain("The QR of Tara Whitfield was revoked");
    expect((await openPass(code).expect(200)).body.revoked).toBe(true);
    expect((await get(club, `/events/${event}`)).body.guests).toMatchObject([{ status: "revoked", rejectionReason: "Not coming any more", arrivedAt: null }]);
    const [update] = (await get(club, "/updates").expect(200)).body.updates;
    expect(update).toMatchObject({ title: "A guest's QR was revoked for Star Night" });
    expect(update.text).toContain("Not coming any more");
    await post(admin, `/guests/${id}/email`).expect(404);
    await revoke(id).expect(409);
  });

  it("is only for admins, needs a reason, and only works on approved guests", async () => {
    await ask().expect(201);
    const [guest] = await waiting();
    await revoke(guest.id).expect(409);
    await approve(guest).expect(200);
    for (const cookie of [club, otherClub, await loginAs("security")]) await revoke(guest.id, cookie).expect(403);
    await revoke(guest.id, admin, "").expect(400);
    await revoke(crypto.randomUUID()).expect(404);
  });

  it("is too late once they arrived, also at the same moment", async () => {
    const { id, code } = await approved();
    const [scanned, revoked] = await Promise.all([scan(code), revoke(id)]);
    expect([[200, 409], [409, 200]]).toContainEqual([scanned.status, revoked.status]);
    await db.delete(guests);
    const second = await approved();
    await scan(second.code).expect(200);
    await revoke(second.id).expect(409);
  });

  it("lets the club ask again, with a new QR", async () => {
    const { id, code } = await approved();
    await revoke(id).expect(200);
    await change(id, tara).expect(200);
    await approve((await waiting())[0]).expect(200);
    const [again] = await decided();
    expect(again.code).not.toBe(code);
    await openPass(code).expect(404);
    await scan(again.code).expect(200);
  });
});

describe("the email", () => {
  const turnOn = (reply: () => Promise<Response>) => {
    Object.assign(env, { BREVO_API_KEY: "test-key", EMAIL_FROM: "fest@example.com" });
    const sent = vi.fn((_url: string, _options: { body: string }) => reply());
    vi.stubGlobal("fetch", sent);
    return sent;
  };
  const fine = () => Promise.resolve(new Response("{}", { status: 201 }));

  it("carries the QR and only what the guest should know", async () => {
    const sent = turnOn(fine);
    await ask().expect(201);
    expect((await approve((await waiting())[0]).expect(200)).body).toEqual({ emailProblem: null });
    expect(sent).toHaveBeenCalledTimes(1);
    const mail = JSON.parse(sent.mock.calls[0]?.[1].body ?? "");
    const [{ code, emailed }] = await decided();
    expect(emailed).toBe(true);
    expect(mail.to).toEqual([{ email: "tara@guests.example.org", name: "Tara Whitfield" }]);
    expect(mail.textContent).toContain(`/guest#${code}`);
    expect(mail.textContent).toContain("Room: To be announced");
    expect(mail.textContent + mail.htmlContent).not.toMatch(/Judges the finals|projector|behance/);
    expect(Buffer.from(mail.attachment[0].content, "base64").subarray(1, 4).toString()).toBe("PNG");
  });

  it("can be sent again when it failed, and the approval stays", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    turnOn(() => Promise.reject(new Error("offline")));
    await ask().expect(201);
    expect((await approve((await waiting())[0]).expect(200)).body.emailProblem).toContain("could not be sent");
    const [{ id, emailed }] = await decided();
    expect(emailed).toBe(false);
    turnOn(fine);
    expect((await post(admin, `/guests/${id}/email`).expect(200)).body.emailProblem).toBeNull();
    expect((await decided())[0].emailed).toBe(true);
  });

  it("is never sent to a made-up address, and says when emails are not set up", async () => {
    await ask({ email: "real@guests.example.org" }).expect(201);
    expect((await approve((await waiting())[0])).body.emailProblem).toContain("not set up");
    const sent = turnOn(fine);
    await ask({ email: "tara@example.com" }).expect(201);
    expect((await approve((await waiting())[0])).body.emailProblem).toContain("made-up");
    expect(sent).not.toHaveBeenCalled();
  });

  it("cannot be made to carry someone's own HTML", async () => {
    const { html } = await guestEmail({ name: "<img src=x>", email: "a@b.co", event: "<b>Big</b>", club: "A & B", phones: [], room: null, code: "ABCDEFGHJKMN" });
    expect(html).not.toMatch(/<img|<b>Big/);
    expect(html).toContain("A &amp; B");
  });
});

it("keeps the numbers on the dashboard right", async () => {
  const { code } = await approved();
  await ask({ email: "b@guests.example.org" }).expect(201);
  await scan(code).expect(200);
  expect((await get(admin, "/dashboard")).body.guests).toEqual({ waiting: 1, approved: 1, arrived: 1, attendeesInside: 0 });
  expect(await db.$count(guests)).toBe(2);
});
