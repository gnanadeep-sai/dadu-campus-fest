import type { Announcement } from "@fest/shared";
import { sql } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { db, pool } from "../src/db";
import { announcements, users } from "../src/db/schema";
import { addEventFor, clearEvents, idOf, loginAs, roleNamed } from "./helpers";

const get = (cookie: string, path: string) => request(app).get(`/api${path}`).set("Cookie", cookie);
const send = (cookie: string, details: object = {}) =>
  request(app).post("/api/announcements").set("Cookie", cookie).send({ eventId: null, roleIds: [], title: "Gates close at 9", text: "", rings: true, ...details });
const remove = (cookie: string, id: string) => request(app).delete(`/api/announcements/${id}`).set("Cookie", cookie);
const list = async (cookie: string, query = ""): Promise<Announcement[]> => (await get(cookie, `/announcements${query}`).expect(200)).body;
const titles = async (cookie: string) => (await list(cookie)).map(({ title }) => title);
const bell = async (cookie: string): Promise<string[]> => (await get(cookie, "/updates").expect(200)).body.updates.map(({ title }: { title: string }) => title);
const take = (cookie: string, eventId: string) =>
  request(app).post("/api/passes").set("Cookie", cookie).send({ eventId, count: 1, pricePaise: 0, people: 1, requestKey: crypto.randomUUID() }).expect(200);

let admin: string;
let club: string;
let student: string;
let vendor: string;

beforeEach(async () => {
  await clearEvents(); // also empties the announcements
  await db.delete(users);
  await db.execute(sql`truncate activity`);
  admin = await loginAs("admin", "admin@example.com");
  club = await loginAs("club", "club@example.com");
  student = await loginAs("student", "student@real.test");
  vendor = await loginAs("vendor", "vendor@example.com");
});
afterAll(async () => {
  await clearEvents();
  await pool.end();
});

describe("for the fest", () => {
  it("reaches everyone, and only admins post it", async () => {
    await send(admin, { text: "Bring your ID" }).expect(201);
    for (const cookie of [club, student, vendor]) {
      expect(await list(cookie)).toMatchObject([{ title: "Gates close at 9", text: "Bring your ID", from: "Fest team", audience: null }]);
      expect(await bell(cookie)).toEqual(["Gates close at 9"]);
      await send(cookie).expect(403);
    }
    expect(await bell(admin)).toEqual([]); // their own
    await request(app).get("/api/announcements").expect(401);
  });

  it("reaches only the chosen roles, but admins can still manage it", async () => {
    await send(admin, { roleIds: [(await roleNamed("vendor")).id] }).expect(201);
    expect(await titles(vendor)).toHaveLength(1);
    expect([await titles(student), await bell(student), await titles(club)]).toEqual([[], [], []]);
    expect(await list(admin)).toMatchObject([{ audience: "vendor" }]);
    await send(admin, { roleIds: [crypto.randomUUID()] }).expect(404);
  });

  it("stays out of the bell when the sender says so", async () => {
    await send(admin, { rings: false }).expect(201);
    expect(await titles(student)).toHaveLength(1);
    expect(await bell(student)).toEqual([]);
  });

  it("needs a title", async () => {
    await send(admin, { title: "   " }).expect(400);
  });
});

describe("for an event", () => {
  let event: string;
  beforeEach(async () => {
    event = await addEventFor(await idOf(club));
    await take(student, event);
  });

  it("reaches people with a pass and helpers, and nobody else", async () => {
    await request(app).post(`/api/events/${event}/helpers`).set("Cookie", club).send({ emails: ["vendor@example.com"] }).expect(200);
    await send(club, { eventId: event, title: "Doors open at 6" }).expect(201);
    const other = await loginAs("student");
    expect((await list(student))[0]).toMatchObject({ title: "Doors open at 6", from: "Star Night" });
    expect(await bell(student)).toEqual(["Doors open at 6"]);
    expect(await bell(vendor)).toContain("Doors open at 6");
    expect([await titles(other), await bell(other), await titles(admin)]).toEqual([[], [], []]);
    expect(await list(club, `?event=${event}`)).toMatchObject([{ audience: "People with a pass, and helpers" }]);
  });

  it("is only for the club of that event", async () => {
    const otherClub = await loginAs("club");
    await send(otherClub, { eventId: event }).expect(404);
    await send(student, { eventId: event }).expect(403);
    await send(club, { eventId: event, roleIds: [(await roleNamed("vendor")).id] }).expect(400);
  });

  it("can still explain a cancelled event", async () => {
    await request(app).post(`/api/events/${event}/cancel`).set("Cookie", club).expect(200);
    await send(club, { eventId: event, title: "Sorry, we are ill" }).expect(201);
    expect(await titles(student)).toEqual(["Sorry, we are ill"]);
  });
});

describe("removing", () => {
  it("takes it away everywhere, also from the bell, and stays in the log", async () => {
    const { id } = (await send(admin).expect(201)).body;
    await remove(student, id).expect(404);
    await remove(club, id).expect(404);
    await remove(admin, id).expect(200);
    await remove(admin, id).expect(404);
    expect([await titles(student), await bell(student), await titles(admin)]).toEqual([[], [], []]);
    const lines = (await get(admin, "/activity?actions=announcements.post,announcements.remove&outcome=done").expect(200)).body.lines;
    expect(lines.map(({ action }: { action: string }) => action)).toEqual(["announcements.remove", "announcements.post"]);
  });
});

describe("the demo admin", () => {
  it("reaches only made-up people, and cannot remove a real announcement", async () => {
    const demo = await loginAs("admin", "demo.admin@example.com");
    const { id } = (await send(admin, { title: "Real" }).expect(201)).body;
    await send(demo, { title: "Demo" }).expect(201);
    expect([await titles(student), await bell(student)]).toEqual([["Real"], ["Real"]]);
    expect(await titles(vendor)).toEqual(["Demo", "Real"]);
    expect((await list(demo)).find(({ title }) => title === "Real")?.audience).toBeNull();
    await remove(demo, id).expect(404);
    expect(await db.$count(announcements)).toBe(2);
  });
});
