import express from "express";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { app } from "../src/app";
import { db, pool } from "../src/db";
import { passes } from "../src/db/schema";
import { inTurn } from "../src/in-turn";
import { limitRequests } from "../src/middleware/request-limit";
import { addEventFor, clearEvents, idOf, loginAs } from "./helpers";

afterAll(async () => {
  await clearEvents();
  await pool.end();
});

describe("request limits", () => {
  const small = express();
  small.use(limitRequests({ perMinute: 2, who: (req) => String(req.headers.name) }));
  small.get("/", (_req, res) => void res.json(null));
  const ask = (name: string) => request(small).get("/").set("name", name);

  it("refuses one person above the limit, nobody else, and only for a minute", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: 600_000 });
    try {
      await ask("a").expect(200);
      await ask("a").expect(200);
      const { body, headers } = await ask("a").expect(429);
      expect(body.error).toMatch(/Too many requests/);
      expect(headers["retry-after"]).toBe("60");
      await ask("b").expect(200);
      vi.setSystemTime(660_000);
      await ask("a").expect(200);
    } finally {
      vi.useRealTimers();
    }
  });

  it("stops a flood of demo sign-ins from one address, and not those from another", async () => {
    const signIn = (address: string) => request(app).post("/api/auth/demo").set("X-Forwarded-For", address).send({ role: "nobody" });
    const statuses = [];
    // A new minute can start in between, so this asks for more than two minutes allow.
    for (let i = 0; i < 125; i++) statuses.push((await signIn("10.0.0.1")).status);
    expect(statuses).toContain(429);
    expect(statuses[0]).toBe(404);
    await signIn("10.0.0.2").expect(404);
  });
});

it("tells browsers never to show a reply as a page", async () => {
  const { headers } = await request(app).get("/api/auth/me").expect(200);
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
});

describe("taking turns", () => {
  it("runs one after the other for the same key, also after one fails", async () => {
    const steps: string[] = [];
    const task = (name: string, fails = false) => async () => {
      steps.push(`${name} starts`);
      await new Promise((done) => setTimeout(done, 5));
      steps.push(`${name} ends`);
      if (fails) throw new Error(name);
      return name;
    };
    const all = await Promise.allSettled([inTurn("x", task("one", true)), inTurn("x", task("two"))]);
    expect(all.map(({ status }) => status)).toEqual(["rejected", "fulfilled"]);
    expect(steps).toEqual(["one starts", "one ends", "two starts", "two ends"]);
  });
});

describe("a rush for the last passes", () => {
  let students: string[];
  beforeAll(async () => {
    students = await Promise.all(Array.from({ length: 30 }, () => loginAs("student")));
  });

  it("gives out exactly as many as there are, and answers a repeated request the same way", async () => {
    const eventId = await addEventFor(await idOf(await loginAs("club")), { passLimit: 5 });
    const get = (cookie: string, requestKey: string) =>
      request(app).post("/api/passes").set("Cookie", cookie).send({ eventId, count: 1, pricePaise: 0, people: 1, requestKey });
    const keys = students.map(() => crypto.randomUUID());
    const replies = await Promise.all(students.map((cookie, i) => get(cookie, keys[i] ?? "")));
    expect(replies.filter(({ status }) => status === 409)).toHaveLength(25);
    expect(await db.$count(passes)).toBe(5);
    const lucky = replies.findIndex(({ status }) => status < 300);
    expect((await get(students[lucky] ?? "", keys[lucky] ?? "")).status).toBe(replies[lucky]?.status);
    expect(await db.$count(passes)).toBe(5);
  });
});
