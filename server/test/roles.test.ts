import { eq } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { db, pool } from "../src/db";
import { roles, users } from "../src/db/schema";
import { loginAs, roleNamed } from "./helpers";

let admin: string;

beforeEach(async () => {
  await db.delete(users);
  await db.delete(roles).where(eq(roles.name, "volunteer"));
  admin = await loginAs("admin", "admin@example.com");
});
afterAll(() => pool.end());

const change = (id: string, permission: string, allowed: boolean, cookie = admin) =>
  request(app).patch(`/api/roles/${id}`).set("Cookie", cookie).send({ permission, allowed });
const create = (name: string) => request(app).post("/api/roles").set("Cookie", admin).send({ name });

describe("who may manage roles", () => {
  it.each(["student", "attendee", "club", "vendor", "coordinator"])("refuses %s", async (name) => {
    const cookie = await loginAs(name);
    const student = await roleNamed("student");
    await request(app).get("/api/roles").set("Cookie", cookie).expect(403);
    await change(student.id, "canApproveBookings", true, cookie).expect(403);
    expect((await roleNamed("student")).canApproveBookings).toBe(false);
  });

  it("refuses someone who is not logged in", async () => {
    await request(app).get("/api/roles").expect(401);
  });
});

describe("permissions", () => {
  it("applies to someone already logged in", async () => {
    const cookie = await loginAs("student");
    const student = await roleNamed("student");
    const canRequestRooms = async () =>
      (await request(app).get("/api/auth/me").set("Cookie", cookie)).body.permissions.canRequestRooms;

    expect(await canRequestRooms()).toBe(false);
    await change(student.id, "canRequestRooms", true).expect(200);
    expect(await canRequestRooms()).toBe(true);
    await change(student.id, "canRequestRooms", false).expect(200);
  });

  it.each([
    ["student", "canRedeemCoupons"],
    ["attendee", "canManageEvents"],
    ["vendor", "canManageEvents"],
    ["club", "canManageUsers"],
    ["club", "canRedeemCoupons"],
    ["coordinator", "canViewDashboard"],
  ])("never gives %s %s", async (name, permission) => {
    await change((await roleNamed(name)).id, permission, true).expect(403);
  });

  it("does not let the admin role lose permissions", async () => {
    await change((await roleNamed("admin")).id, "canManageUsers", false).expect(403);
  });

  it("refuses unknown permissions and columns", async () => {
    const student = await roleNamed("student");
    await change(student.id, "builtIn", false).expect(400);
    await change("not-an-id", "canUseWallet", true).expect(404);
  });
});

describe("creating and deleting", () => {
  it("starts a new role with no permissions", async () => {
    const res = await create("  volunteer ").expect(201);
    expect(res.body.name).toBe("volunteer");
    expect(Object.values(res.body.permissions).every((allowed) => allowed === false)).toBe(true);
  });

  it("refuses duplicate and invalid names", async () => {
    await create("VENDOR").expect(409);
    await create("x").expect(400);
    await create("<b>hi</b>").expect(400);
  });

  it("deletes only unused roles that are not built in", async () => {
    const remove = (id: string) => request(app).delete(`/api/roles/${id}`).set("Cookie", admin);
    await remove((await roleNamed("student")).id).expect(403);

    const { id } = (await create("volunteer")).body;
    await loginAs("volunteer");
    await remove(id).expect(409);
    await db.delete(users).where(eq(users.roleId, id));
    await remove(id).expect(200);
  });
});
