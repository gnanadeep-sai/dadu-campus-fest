import { GATE_QR_PREFIX } from "@fest/shared";
import { eq, isNotNull, sql } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { db, pool } from "../src/db";
import { attendeePasses, gateScans, roles, users } from "../src/db/schema";
import { readMoment } from "../src/modules/main-gate/entry-times";
import { removePeople } from "../src/modules/roles/members";
import { idOf, loginAs, roleNamed } from "./helpers";

const inHours = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();
const get = (cookie: string, path: string) => request(app).get(`/api${path}`).set("Cookie", cookie);
const post = (cookie: string, path: string, body: object = {}) => request(app).post(`/api${path}`).set("Cookie", cookie).send(body);
const scan = (direction: "in" | "out", cookie = admin, qr = code) => post(cookie, "/main-gate", { code: qr, direction });
const setTimes = async (earliest: string | null, latest: string | null, cookie = admin) =>
  request(app).patch(`/api/members/${await idOf(attendee)}/entry-times`).set("Cookie", cookie).send({ earliest, latest });
const upload = async (csv: string) => (await post(admin, "/roles/import", { csv }).expect(200)).body as { line: number; status: string; message: string }[];
const timesOf = async (search: string) => (await get(admin, `/members?search=${search}`).expect(200)).body.members[0].entryTimes;
const scansSaved = () => db.$count(gateScans);

let admin: string;
let attendee: string;
let code: string;

beforeEach(async () => {
  await db.execute(sql`truncate gate_scans, attendee_passes`);
  await db.delete(users);
  await db.update(roles).set({ canCheckInGuests: false }).where(eq(roles.name, "vendor"));
  admin = await loginAs("admin", "admin@example.com");
  attendee = await loginAs("attendee", "meera@example.com");
  code = (await get(attendee, "/main-gate/pass").expect(200)).body.code;
});
afterAll(() => pool.end());

