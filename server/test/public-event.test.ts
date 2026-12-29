import { eq } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { db, pool } from "../src/db";
import { users } from "../src/db/schema";
import { addEventFor, clearEvents, idOf, loginAs } from "./helpers";

const open = (id: string, cookie = "") => request(app).get(`/api/public-events/${id}`).set("Cookie", cookie);

let club: string;
let clubId: string;

beforeEach(async () => {
  await clearEvents();
  await db.delete(users);
  club = await loginAs("club", "club@example.com");
  clubId = await idOf(club);
  await db.update(users).set({ phones: ["+91 00000 10001"] }).where(eq(users.id, clubId));
});
afterAll(async () => {
  await clearEvents();
  await pool.end();
});

describe("the page behind a shared link", () => {
  it("opens without signing in, but keeps the phone numbers back", async () => {
    const id = await addEventFor(clubId, { pricePaise: 50_00, passLimit: 10 });
    const { body } = await open(id).expect(200);
    expect(body).toEqual({
      id,
      name: "Star Night",
      description: null,
      visibility: "public",
      pricePaise: 50_00,
      peoplePerPass: 1,
      organiser: "club@example.com",
      phones: [],
      venue: null,
      startsAt: null,
      endsAt: null,
      cancelled: false,
      passesOpen: true,
      passesLeft: 10,
    });
  });

  it("shows the phone numbers to people who are signed in", async () => {
    const id = await addEventFor(clubId);
    expect((await open(id, await loginAs("student")).expect(200)).body.phones).toEqual(["+91 00000 10001"]);
  });

  it("answers the same for a private event as for one that does not exist", async () => {
    const hidden = await open(await addEventFor(clubId, { visibility: "private" })).expect(404);
    const missing = await open(crypto.randomUUID()).expect(404);
    expect(hidden.body).toEqual(missing.body);
    await open(await addEventFor(clubId, { visibility: "private" }), club).expect(404);
    await open("not-an-id").expect(404);
  });

  it("still says what happened after the event is cancelled", async () => {
    const id = await addEventFor(clubId);
    await request(app).post(`/api/events/${id}/cancel`).set("Cookie", club).expect(200);
    expect((await open(id).expect(200)).body.cancelled).toBe(true);
  });

  it("opens nothing else: the other event addresses still need a login", async () => {
    const id = await addEventFor(clubId);
    await request(app).get("/api/events").expect(401);
    await request(app).get(`/api/events/${id}`).expect(401);
    await request(app).post("/api/passes").send({ eventId: id }).expect(401);
  });
});
