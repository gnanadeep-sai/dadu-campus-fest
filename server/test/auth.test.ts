import { LIMITS } from "@fest/shared";
import { eq } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { db, pool } from "../src/db";
import { roles, sessions, users } from "../src/db/schema";
import { createSession } from "../src/modules/auth/sessions";
import { signInUser } from "../src/modules/auth/users";
import { idOf, loginAs, roleNamed } from "./helpers";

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
    await request(app).get("/api/venues").set("Cookie", await loginAs("club")).expect(200);
  });

  it("tells browsers and servers in between not to keep replies", async () => {
    const me = await request(app).get("/api/auth/me").set("Cookie", await loginAs("student"));
    expect(me.headers["cache-control"]).toBe("no-store");
  });

  it("ends on every other device, but not on this one or for anyone else", async () => {
    const phone = await loginAs("student");
    const laptop = `session=${await createSession(await idOf(phone))}`;
    const someoneElse = await loginAs("student");
    const me = async (cookie: string) => (await request(app).get("/api/auth/me").set("Cookie", cookie).expect(200)).body;
    const elsewhere = () => request(app).post("/api/auth/logout-elsewhere").set("Cookie", phone);
    expect((await elsewhere().expect(200)).body).toEqual({ count: 1 });
    expect(await me(laptop)).toBeNull();
    expect(await me(phone)).not.toBeNull();
    expect(await me(someoneElse)).not.toBeNull();
    expect((await elsewhere().expect(200)).body).toEqual({ count: 0 });
    await request(app).post("/api/auth/logout-elsewhere").expect(401);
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

describe("profile", () => {
  const save = (cookie: string, body: object) =>
    request(app).patch("/api/auth/me").set("Cookie", cookie).send(body);

  it("needs a login", async () => {
    await request(app).patch("/api/auth/me").send({ displayName: "New" }).expect(401);
  });

  it("saves an admin's display name, without spaces around it", async () => {
    const cookie = await loginAs("admin", "admin@example.com");
    const reply = await save(cookie, { displayName: "  New Name " }).expect(200);
    expect(reply.body.displayName).toBe("New Name");
    const me = await request(app).get("/api/auth/me").set("Cookie", cookie);
    expect(me.body).toEqual(reply.body);
  });

  it("refuses empty, invisible and too long names", async () => {
    const cookie = await loginAs("student");
    for (const displayName of ["", "   ", "\u200b", "x".repeat(LIMITS.displayName + 1), 5]) {
      await save(cookie, { displayName }).expect(400);
    }
  });

  it("changes nothing else, and nobody else", async () => {
    await loginAs("vendor", "other@example.com");
    const [other] = await db.select().from(users);
    const cookie = await loginAs("student", "me@example.com");
    await save(cookie, { phones: [], id: other?.id, role: "admin", email: "x@example.com" }).expect(200);
    const me = await request(app).get("/api/auth/me").set("Cookie", cookie);
    expect(me.body).toMatchObject({ role: "student", email: "me@example.com" });
    expect(await db.select().from(users).where(eq(users.email, "other@example.com"))).toEqual([other]);
  });

  it("keeps the chosen name at the next Google login", async () => {
    const id = await signInUser(person("1", `a${BITS}`));
    await db.update(users).set({ displayName: "Chosen" });
    await signInUser(person("1", `a${BITS}`));
    const [row] = await db.select().from(users);
    expect(row).toMatchObject({ id, displayName: "Chosen", name: "Test Person" });
  });
});