describe("the QR of an attendee", () => {
  it("stays the same, and only attendees have one", async () => {
    expect((await get(attendee, "/main-gate/pass")).body).toEqual({ code, earliest: null, latest: null, isInside: false, lastScanAt: null });
    const other = await loginAs("attendee");
    expect((await get(other, "/main-gate/pass")).body.code).not.toBe(code);
    await get(await loginAs("student"), "/main-gate/pass").expect(403);
    await request(app).get("/api/main-gate/pass").expect(401);
  });

  it("goes in, out and in again, and every scan is kept", async () => {
    expect((await scan("in", admin, GATE_QR_PREFIX + code).expect(200)).body).toMatchObject({ name: "meera@example.com", direction: "in", guest: null });
    expect((await get(attendee, "/main-gate/pass")).body.isInside).toBe(true);
    expect((await scan("in").expect(409)).body.error).toBe("Exit not scanned");
    await scan("out").expect(200);
    expect((await scan("out").expect(409)).body.error).toBe("Entry not scanned");
    await scan("in").expect(200);
    const history = (await get(admin, "/main-gate/history/attendees").expect(200)).body;
    expect(history).toMatchObject({ total: 3, page: 1 });
    expect(history.lines[0]).toMatchObject({ name: "meera@example.com", by: "admin@example.com" });
    expect(history.lines.map(({ direction }: { direction: string }) => direction)).toEqual(["in", "out", "in"]);
    expect(await scansSaved()).toBe(3);
  });

  it("lets in one person when a copied QR is scanned several times at once", async () => {
    const replies = await Promise.all([1, 2, 3, 4, 5].map(() => scan("in")));
    expect(replies.map(({ status }) => status).sort()).toEqual([200, 409, 409, 409, 409]);
    expect(await scansSaved()).toBe(1);
  });

  it("needs the permission to scan, and a QR for the main gate", async () => {
    const guard = await loginAs("vendor");
    await scan("in", guard).expect(403);
    await scan("in", attendee).expect(403);
    await db.update(roles).set({ canCheckInGuests: true }).where(eq(roles.name, "vendor"));
    await scan("in", guard).expect(200);
    await scan("in", admin, `FESTPASS:${code}`).expect(400);
    await scan("in", admin, "222222222222").expect(404);
    await post(admin, "/main-gate", { code, direction: "sideways" }).expect(400);
    // Both sides of the scan keep their account, so the history keeps the names.
    const results = await removePeople([await idOf(guard), await idOf(attendee)], false);
    expect(results.map(({ status }) => status)).toEqual(["removed", "removed"]);
    expect(await db.$count(users, isNotNull(users.removedAt))).toBe(2);
  });

  it("is all that the security role can do", async () => {
    const guard = await loginAs("security");
    const { permissions } = (await get(guard, "/auth/me").expect(200)).body;
    expect(Object.keys(permissions).filter((name) => permissions[name])).toEqual(["canCheckInGuests"]);
    await scan("in", guard).expect(200);
    await scan("out", guard).expect(200);
    for (const path of ["/guests/waiting", "/members", "/roles", "/dashboard", "/wallet"]) await get(guard, path).expect(403);
  });

  it("shows the history only with its own permission", async () => {
    const guard = await loginAs("security");
    await scan("in", guard).expect(200);
    for (const list of ["attendees", "guests"]) await get(guard, `/main-gate/history/${list}`).expect(403);
    await db.update(roles).set({ canSeeGateHistory: true }).where(eq(roles.name, "security"));
    for (const list of ["attendees", "guests"]) await get(guard, `/main-gate/history/${list}`).expect(200);
    await db.update(roles).set({ canSeeGateHistory: false }).where(eq(roles.name, "security"));
  });

  it("says only that an invalid QR is not allowed", async () => {
    for (const qr of ["hello", "FESTPAY:1234", "FESTGATE:222222222222"]) {
      expect((await scan("in", admin, qr)).body).toEqual({ error: "NOT ALLOWED" });
    }
  });

  it("splits a long history into pages", async () => {
    const by = await idOf(admin);
    const userId = await idOf(attendee);
    await db.insert(gateScans).values(Array.from({ length: 60 }, (_, i) => ({ userId, scannedBy: by, direction: i % 2 ? ("out" as const) : ("in" as const), scannedAt: new Date(Date.now() - i * 60_000) })));
    expect((await get(admin, "/main-gate/history/attendees")).body).toMatchObject({ page: 1, pages: 2, total: 60 });
    expect((await get(admin, "/main-gate/history/attendees?page=2")).body.lines).toHaveLength(10);
  });

  it("lets someone who is no longer an attendee leave, but not come back", async () => {
    await scan("in").expect(200);
    await db.update(users).set({ roleId: (await roleNamed("vendor")).id }).where(eq(users.email, "meera@example.com"));
    await scan("out").expect(200);
    expect((await scan("in").expect(409)).body.error).toContain("no longer an attendee");
  });

  it("shows the demo admin only made-up people", async () => {
    const real = await loginAs("attendee", "real@people.example.org");
    const theirs = (await get(real, "/main-gate/pass")).body.code;
    const demoAdmin = await loginAs("admin", "demo.admin@example.com");
    await scan("in", demoAdmin, theirs).expect(404);
    await scan("in", admin, theirs).expect(200);
    expect((await get(demoAdmin, "/main-gate/history/attendees")).body).toMatchObject({ total: 0, lines: [] });
  });
});

