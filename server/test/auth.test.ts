import { eq } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { db, pool } from "../src/db";
import { roles, sessions, users } from "../src/db/schema";
import { signInUser } from "../src/modules/auth/users";
import { loginAs, roleNamed } from "./helpers";

const BITS = "@hyderabad.bits-pilani.ac.in";
const person = (googleId: string, email: string) => ({ googleId, email, name: "Test Person" });

async function roleAfterSignIn(googleId: string, email: string) {
  const id = await signInUser(person(googleId, email));
  if (!id) return null;
  const [row] = await db
    .select({ role: roles.name })
    .from(users)
    .innerJoin(roles, eq(roles.id, users.roleId))
    .where(eq(users.id, id));
  return row?.role;
}

beforeEach(async () => {
  await db.delete(users);
});
afterAll(() => pool.end());

describe("role at sign-in", () => {
  it("makes a BITS email a student", async () => {
    expect(await roleAfterSignIn("1", `F2025${BITS}`)).toBe("student");
  });

  it("refuses other emails, including lookalikes", async () => {
    expect(await roleAfterSignIn("1", "someone@example.com")).toBeNull();
    expect(await roleAfterSignIn("2", `a${BITS}.evil.com`)).toBeNull();
    expect(await roleAfterSignIn("3", "a@evilhyderabad.bits-pilani.ac.in")).toBeNull();
  });

  it("keeps the role an admin chose, ignoring capitals in the email", async () => {
    const vendor = await roleNamed("vendor");
    await db.insert(users).values({ email: "stall@example.com", roleId: vendor.id });
    expect(await roleAfterSignIn("1", "STALL@example.com")).toBe("vendor");
  });

  it("refuses a second Google account with the same email", async () => {
    await signInUser(person("1", `a${BITS}`));
    expect(await signInUser(person("2", `a${BITS}`))).toBeNull();
  });

  it("gives admin only to emails on the admin list", async () => {
    expect(await roleAfterSignIn("1", "admin@example.com")).toBe("admin");
    const admin = await roleNamed("admin");
    await db.insert(users).values({ email: `old${BITS}`, googleId: "2", roleId: admin.id });
    expect(await roleAfterSignIn("2", `old${BITS}`)).toBe("student");
  });

  it("creates one account when ten first logins arrive together", async () => {
    const ids = await Promise.all(Array.from({ length: 10 }, () => signInUser(person("1", `a${BITS}`))));
    expect(new Set(ids).size).toBe(1);
  });
});

describe("sessions", () => {
  it("blocks venues without a login or with a made-up cookie", async () => {
    await request(app).get("/api/venues").expect(401);
    await request(app).get("/api/venues").set("Cookie", "session=abc").expect(401);
    await request(app).get("/api/venues").set("Cookie", await loginAs("student")).expect(200);
  });

  it("stops working after logout", async () => {
    const cookie = await loginAs("student");
    await request(app).post("/api/auth/logout").set("Cookie", cookie).expect(200);
    await request(app).get("/api/venues").set("Cookie", cookie).expect(401);
  });

  it("stops working once expired", async () => {
    const cookie = await loginAs("student");
    await db.update(sessions).set({ expiresAt: new Date(Date.now() - 1000) });
    await request(app).get("/api/venues").set("Cookie", cookie).expect(401);
  });

  it("does not let in an admin who is not on the admin list", async () => {
    const cookie = await loginAs("admin", "former-admin@example.com");
    await request(app).get("/api/venues").set("Cookie", cookie).expect(401);
  });
});
