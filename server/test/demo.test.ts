import { demoRoles } from "@fest/shared";
import { eq } from "drizzle-orm";
import request from "supertest";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { db, pool } from "../src/db";
import { users } from "../src/db/schema";
import { env } from "../src/env";
import { loginAs, roleNamed } from "./helpers";

const REAL = "real.person@hyderabad.bits-pilani.ac.in";

async function demoLogin(role: string) {
  const reply = await request(app).post("/api/auth/demo").send({ role }).expect(200);
  const cookie = reply.headers["set-cookie"]?.[0]?.split(";")[0];
  if (!cookie) throw new Error("No cookie was set");
  return { cookie, user: reply.body };
}

async function addUser(email: string, roleName: string) {
  const role = await roleNamed(roleName);
  const [user] = await db.insert(users).values({ email, roleId: role.id }).returning();
  if (!user) throw new Error("User was not created");
  return user;
}
const find = async (email: string) => (await db.select().from(users).where(eq(users.email, email)))[0];

beforeEach(async () => {
  await db.delete(users);
});
afterEach(() => {
  env.DEMO_LOGIN = true;
});
afterAll(() => pool.end());

describe("demo login", () => {
  it("logs in as each role on offer", async () => {
    const { body } = await request(app).get("/api/auth/demo").expect(200);
    expect(body).toEqual(demoRoles);
    for (const role of demoRoles) expect((await demoLogin(role)).user.role).toBe(role);
  });

  it("reuses one account, with its name and role put back", async () => {
    const first = await demoLogin("club");
    const student = await roleNamed("student");
    await db.update(users).set({ displayName: "Changed", roleId: student.id });
    const second = await demoLogin("club");
    expect(second.user).toEqual(first.user);
  });

  it("refuses unknown roles", async () => {
    await request(app).post("/api/auth/demo").send({ role: "owner" }).expect(404);
    await request(app).post("/api/auth/demo").send({}).expect(404);
  });

  it("does nothing when switched off, and ends open demo sessions", async () => {
    const { cookie } = await demoLogin("admin");
    env.DEMO_LOGIN = false;
    expect((await request(app).get("/api/auth/demo")).body).toEqual([]);
    await request(app).post("/api/auth/demo").send({ role: "admin" }).expect(404);
    await request(app).get("/api/venues").set("Cookie", cookie).expect(401);
  });
});

describe("demo admin", () => {
  it("sees only made-up people", async () => {
    const real = await addUser(REAL, "vendor");
    const { cookie } = await demoLogin("admin");
    const everyone = await request(app).get("/api/members").set("Cookie", cookie).expect(200);
    expect(everyone.body.members.map((m: { email: string }) => m.email)).toEqual(["demo.admin@example.com"]);
    const vendors = await request(app).get(`/api/roles/${real.roleId}/members`).set("Cookie", cookie).expect(200);
    expect(vendors.body.total).toBe(0);
  });

  it("cannot change real people in any way", async () => {
    const real = await addUser(REAL, "vendor");
    const club = await roleNamed("club");
    const { cookie } = await demoLogin("admin");
    const post = (path: string, body: object) => request(app).post(path).set("Cookie", cookie).send(body);

    const added = await post(`/api/roles/${club.id}/members`, { emails: [REAL, "new@bits.example.org"] });
    expect(added.body.map((r: { status: string }) => r.status)).toEqual(["failed", "failed"]);
    const imported = await post("/api/roles/import", { csv: `mail,role\n${REAL},club` });
    expect(imported.body[0].status).toBe("failed");
    expect((await post("/api/members/change-role", { roleId: club.id, userIds: [real.id] })).body).toEqual([]);
    expect((await post("/api/members/remove", { userIds: [real.id] })).body).toEqual([]);
    await request(app).delete(`/api/roles/${real.roleId}/members/${real.id}`).set("Cookie", cookie).expect(404);

    expect(await find(REAL)).toEqual(real);
    expect(await find("new@bits.example.org")).toBeUndefined();
  });

  it("can move and remove made-up people", async () => {
    const stall = await addUser("stall@example.com", "vendor");
    const club = await roleNamed("club");
    const { cookie } = await demoLogin("admin");
    const post = (path: string, body: object) => request(app).post(path).set("Cookie", cookie).send(body);
    const moved = await post("/api/members/change-role", { roleId: club.id, userIds: [stall.id] });
    expect(moved.body[0].status).toBe("moved");
    const removed = await post("/api/members/remove", { userIds: [stall.id] });
    expect(removed.body[0].status).toBe("removed");
  });
});

describe("demo accounts", () => {
  it("cannot be moved or removed, even by a real admin, while demo login is on", async () => {
    const { user } = await demoLogin("vendor");
    const club = await roleNamed("club");
    const cookie = await loginAs("admin", "admin@example.com");
    const post = (path: string, body: object) => request(app).post(path).set("Cookie", cookie).send(body);
    const move = () => post("/api/members/change-role", { roleId: club.id, userIds: [user.id] });
    expect((await move()).body[0].status).toBe("failed");
    expect((await post("/api/members/remove", { userIds: [user.id] })).body[0].status).toBe("failed");
    env.DEMO_LOGIN = false;
    expect((await move()).body[0].status).toBe("moved");
  });
});
