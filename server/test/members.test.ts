import { eq } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { db, pool } from "../src/db";
import { roles, users } from "../src/db/schema";
import { signInUser } from "../src/modules/auth/users";
import { loginAs, roleNamed } from "./helpers";

const BITS = "@hyderabad.bits-pilani.ac.in";
let admin: string;

beforeEach(async () => {
  await db.delete(users);
  admin = await loginAs("admin", "admin@example.com");
});
afterAll(() => pool.end());

const path = async (role: string) => `/api/roles/${(await roleNamed(role)).id}/members`;
const add = async (role: string, ...emails: string[]) =>
  request(app).post(await path(role)).set("Cookie", admin).send({ emails });
const list = async (role: string, search = "") =>
  (await request(app).get("/api/members").query({ roles: (await roleNamed(role)).id, search }).set("Cookie", admin)).body;
const remove = async (id: string) =>
  (await request(app).post("/api/members/remove").set("Cookie", admin).send({ userIds: [id] }).expect(200)).body;

async function roleOf(email: string) {
  const [row] = await db
    .select({ name: roles.name })
    .from(users)
    .innerJoin(roles, eq(roles.id, users.roleId))
    .where(eq(users.email, email));
  return row?.name;
}

it("only lets people who manage users in", async () => {
  const cookie = await loginAs("club");
  await request(app).post(await path("vendor")).set("Cookie", cookie).send({ emails: ["a@example.com"] }).expect(403);
  expect(await roleOf("a@example.com")).toBeUndefined();
});

describe("adding", () => {
  it("adds good emails and reports the bad ones", async () => {
    const res = await add("vendor", " A@Example.com ", "a@example.com", "not-an-email", "admin@example.com", "");
    expect(res.status).toBe(200);
    expect(res.body.map((r: { email: string; status: string }) => [r.email, r.status])).toEqual([
      ["a@example.com", "added"],
      ["not-an-email", "failed"],
      ["admin@example.com", "failed"],
    ]);
    expect(await roleOf("a@example.com")).toBe("vendor");
    expect(await roleOf("admin@example.com")).toBe("admin");
  });

  it("moves someone who has another role, since each person has one", async () => {
    await add("vendor", "a@example.com");
    const res = await add("club", "a@example.com");
    expect(res.body[0]).toMatchObject({ status: "moved", message: "Moved from vendor to club" });
    expect(await roleOf("a@example.com")).toBe("club");
    expect((await add("club", "a@example.com")).body[0].status).toBe("unchanged");
  });

  it("never adds admins, or students without a BITS email", async () => {
    expect((await add("admin", "a@example.com")).status).toBe(403);
    expect((await add("student", "a@example.com")).body[0].status).toBe("failed");
    expect((await add("student", `a${BITS}`)).body[0].status).toBe("added");
  });
});

describe("removing", () => {
  it("deletes someone who never did anything", async () => {
    await add("vendor", "a@example.com");
    await remove((await list("vendor")).members[0].id);
    expect(await roleOf("a@example.com")).toBeUndefined();
  });

  it("does not let a BITS person sign in again as a student", async () => {
    await add("club", `a${BITS}`);
    expect(await remove((await list("club")).members[0].id)).toMatchObject([{ status: "removed" }]);
    expect((await list("club")).total).toBe(0);
    expect(await signInUser({ googleId: "1", email: `a${BITS}`, name: "A" })).toBeNull();
    expect((await add("student", `a${BITS}`)).body[0]).toMatchObject({ status: "returned", person: { name: `a${BITS}` } });
    expect(await signInUser({ googleId: "1", email: `a${BITS}`, name: "A" })).not.toBeNull();
  });

  it("ends access for anyone else, even while signed in", async () => {
    const cookie = await loginAs("vendor", "a@example.com");
    const { members } = await list("vendor");
    expect(await remove(members[0].id)).toMatchObject([{ status: "removed" }]);
    await request(app).get("/api/venues").set("Cookie", cookie).expect(401);
  });

  it("refuses to remove admins", async () => {
    expect(await remove((await list("admin")).members[0].id)).toMatchObject([{ status: "failed" }]);
  });
});

it("searches members, treating % as an ordinary character", async () => {
  await add("vendor", "chai@example.com", "momos@example.com");
  expect((await list("vendor")).total).toBe(2);
  expect((await list("vendor", "CHAI")).members).toHaveLength(1);
  expect((await list("vendor", "%")).total).toBe(0);
});

it("counts members for each role", async () => {
  await add("vendor", "a@example.com", "b@example.com");
  const res = await request(app).get("/api/roles").set("Cookie", admin);
  const counts = Object.fromEntries(
    res.body.map((r: { name: string; memberCount: number }) => [r.name, r.memberCount]),
  );
  expect(counts).toMatchObject({ vendor: 2, club: 0, admin: 1 });
});
