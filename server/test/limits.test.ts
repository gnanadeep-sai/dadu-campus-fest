import {
  eventDetailsSchema, guestDetailsSchema, LIMITS, newAnnouncementSchema, newBlockSchema, newBookingSchema, newRoleSchema,
  newVenueSchema, payStallSchema, phonesSchema, profileSchema, rejectBookingSchema,
} from "@fest/shared";
import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import type { z } from "zod";
import { app } from "../src/app";
import { pool } from "../src/db";
import { clearEvents, loginAs } from "./helpers";

afterAll(async () => {
  await clearEvents(); // other test files delete people, which an event would prevent
  await pool.end();
});

const id = crypto.randomUUID();
const start = "2026-12-31T10:00:00Z";
const end = "2026-12-31T12:00:00Z";
const event = { name: "Star Night", description: "", visibility: "public", pricePaise: 0, peoplePerPass: 1, passLimit: null, passesPerPerson: null, extraPhones: [] };
const guest = { name: "Asha", reason: "Judges the finals", workLink: "", requirements: "", email: "asha@example.com" };
const announcement = { eventId: null, roleIds: [], title: "Gates", text: "", rings: true };

// Every text people can type: where it is checked, and the rest of a valid request around it.
const texts: [keyof typeof LIMITS, z.ZodType, (text: string) => unknown][] = [
  ["eventName", eventDetailsSchema, (name) => ({ ...event, name })],
  ["eventDescription", eventDetailsSchema, (description) => ({ ...event, description })],
  ["guestName", guestDetailsSchema, (name) => ({ ...guest, name })],
  ["guestReason", guestDetailsSchema, (reason) => ({ ...guest, reason })],
  ["guestRequirements", guestDetailsSchema, (requirements) => ({ ...guest, requirements })],
  ["displayName", profileSchema, (displayName) => ({ displayName })],
  ["venueName", newVenueSchema, (name) => ({ name, capacity: 10 })],
  ["roleName", newRoleSchema, (name) => ({ name })],
  ["requirements", newBookingSchema, (requirements) => ({ eventId: id, venueId: id, headcount: 5, startsAt: start, endsAt: end, requirements })],
  ["rejectionReason", rejectBookingSchema, (reason) => ({ reason })],
  ["blockReason", newBlockSchema, (reason) => ({ venueIds: [id], startsAt: start, endsAt: end, cancelIds: [], reason })],
  ["announcementTitle", newAnnouncementSchema, (title) => ({ ...announcement, title })],
  ["announcementText", newAnnouncementSchema, (text) => ({ ...announcement, text })],
  ["paymentNote", payStallSchema, (note) => ({ code: "1234", amountPaise: 100, requestKey: id, note })],
];

describe("text limits", () => {
  it.each(texts)("%s stops exactly at its limit", (name, schema, around) => {
    const full = "x".repeat(LIMITS[name]);
    expect(schema.safeParse(around(full)).success).toBe(true);
    expect(schema.safeParse(around(` ${full} `)).success).toBe(true); // spaces at the ends do not count
    const tooLong = schema.safeParse(around(`${full}x`));
    expect(tooLong.error?.issues[0]?.message).toContain(`at most ${LIMITS[name]} characters`);
  });

  it("covers emails and phone numbers", () => {
    const email = (length: number) => `${"x".repeat(length - 25)}@quite-long-example.co.in`.padStart(length, "x");
    expect(guestDetailsSchema.safeParse({ ...guest, email: "a@b.co" }).success).toBe(true);
    expect(guestDetailsSchema.safeParse({ ...guest, email: email(LIMITS.email + 1) }).success).toBe(false);
    expect(phonesSchema(1).safeParse(["+91 98765 43210"]).success).toBe(true);
    expect(phonesSchema(1).safeParse([`98765${" ".repeat(LIMITS.phone)}43210`]).success).toBe(false);
  });

  it("is enforced by the server, not only by the page", async () => {
    const club = await loginAs("club");
    const add = (name: string) => request(app).post("/api/events").set("Cookie", club).send({ ...event, visibility: "private", name });
    const refused = await add("x".repeat(LIMITS.eventName + 1)).expect(400);
    expect(refused.body.error).toBe(`The name can have at most ${LIMITS.eventName} characters`);
    await add("x".repeat(LIMITS.eventName)).expect(201);
  });
});
