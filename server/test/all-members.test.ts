import { type AddMemberResult, MAX_PEOPLE, type Member } from "@fest/shared";
import { eq, inArray } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { db, pool } from "../src/db";
import { roles, users } from "../src/db/schema";
import { loginAs, roleNamed } from "./helpers";

const BITS = "@hyderabad.bits-pilani.ac.in";
const EXTRA_ROLES = ["Volunteer", "band"];
let admin: string;

async function cleanUp() {
  await db.delete(users);
  await db.delete(roles).where(inArray(roles.name, EXTRA_ROLES));
}

beforeEach(async () => {
  await cleanUp();
  await db.insert(roles).values(EXTRA_ROLES.map((name) => ({ name })));
  admin = await loginAs("admin", "admin@example.com");
});
// The next test file may use the same database, so leave nothing behind.
afterAll(async () => {
  await cleanUp();
  await pool.end();
});

async function person(role: string, email: string, displayName?: string) {
  const [user] = await db
    .insert(users)
    .values({ email, displayName, roleId: (await roleNamed(role)).id })
    .returning();
  if (!user) throw new Error("User was not created");
  return user.id;
}
const list = async (query: Record<string, string | number> = {}) =>
  (await request(app).get("/api/members").query(query).set("Cookie", admin).expect(200)).body;
const emails = (body: { members: Member[] }) => body.members.map((m) => m.email);
const post = (action: string, body: object, cookie = admin) =>
  request(app).post(`/api/members/${action}`).set("Cookie", cookie).send(body);
const statuses = (body: AddMemberResult[]) => Object.fromEntries(body.map((r) => [r.email, r.status]));

async function roleOf(id: string) {
  const [row] = await db
    .select({ name: roles.name })
    .from(users)
    .innerJoin(roles, eq(roles.id, users.roleId))
    .where(eq(users.id, id));
  return row?.name;
}

it("refuses people who may not manage users", async () => {
  const id = await person("vendor", "v@example.com");
  const club = await loginAs("club");
  await request(app).get("/api/members").expect(401);
  await request(app).get("/api/members").set("Cookie", club).expect(403);
  await post("remove", { userIds: [id] }, club).expect(403);
  await post("change-role", { userIds: [id], roleId: (await roleNamed("club")).id }, club).expect(403);
  expect(await roleOf(id)).toBe("vendor");
});

describe("the list", () => {
  it("goes by role, then by name ignoring capitals", async () => {
    await person("student", `s${BITS}`);
    await person("attendee", "at@example.com");
    await person("Volunteer", "vol@example.com");
    await person("band", "band@example.com");
    await person("club", "club@example.com");
    await person("vendor", "3@example.com", "zoya");
    await person("vendor", "2@example.com", "Bina");
    await person("vendor", "asha@example.com"); // no name yet, so the email counts
    await person("coordinator", "co@example.com");
    expect(emails(await list())).toEqual([
      "admin@example.com", "co@example.com", "asha@example.com", "2@example.com", "3@example.com",
      "club@example.com", "band@example.com", "vol@example.com", "at@example.com", `s${BITS}`,
    ]);
  });

  it("filters by one or more roles and by search together", async () => {
    await person("vendor", "chai@example.com");
    await person("vendor", "momos@example.com");
    await person("club", "chai-club@example.com");
    await person("student", `chai${BITS}`);
    const vendor = (await roleNamed("vendor")).id;
    const club = (await roleNamed("club")).id;
    expect(emails(await list({ roles: vendor }))).toEqual(["chai@example.com", "momos@example.com"]);
    expect(emails(await list({ roles: `${club},${vendor}` }))).toEqual([
      "chai@example.com", "momos@example.com", "chai-club@example.com",
    ]);
    expect(emails(await list({ search: "CHAI" }))).toEqual(["chai@example.com", "chai-club@example.com", `chai${BITS}`]);
    expect(emails(await list({ roles: `${club},${vendor}`, search: "chai" }))).toEqual([
      "chai@example.com", "chai-club@example.com",
    ]);
  });

  it("splits into pages without missing or repeating anyone", async () => {
    const { id: roleId } = await roleNamed("vendor");
    await db.insert(users).values(Array.from({ length: 60 }, (_, i) => ({ email: `p${i}@example.com`, displayName: "Same", roleId })));
    const [first, second] = [await list({ page: 1 }), await list({ page: 2 })];
    expect([first.total, first.pages, first.members.length, second.members.length]).toEqual([61, 2, 50, 11]);
    expect(new Set([...emails(first), ...emails(second)]).size).toBe(61);
    expect((await list({ page: 9 })).page).toBe(2);
    expect((await list({ page: "x" })).page).toBe(1);
  });
});

describe("changing several roles", () => {
  it("moves those it can and reports the rest", async () => {
    const vendor = await person("vendor", "v@example.com");
    const club = await person("club", `c${BITS}`);
    const adminId = (await list()).members[0].id;
    const res = await post("change-role", { userIds: [vendor, club, adminId], roleId: (await roleNamed("student")).id });
    expect(statuses(res.body)).toEqual({ "v@example.com": "failed", [`c${BITS}`]: "moved", "admin@example.com": "failed" });
    expect([await roleOf(vendor), await roleOf(club), await roleOf(adminId)]).toEqual(["vendor", "student", "admin"]);
  });

  it("never gives the admin role", async () => {
    const id = await person("vendor", "v@example.com");
    await post("change-role", { userIds: [id], roleId: (await roleNamed("admin")).id }).expect(403);
    expect(await roleOf(id)).toBe("vendor");
  });
});

describe("removing several people", () => {
  it("makes BITS people students, removes others, and refuses admins and students", async () => {
    const vendor = await person("vendor", "v@example.com");
    const club = await person("club", `c${BITS}`);
    const student = await person("student", `s${BITS}`);
    const adminId = (await list()).members[0].id;
    const res = await post("remove", { userIds: [vendor, club, student, adminId, crypto.randomUUID()] }).expect(200);
    expect(statuses(res.body)).toEqual({
      "v@example.com": "removed", [`c${BITS}`]: "moved", [`s${BITS}`]: "failed", "admin@example.com": "failed",
    });
    expect([await roleOf(vendor), await roleOf(club), await roleOf(student), await roleOf(adminId)]).toEqual([
      undefined, "student", "student", "admin",
    ]);
  });

  it("refuses empty, oversized and invalid selections", async () => {
    await post("remove", { userIds: [] }).expect(400);
    await post("remove", { userIds: ["x"] }).expect(400);
    await post("remove", { userIds: Array.from({ length: MAX_PEOPLE + 1 }, () => crypto.randomUUID()) }).expect(400);
  });
});
