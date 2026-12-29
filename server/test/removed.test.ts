import { eq, sql } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { db, pool } from "../src/db";
import { attendeePasses, bookings, events, passes, stalls, users, venues, wallets } from "../src/db/schema";
import { addEventFor, clearEvents, idOf, loginAs, roleNamed } from "./helpers";

const HOUR = 60 * 60 * 1000;
let admin: string;
let buyer: string;
let buyerId: string;

const post = (cookie: string, path: string, body: object = {}) => request(app).post(`/api${path}`).set("Cookie", cookie).send(body);
const get = (cookie: string, path: string) => request(app).get(`/api${path}`).set("Cookie", cookie);
const remove = async (...userIds: string[]) => (await post(admin, "/members/remove", { userIds }).expect(200)).body;
const upload = async (...lines: string[]) => (await post(admin, "/roles/import", { csv: `mail,role\n${lines.join("\n")}` }).expect(200)).body;
const rowOf = async (id: string) => (await db.select().from(users).where(eq(users.id, id)))[0];

beforeEach(async () => {
  await clearEvents();
  await db.execute(sql`truncate gate_scans, attendee_passes`);
  await db.delete(wallets);
  await db.delete(users);
  await db.delete(venues);
  await db.execute(sql`truncate activity`);
  admin = await loginAs("admin", "admin@example.com");
  buyer = await loginAs("attendee", "buyer@example.com");
  buyerId = await idOf(buyer);
  await db.insert(wallets).values({ userId: buyerId, balancePaise: 5000 });
});
afterAll(async () => {
  await clearEvents();
  await db.execute(sql`truncate gate_scans, attendee_passes`);
  await db.delete(wallets);
  await pool.end();
});

describe("someone with a history", () => {
  it("is removed, loses access and stays in the database", async () => {
    expect(await remove(buyerId)).toEqual([{ email: "buyer@example.com", status: "removed", message: "Removed" }]);
    await get(buyer, "/wallet").expect(401);
    expect((await get(admin, "/members")).body.total).toBe(1);
    const roles = (await get(admin, "/roles")).body as { name: string; memberCount: number }[];
    expect(roles.find(({ name }) => name === "attendee")?.memberCount).toBe(0);
    expect((await rowOf(buyerId))?.removedAt).not.toBeNull();
    expect(await remove(buyerId)).toEqual([]);
  });

  it("cannot be changed while removed", async () => {
    await remove(buyerId);
    const vendor = await roleNamed("vendor");
    expect((await post(admin, "/members/change-role", { roleId: vendor.id, userIds: [buyerId] })).body).toEqual([]);
    await request(app).patch(`/api/members/${buyerId}/name`).set("Cookie", admin).send({ displayName: "New Name" }).expect(404);
    await request(app).patch(`/api/members/${buyerId}/entry-times`).set("Cookie", admin).send({ earliest: null, latest: null }).expect(404);
  });

  it("comes back as the same person, with the role in the file", async () => {
    await remove(buyerId);
    const [result] = await upload("Buyer@Example.com,vendor");
    expect(result).toMatchObject({ status: "returned", message: "Brought back as vendor", person: { id: buyerId, name: "buyer@example.com" } });
    expect(await rowOf(buyerId)).toMatchObject({ removedAt: null, roleId: (await roleNamed("vendor")).id });
    expect((await db.select().from(wallets).where(eq(wallets.userId, buyerId)))[0]?.balancePaise).toBe(5000);
    // Their old session is not revived.
    await get(buyer, "/auth/me").expect(200, "null");
    const { lines } = (await get(admin, "/activity?actions=people.return")).body;
    expect(lines).toHaveLength(1);
  });

  it("can be removed again without touching the others in the file", async () => {
    await remove(buyerId);
    const results = await upload("buyer@example.com,attendee", "new@example.com,vendor");
    expect(results.map(({ status }: { status: string }) => status)).toEqual(["returned", "added"]);
    expect(await remove(results[0].person.id)).toMatchObject([{ status: "removed" }]);
    expect((await get(admin, "/members")).body.total).toBe(2);
  });
});

describe("what they leave behind", () => {
  it("stops their unused pass at the door, and shows (removed) in the list of the club", async () => {
    const club = await loginAs("club", "club@example.com");
    const clubId = await idOf(club);
    const eventId = await addEventFor(clubId);
    const [venue] = await db.insert(venues).values({ name: "Main Hall", capacity: 100 }).returning();
    await db.insert(bookings).values({
      eventId, venueId: venue?.id ?? "", requestedBy: clubId, purpose: "Star Night", headcount: 5, status: "approved", decidedBy: await idOf(admin), decidedAt: new Date(),
      startsAt: new Date(Date.now() + HOUR), endsAt: new Date(Date.now() + 2 * HOUR),
    });
    await post(buyer, "/passes", { eventId, pricePaise: 0, people: 1, count: 1, requestKey: crypto.randomUUID() }).expect(200);
    const [pass] = await db.select().from(passes);
    if (!pass) throw new Error("No pass was given");
    await remove(buyerId);
    const refused = await post(club, "/passes/check-in", { eventId, code: pass.code });
    expect(refused.status).toBe(409);
    expect(refused.body.error).toContain("can no longer enter");
    expect((await get(club, `/events/${eventId}`)).body.people[0].name).toBe("buyer@example.com (removed)");
    await upload("buyer@example.com,attendee");
    await post(club, "/passes/check-in", { eventId, code: pass.code }).expect(200);
  });

  it("lets a removed attendee leave by the main gate, but not enter", async () => {
    const guard = await loginAs("security", "guard@example.com");
    await get(buyer, "/main-gate/pass");
    const [pass] = await db.insert(attendeePasses).values({ userId: buyerId, code: "x".repeat(32), isInside: true })
      .onConflictDoUpdate({ target: attendeePasses.userId, set: { isInside: true } }).returning();
    await remove(buyerId);
    await post(guard, "/main-gate", { code: pass?.code, direction: "out" }).expect(200);
    await post(guard, "/main-gate", { code: pass?.code, direction: "in" }).expect(409);
  });

  it("closes a stall", async () => {
    const vendor = await loginAs("vendor", "stall@example.com");
    const vendorId = await idOf(vendor);
    await db.insert(stalls).values({ userId: vendorId, code: "1234" });
    await db.insert(wallets).values({ userId: vendorId });
    expect((await get(buyer, "/wallet/stalls")).body).toHaveLength(1);
    await remove(vendorId);
    expect((await get(buyer, "/wallet/stalls")).body).toEqual([]);
    await get(buyer, "/wallet/stalls/1234").expect(404);
  });
});

describe("a club", () => {
  it("cannot be removed while an event is ahead, only after cancelling it", async () => {
    const clubId = await idOf(await loginAs("club", "club@example.com"));
    const eventId = await addEventFor(clubId, { name: "Star Night" });
    expect(await remove(clubId)).toMatchObject([{ status: "failed", message: expect.stringContaining("Star Night") }]);
    await db.update(events).set({ cancelledAt: new Date() }).where(eq(events.id, eventId));
    expect(await remove(clubId)).toMatchObject([{ status: "removed" }]);
  });
});

it("does not let removed people keep an unused role from being deleted", async () => {
  const role = (await post(admin, "/roles", { name: "crew" }).expect(201)).body;
  await post(admin, "/members/change-role", { roleId: role.id, userIds: [buyerId] }).expect(200);
  await remove(buyerId);
  await request(app).delete(`/api/roles/${role.id}`).set("Cookie", admin).expect(200);
});
