import { type ImportResult, MAX_CSV_LENGTH } from "@fest/shared";
import { eq } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeEach, expect, it } from "vitest";
import { app } from "../src/app";
import { db, pool } from "../src/db";
import { roles, users } from "../src/db/schema";
import { loginAs } from "./helpers";

const BITS = "@hyderabad.bits-pilani.ac.in";
let admin: string;

beforeEach(async () => {
  await db.delete(users);
  admin = await loginAs("admin", "admin@example.com");
});
afterAll(() => pool.end());

const upload = (csv: string, cookie = admin) =>
  request(app).post("/api/roles/import").set("Cookie", cookie).send({ csv });

async function statuses(csv: string) {
  const res = await upload(csv).expect(200);
  return res.body.map((r: ImportResult) => [r.line, r.status]);
}

async function roleOf(email: string) {
  const [row] = await db
    .select({ name: roles.name })
    .from(users)
    .innerJoin(roles, eq(roles.id, users.roleId))
    .where(eq(users.email, email));
  return row?.name;
}

it("refuses people who may not manage users", async () => {
  await upload("a@example.com,vendor", await loginAs("coordinator")).expect(403);
  await request(app).post("/api/roles/import").send({ csv: "a@example.com,vendor" }).expect(401);
  expect(await roleOf("a@example.com")).toBeUndefined();
});

it("adds new people, updates a different role and keeps the same one", async () => {
  await loginAs("vendor", "same@example.com");
  await loginAs("vendor", "change@example.com");
  expect(
    await statuses("mail,role\nnew@example.com,club\nsame@example.com,vendor\nchange@example.com,club"),
  ).toEqual([[2, "added"], [3, "unchanged"], [4, "moved"]]);
  expect(await roleOf("new@example.com")).toBe("club");
  expect(await roleOf("same@example.com")).toBe("vendor");
  expect(await roleOf("change@example.com")).toBe("club");
});

it("never makes or changes an admin", async () => {
  expect(await statuses("a@example.com, ADMIN \nadmin@example.com,student")).toEqual([
    [1, "failed"],
    [2, "failed"],
  ]);
  expect(await roleOf("a@example.com")).toBeUndefined();
  expect(await roleOf("admin@example.com")).toBe("admin");
});

it("adds the good lines and gives the line number of each bad one", async () => {
  const csv = `mail,role\n\nnot-an-email,club\na@example.com,wizard\nb@example.com\nc@example.com,club,x\nout@example.com,student\nok${BITS},coordinator`;
  expect(await statuses(csv)).toEqual([
    [3, "failed"], [4, "failed"], [5, "failed"], [6, "failed"], [7, "failed"], [8, "added"],
  ]);
});

it("adds nobody when an email is listed with two roles", async () => {
  expect(await statuses("a@example.com,club\nA@Example.com,vendor")).toEqual([[1, "failed"], [2, "failed"]]);
  expect(await roleOf("a@example.com")).toBeUndefined();
  expect(await statuses("a@example.com,club\nA@Example.com,club")).toEqual([[1, "added"], [2, "unchanged"]]);
});

it("reads files saved by spreadsheet apps", async () => {
  expect(await statuses('\uFEFFEmail,Role\r\n"A@Example.com"," Vendor "\r\n,\r\n')).toEqual([[2, "added"]]);
  expect(await roleOf("a@example.com")).toBe("vendor");
});

it("refuses empty and oversized files", async () => {
  await upload("mail,role\n").expect(400);
  await upload("a@example.com,club\n".repeat(1001)).expect(400);
  await upload("a".repeat(MAX_CSV_LENGTH + 1)).expect(400);
});

it("accepts 1000 people with long emails in one file", async () => {
  const lines = Array.from({ length: 1000 }, (_, i) => `${"x".repeat(50)}${i}@a-fairly-long-domain-name.example.com,coordinator`);
  const res = await upload(lines.join("\r\n")).expect(200);
  expect(res.body.filter((r: ImportResult) => r.status === "added")).toHaveLength(1000);
});