describe("entry times", () => {
  it("lets people in only between them, and out at any time", async () => {
    await setTimes(inHours(1), inHours(5)).then(({ status }) => expect(status).toBe(200));
    expect((await scan("in").expect(409)).body.error).toContain("can enter only from");
    await setTimes(inHours(-2), inHours(1));
    await scan("in").expect(200);
    await setTimes(inHours(-2), inHours(-1));
    await scan("out").expect(200);
    expect((await scan("in").expect(409)).body.error).toContain("could enter only until");
    await setTimes(null, null);
    await scan("in").expect(200);
    expect(await scansSaved()).toBe(3);
  });

  it("must be in order, are set only by admins and only for attendees", async () => {
    expect((await setTimes(inHours(5), inHours(1))).status).toBe(400);
    expect((await setTimes(null, null, attendee)).status).toBe(403);
    const vendor = await idOf(await loginAs("vendor"));
    await request(app).patch(`/api/members/${vendor}/entry-times`).set("Cookie", admin).send({ earliest: null, latest: null }).expect(404);
    await expect(db.update(attendeePasses).set({ earliestEntry: new Date(inHours(2)), latestEntry: new Date(inHours(1)) })).rejects.toThrow();
  });

  it("come from the CSV, for new and existing attendees", async () => {
    const results = await upload(
      "mail,role,earliest check-in,latest check-in\nnew@example.com,attendee,2026-12-30 09:00,2026-12-30 18:30\nmeera@example.com,attendee,30/12/2026 9:00 AM,\nshop@example.com,vendor,,\nplain@example.com,attendee",
    );
    expect(results.map(({ status }) => status)).toEqual(["added", "moved", "added", "added"]);
    expect(await timesOf("new@")).toEqual({ earliest: "2026-12-30T03:30:00.000Z", latest: "2026-12-30T13:00:00.000Z" });
    expect(await timesOf("meera")).toEqual({ earliest: "2026-12-30T03:30:00.000Z", latest: null });
    expect(await timesOf("plain")).toEqual({ earliest: null, latest: null });
    expect(await timesOf("shop")).toBeNull();
    // The QR they already had still works, and a file without times changes nothing.
    expect((await get(attendee, "/main-gate/pass")).body.code).toBe(code);
    expect((await upload("meera@example.com,attendee,,\nnew@example.com,attendee")).map(({ status }) => status)).toEqual(["unchanged", "unchanged"]);
    expect((await timesOf("meera")).earliest).not.toBeNull();
    // Someone who becomes an attendee gets their times in the same step.
    expect((await upload("shop@example.com,attendee,2026-12-30 09:00,"))[0]?.message).toBe("Moved from vendor to attendee");
    expect((await timesOf("shop")).earliest).not.toBeNull();
  });

  it("refuses wrong lines, and leaves the others alone", async () => {
    const results = await upload(
      ["a@example.com,attendee,tomorrow,", "b@example.com,attendee,2026-02-31 09:00,", "c@example.com,attendee,2026-12-30 18:00,2026-12-30 09:00", "d@example.com,vendor,2026-12-30 09:00,", "e@example.com,attendee,2026-12-30 09:00,", "E@example.com,attendee,2026-12-30 10:00,", "f@example.com,attendee,2026-12-30 09:00,,x", "ok@example.com,attendee,2026-12-30 09:00,"].join("\n"),
    );
    expect(results.map(({ status }) => status)).toEqual([...Array(7).fill("failed"), "added"]);
  });
});

it("reads the ways people and spreadsheets write a time", () => {
  const nine = "2026-12-05T03:30:00.000Z";
  for (const text of ["2026-12-05 09:00", "2026-12-5 9:00", "2026-12-05T09:00", "05-12-2026 09:00", "5/12/2026 9:00 AM", "05.12.2026 09:00:00"]) expect(readMoment(text)?.toISOString()).toBe(nine);
  expect(readMoment("5/12/2026 12:15 am")?.toISOString()).toBe("2026-12-04T18:45:00.000Z");
  expect(readMoment("5/12/2026 12:15 pm")?.toISOString()).toBe("2026-12-05T06:45:00.000Z");
  for (const text of ["", "2026-12-05", "09:00", "12/30/2026 09:00", "2026-12-05 25:00", "2026-12-05 09:60", "2026-12-05 13:00 pm"]) expect(readMoment(text)).toBeNull();
});
