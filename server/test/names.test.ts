import { eq } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { db, pool } from "../src/db";
import { users } from "../src/db/schema";
import { createSession } from "../src/modules/auth/sessions";
import { signInUser } from "../src/modules/auth/users";
import { idOf, loginAs, roleNamed } from "./helpers";

const BITS = "@hyderabad.bits-pilani.ac.in";
const choose = (cookie: string, displayName: unknown) => request(app).post("/api/auth/name").set("Cookie", cookie).send({ displayName });
const me = async (cookie: string) => (await request(app).get("/api/auth/me").set("Cookie", cookie).expect(200)).body;
const rename = (cookie: string, id: string, displayName: string) => request(app).patch(`/api/members/${id}/name`).set("Cookie", cookie).send({ displayName });

// Someone who has just signed in with Google for the first time.
async function newcomer(id = "1", email = `f${id}${BITS}`, name = "Google Name") {
  const userId = await signInUser({ googleId: id, email, name });
  if (!userId) throw new Error("They were not let in");
  return `session=${await createSession(userId)}`;
}

beforeEach(async () => {
  await db.delete(users);
});
afterAll(() => pool.end());

describe("the first sign-in", () => {
  it("lets nobody in before they choose a name", async () => {
    const cookie = await newcomer();
    expect(await me(cookie)).toMatchObject({ needsName: true });
    for (const path of ["/venues", "/wallet", "/events", "/passes", "/members", "/dashboard"]) {
      const reply = await request(app).get(`/api${path}`).set("Cookie", cookie).expect(403);
      expect(reply.body.error).toBe("Choose your display name first");
    }
    await request(app).patch("/api/auth/me").set("Cookie", cookie).send({ displayName: "Sneaky" }).expect(403);

    expect((await choose(cookie, "  Asha   Rao ").expect(200)).body).toMatchObject({ displayName: "Asha Rao", needsName: false });
    await request(app).get("/api/events").set("Cookie", cookie).expect(200);
  });

  it("asks people an admin added too, and remembers the answer", async () => {
    await db.insert(users).values({ email: "stall@example.com", roleId: (await roleNamed("vendor")).id });
    await choose(await newcomer("1", "stall@example.com"), "Dosa Corner").expect(200);
    expect(await me(await newcomer("1", "stall@example.com"))).toMatchObject({ displayName: "Dosa Corner", needsName: false });
  });

  it("does not ask admins", async () => {
    expect(await me(await newcomer("1", "admin@example.com", "Fest Head"))).toMatchObject({ displayName: "Fest Head", needsName: false });
  });

  it("fits an admin's Google name to the same rule", async () => {
    expect((await me(await newcomer("1", "admin@example.com", "Priya K. O'Neil 2"))).displayName).toBe("Priya K O Neil");
    await db.delete(users);
    expect((await me(await newcomer("1", "admin@example.com", "123"))).displayName).toBe("admin@example.com");
  });

  it("needs a login", async () => {
    await request(app).post("/api/auth/name").send({ displayName: "Asha" }).expect(401);
  });

  it("can be left and finished later, or left by logging out", async () => {
    const cookie = await newcomer();
    expect(await me(await newcomer())).toMatchObject({ needsName: true });
    await request(app).post("/api/auth/logout").set("Cookie", cookie).expect(200);
  });
});

describe("a chosen name", () => {
  it("may be in any language", async () => {
    for (const [i, name] of ["José Núñez", "आशा राव", "ఆశా రావు"].entries()) {
      expect((await choose(await newcomer(String(i)), name).expect(200)).body.displayName).toBe(name);
    }
  });

  it("cannot be changed by its owner", async () => {
    const cookie = await newcomer();
    await choose(cookie, "Asha").expect(200);
    await choose(cookie, "Other").expect(409);
    await request(app).patch("/api/auth/me").set("Cookie", cookie).send({ displayName: "Other" }).expect(403);
    expect((await me(cookie)).displayName).toBe("Asha");
  });

  it("is chosen once when two tabs answer together", async () => {
    const cookie = await newcomer();
    const replies = await Promise.all(["One", "Two", "Three"].map((name) => choose(cookie, name)));
    expect(replies.map(({ status }) => status).sort()).toEqual([200, 409, 409]);
  });

  it("may be the same as someone else's", async () => {
    for (const id of ["1", "2", "3"]) await choose(await newcomer(id), "Film Club").expect(200);
  });

  it("has only letters and spaces, and is not empty or too long", async () => {
    const cookie = await newcomer();
    for (const name of ["club@example.com", "Asha2", "Asha.R", "O'Neil", "Rock-n-Roll", "Asha 🎉", "As\u200bha", "", "  ", "x".repeat(41), 5]) await choose(cookie, name).expect(400);
  });
});

describe("an admin correcting a name", () => {
  it("works, with the same rules", async () => {
    const admin = await loginAs("admin", "admin@example.com");
    const cookie = await newcomer();
    await choose(cookie, "Ahsa").expect(200);
    const id = await idOf(cookie);
    await rename(admin, id, "Asha").expect(200);
    expect((await me(cookie)).displayName).toBe("Asha");
    await rename(admin, id, "").expect(400);
    await rename(admin, "abc", "Asha").expect(404);
    await rename(admin, crypto.randomUUID(), "Asha").expect(404);
  });

  it("is only for people who manage users, and not for admins or people without a name", async () => {
    const admin = await loginAs("admin", "admin@example.com");
    const cookie = await newcomer();
    const id = await idOf(cookie);
    await rename(admin, id, "Asha").expect(409); // they choose it themselves first
    await rename(admin, await idOf(admin), "Boss").expect(409);
    await rename(await loginAs("coordinator"), id, "Asha").expect(403);
  });

  it("keeps the demo admin away from real people", async () => {
    const demoAdmin = (await request(app).post("/api/auth/demo").send({ role: "admin" }).expect(200)).headers["set-cookie"]?.[0] ?? "";
    const real = await newcomer();
    await choose(real, "Asha").expect(200);
    await rename(demoAdmin, await idOf(real), "Oops").expect(404);
    const [demo] = await db.select().from(users).where(eq(users.email, "demo.admin@example.com"));
    await rename(demoAdmin, demo?.id ?? "", "Oops").expect(409);
    await rename(demoAdmin, await idOf(await loginAs("vendor", "stall@example.com")), "Dosa Corner").expect(200);
  });
});
