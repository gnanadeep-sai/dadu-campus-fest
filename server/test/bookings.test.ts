import { and, eq, inArray } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../src/app";
import { db, pool } from "../src/db";
import { dbErrorCode, OVERLAP } from "../src/db/errors";
import { bookings, festSettings, users, venues } from "../src/db/schema";
import { loginAs } from "./helpers";

// A fixed hour the day after tomorrow, in Indian time.
const day = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000 + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
const at = (time: string, date = day) => `${date}T${time}:00+05:30`;
const twoDaysLater = new Date(Date.parse(`${day}T00:00:00Z`) + 2 * 86_400_000).toISOString().slice(0, 10);

let hall: string;
let studio: string;
let club: string;
let coordinator: string;

const get = (cookie: string, path: string) => request(app).get(`/api/bookings${path}`).set("Cookie", cookie);
const post = (cookie: string, path: string, body: object = {}) =>
  request(app).post(`/api/bookings${path}`).set("Cookie", cookie).send(body);
const details = (from: string, to: string, extra: object = {}) => ({
  venueId: hall,
  purpose: "Dance practice",
  headcount: 50,
  requirements: "",
  startsAt: at(from),
  endsAt: at(to),
  ...extra,
});
async function ask(from: string, to: string, extra: object = {}, cookie = club): Promise<string> {
  const reply = await post(cookie, "", details(from, to, extra)).expect(201);
  return reply.body.id;
}
const statusOf = async (id: string) =>
  (await db.select({ status: bookings.status }).from(bookings).where(eq(bookings.id, id)))[0]?.status;

beforeEach(async () => {
  await db.delete(bookings);
  await db.delete(users);
  await db.delete(venues);
  await db.update(festSettings).set({ bookingsOpenAt: new Date(at("00:00")), bookingsCloseAt: new Date(at("00:00", twoDaysLater)) });
  const made = await db
    .insert(venues)
    .values([
      { name: "Hall", capacity: 100 },
      { name: "Studio", capacity: 60 },
    ])
    .returning();
  hall = made[0]?.id ?? "";
  studio = made[1]?.id ?? "";
  club = await loginAs("club", "club@example.com");
  coordinator = await loginAs("coordinator", "coordinator@example.com");
});
afterAll(() => pool.end());

describe("who may do what", () => {
  it("needs a login", async () => {
    await request(app).get("/api/bookings/calendar").expect(401);
    await request(app).post("/api/bookings").send(details("10:00", "12:00")).expect(401);
  });

  it("lets only people with the permission request or decide", async () => {
    const id = await ask("10:00", "12:00");
    const student = await loginAs("student");
    await post(student, "", details("13:00", "14:00")).expect(403);
    await post(coordinator, "", details("13:00", "14:00")).expect(403);
    for (const cookie of [student, club]) {
      await get(cookie, "/waiting").expect(403);
      await get(cookie, "/decided").expect(403);
      await post(cookie, `/${id}/approve`).expect(403);
      await post(cookie, `/${id}/reject`, { reason: "Not now" }).expect(403);
    }
    expect(await statusOf(id)).toBe("pending");
  });

  it("never lets anyone decide their own request, even an admin", async () => {
    const admin = await loginAs("admin", "admin@example.com");
    const id = await ask("10:00", "12:00", {}, admin);
    await post(admin, `/${id}/approve`).expect(403);
    await post(admin, `/${id}/reject`, { reason: "Changed my mind" }).expect(403);
    expect(await statusOf(id)).toBe("pending");
  });

  it("shows people only their own bookings", async () => {
    await ask("10:00", "12:00");
    const otherClub = await loginAs("club");
    expect((await get(otherClub, "/mine").expect(200)).body).toEqual([]);
    expect((await get(club, "/mine").expect(200)).body).toHaveLength(1);
  });
});

describe("requesting a room", () => {
  it("saves the details and starts as pending", async () => {
    const id = await ask("10:00", "12:00", { requirements: "  Projector ", purpose: " Quiz final " });
    const { body } = await get(club, "/mine");
    expect(body[0]).toMatchObject({
      id,
      purpose: "Quiz final",
      requirements: "Projector",
      headcount: 50,
      status: "pending",
      venue: { name: "Hall" },
      startsAt: new Date(at("10:00")).toISOString(),
      clashes: false,
    });
  });

  it("refuses wrong details", async () => {
    const wrong: object[] = [
      { endsAt: at("10:00") }, // no length
      { endsAt: at("09:00") }, // ends before it starts
      { startsAt: at("10:00", "2020-01-01"), endsAt: at("11:00", "2020-01-01") }, // in the past
      { startsAt: "tomorrow" },
      { startsAt: `${day}T10:00:00` }, // no time zone, so it could mean anything
      { headcount: 0 },
      { headcount: 1.5 },
      { headcount: 101 }, // more than the hall holds
      { purpose: "  " },
      { requirements: "x".repeat(501) },
      { venueId: "hall" },
    ];
    for (const extra of wrong) await post(club, "", details("10:00", "12:00", extra)).expect(400);
    await post(club, "", details("10:00", "12:00", { venueId: crypto.randomUUID() })).expect(404);
    expect(await db.select().from(bookings)).toEqual([]);
  });

  it("allows at most 24 hours", async () => {
    const next = new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
    await post(club, "", details("10:00", "12:00", { endsAt: at("10:00", next) })).expect(201);
    await post(club, "", details("10:00", "12:00", { endsAt: at("10:01", next) })).expect(400);
  });

  it("ignores attempts to set the status or the requester", async () => {
    const id = await ask("10:00", "12:00", { status: "approved", requestedBy: crypto.randomUUID() });
    expect(await statusOf(id)).toBe("pending");
    expect((await get(club, "/mine")).body).toHaveLength(1);
  });
});

describe("no double booking", () => {
  it("refuses a request for a time that is already approved", async () => {
    await post(coordinator, `/${await ask("10:00", "12:00")}/approve`).expect(200);
    for (const [from, to] of [["10:00", "12:00"], ["11:00", "13:00"], ["09:00", "10:01"], ["10:30", "11:00"], ["09:00", "13:00"]]) {
      await post(club, "", details(from ?? "", to ?? "")).expect(409);
    }
  });

  it("allows bookings that touch, and the same time in another venue", async () => {
    await post(coordinator, `/${await ask("10:00", "12:00")}/approve`).expect(200);
    for (const id of [await ask("08:00", "10:00"), await ask("12:00", "14:00"), await ask("10:00", "12:00", { venueId: studio })]) {
      await post(coordinator, `/${id}/approve`).expect(200);
    }
  });

  it("allows several requests for one time, but approves only one", async () => {
    const first = await ask("10:00", "12:00");
    const second = await ask("11:00", "13:00");
    await post(coordinator, `/${first}/approve`).expect(200);
    expect((await get(coordinator, "/waiting")).body).toMatchObject([{ id: second, clashes: true }]);
    await post(coordinator, `/${second}/approve`).expect(409);
    expect(await statusOf(second)).toBe("pending");
  });

  it("approves exactly one of ten overlapping requests approved at the same moment", async () => {
    const ids = await Promise.all(Array.from({ length: 10 }, (_, i) => ask(`10:${10 + i}`, "12:00")));
    const replies = await Promise.all(ids.map((id) => post(coordinator, `/${id}/approve`)));
    const codes = replies.map((reply) => reply.status).sort();
    expect(codes).toEqual([200, ...Array(9).fill(409)]);
  });

  it("is enforced by PostgreSQL itself, not only by our code", async () => {
    const [requester] = await db.select().from(users).where(eq(users.email, "club@example.com"));
    const [decider] = await db.select().from(users).where(eq(users.email, "coordinator@example.com"));
    const row = {
      venueId: hall,
      requestedBy: requester?.id ?? "",
      decidedBy: decider?.id ?? "",
      decidedAt: new Date(),
      purpose: "Direct",
      headcount: 1,
      status: "approved" as const,
      startsAt: new Date(at("10:00")),
      endsAt: new Date(at("12:00")),
    };
    await db.insert(bookings).values(row);
    const error = await db.insert(bookings).values(row).catch((err: unknown) => err);
    expect(dbErrorCode(error)).toBe(OVERLAP);
  });
});

describe("deciding", () => {
  it("records who decided, and the reason for a rejection", async () => {
    const id = await ask("10:00", "12:00");
    await post(coordinator, `/${id}/reject`, { reason: " " }).expect(400);
    await post(coordinator, `/${id}/reject`, { reason: "Hall is being painted" }).expect(200);
    const mine = (await get(club, "/mine")).body[0];
    expect(mine).toMatchObject({
      status: "rejected",
      rejectionReason: "Hall is being painted",
      decidedBy: "coordinator@example.com",
    });
    expect(mine.decidedAt).not.toBeNull();
    expect((await get(coordinator, "/decided")).body).toMatchObject([{ id }]);
  });

  it("decides each request only once", async () => {
    const id = await ask("10:00", "12:00");
    const replies = await Promise.all([
      post(coordinator, `/${id}/approve`),
      post(coordinator, `/${id}/reject`, { reason: "Too late" }),
    ]);
    expect(replies.map((reply) => reply.status).sort()).toEqual([200, 409]);
  });

  it("does not decide requests whose time has started", async () => {
    const id = await ask("10:00", "12:00");
    const hour = 60 * 60 * 1000;
    await db
      .update(bookings)
      .set({ startsAt: new Date(Date.now() - hour), endsAt: new Date(Date.now() + hour) })
      .where(eq(bookings.id, id));
    expect((await get(coordinator, "/waiting")).body).toEqual([]);
    await post(coordinator, `/${id}/approve`).expect(409);
    await post(club, `/${id}/cancel`).expect(409);
  });

  it("answers 404 for bookings that do not exist", async () => {
    await post(coordinator, `/${crypto.randomUUID()}/approve`).expect(404);
    await post(coordinator, "/abc/approve").expect(404);
  });
});

describe("cancelling", () => {
  it("frees the time for someone else", async () => {
    const id = await ask("10:00", "12:00");
    await post(coordinator, `/${id}/approve`).expect(200);
    await post(club, `/${id}/cancel`).expect(200);
    await post(club, `/${id}/cancel`).expect(409);
    await post(coordinator, `/${await ask("10:00", "12:00")}/approve`).expect(200);
  });

  it("is only for the person who asked", async () => {
    const id = await ask("10:00", "12:00");
    await post(await loginAs("club"), `/${id}/cancel`).expect(404);
    await post(coordinator, `/${id}/cancel`).expect(404);
    expect(await statusOf(id)).toBe("pending");
  });
});

describe("the timeline", () => {
  it("shows students approved bookings only", async () => {
    await post(coordinator, `/${await ask("10:00", "12:00")}/approve`).expect(200);
    await ask("14:00", "15:00");
    const student = await loginAs("student");
    expect((await get(student, "/calendar").expect(200)).body).toMatchObject([
      { status: "approved", purpose: "Dance practice" },
    ]);
  });

  it("hides the details of requests that are not decided", async () => {
    await ask("14:00", "15:00");
    const { body } = await get(await loginAs("club"), "/calendar");
    expect(body).toMatchObject([{ status: "pending", purpose: null, requestedBy: null }]);
  });
});

describe("the fest's booking hours", () => {
  const setHours = (cookie: string, opensAt: string, closesAt: string) =>
    request(app).patch("/api/bookings/window").set("Cookie", cookie).send({ opensAt, closesAt });

  it("can be changed by admins only, and read by everyone", async () => {
    const admin = await loginAs("admin", "admin@example.com");
    for (const cookie of [club, coordinator, await loginAs("student")]) {
      await setHours(cookie, at("09:00"), at("18:00")).expect(403);
    }
    await setHours(admin, at("09:00"), at("18:00")).expect(200);
    expect((await get(club, "/window").expect(200)).body).toEqual({
      opensAt: new Date(at("09:00")).toISOString(),
      closesAt: new Date(at("18:00")).toISOString(),
    });
  });

  it("refuses times that make no sense", async () => {
    const admin = await loginAs("admin", "admin@example.com");
    await setHours(admin, at("18:00"), at("18:00")).expect(400);
    await setHours(admin, at("18:00"), at("09:00")).expect(400);
    await setHours(admin, at("09:00"), at("09:00", "2099-01-01")).expect(400);
    await setHours(admin, "now", at("18:00")).expect(400);
  });

  it("limits requests: the exact edges are fine, a minute outside is not", async () => {
    await setHours(await loginAs("admin", "admin@example.com"), at("09:00"), at("18:00")).expect(200);
    await post(club, "", details("08:59", "10:00")).expect(400);
    await post(club, "", details("17:00", "18:01")).expect(400);
    await post(club, "", details("09:00", "18:00")).expect(201);
  });

  it("keeps existing bookings and says how many are outside", async () => {
    const id = await ask("10:00", "12:00");
    await ask("14:00", "15:00");
    const reply = await setHours(await loginAs("admin", "admin@example.com"), at("13:00"), at("18:00")).expect(200);
    expect(reply.body).toEqual({ bookingsOutside: 1 });
    expect(await statusOf(id)).toBe("pending");
    expect((await get(club, "/calendar")).body).toHaveLength(1);
  });
});

describe("blocking rooms", () => {
  let admin: string;
  beforeEach(async () => {
    admin = await loginAs("admin", "admin@example.com");
  });
  const block = (cookie: string, from: string, to: string, venueIds = [hall], reason = "Maintenance", cancelIds: string[] = []) =>
    post(cookie, "/blocks", { venueIds, startsAt: at(from), endsAt: at(to), reason, cancelIds });
  const unblock = (cookie: string, id: string) =>
    request(app).delete(`/api/bookings/blocks/${id}`).set("Cookie", cookie);

  it("is for admins only", async () => {
    for (const cookie of [club, coordinator, await loginAs("student")]) await block(cookie, "10:00", "12:00").expect(403);
    await block(admin, "10:00", "12:00").expect(200);
    const [blocked] = await db.select().from(bookings);
    for (const cookie of [club, coordinator]) await unblock(cookie, blocked?.id ?? "").expect(403);
    expect(await db.select().from(bookings)).toHaveLength(1);
  });

  it("blocks several rooms at once, and shows everyone why", async () => {
    await block(admin, "10:00", "12:00", [hall, studio, hall]).expect(200);
    const { body } = await get(await loginAs("student"), "/calendar");
    expect(body).toMatchObject([
      { status: "blocked", purpose: "Maintenance", requestedBy: null },
      { status: "blocked", purpose: "Maintenance", requestedBy: null },
    ]);
    expect((await get(admin, "/mine")).body).toEqual([]); // not a booking of the admin
  });

  it("stops requests and approvals for that time, but not next to it", async () => {
    const early = await ask("11:00", "13:00");
    await block(admin, "10:00", "12:00").expect(200);
    await post(club, "", details("10:30", "11:00")).expect(409);
    await post(coordinator, `/${early}/approve`).expect(409);
    expect((await get(coordinator, "/waiting")).body).toMatchObject([{ id: early, clashes: true }]);
    await post(coordinator, `/${await ask("12:00", "13:00")}/approve`).expect(200);
  });

  it("lists approved bookings in the way, and changes nothing until the admin agrees", async () => {
    const id = await ask("10:00", "12:00");
    await post(coordinator, `/${id}/approve`).expect(200);
    const reply = await block(admin, "11:00", "15:00", [studio, hall]).expect(200);
    expect(reply.body).toMatchObject({
      blocked: false,
      inTheWay: [{ id, venue: "Hall", purpose: "Dance practice", requestedBy: "club@example.com" }],
    });
    expect(await statusOf(id)).toBe("approved");
    expect(await db.select().from(bookings)).toHaveLength(1);
  });

  it("cancels the bookings the admin agreed to, and tells the club why", async () => {
    const id = await ask("10:00", "12:00");
    const nextToIt = await ask("15:00", "16:00");
    const waiting = await ask("13:00", "14:00");
    for (const one of [id, nextToIt]) await post(coordinator, `/${one}/approve`).expect(200);
    const reply = await block(admin, "11:00", "15:00", [hall, studio], "Power cut", [id, nextToIt]).expect(200);
    expect(reply.body).toEqual({ blocked: true, inTheWay: [] });
    const mine: { id: string }[] = (await get(club, "/mine")).body;
    expect(mine.find((one) => one.id === id)).toMatchObject({ status: "cancelled", cancellationReason: "Power cut" });
    // Agreeing to cancel it does nothing, because it is not in the way.
    expect(await statusOf(nextToIt)).toBe("approved");
    expect(await statusOf(waiting)).toBe("pending");
    expect((await get(admin, "/calendar")).body.filter((one: { status: string }) => one.status === "blocked")).toHaveLength(2);
  });

  it("asks again if a booking was approved after the admin saw the list", async () => {
    const seen = await ask("10:00", "11:00");
    const unseen = await ask("11:00", "12:00");
    for (const one of [seen, unseen]) await post(coordinator, `/${one}/approve`).expect(200);
    const reply = await block(admin, "10:00", "12:00", [hall], "Power cut", [seen]).expect(200);
    expect(reply.body.blocked).toBe(false);
    expect(reply.body.inTheWay).toHaveLength(2);
    expect(await statusOf(seen)).toBe("approved");
  });

  const blocksOf = async (venueId: string) => {
    const rows = await db.select().from(bookings).where(and(eq(bookings.venueId, venueId), eq(bookings.status, "blocked")));
    return rows
      .map(({ startsAt, endsAt, purpose }) => [startsAt.toISOString(), endsAt.toISOString(), purpose])
      .sort();
  };
  const span = (from: string, to: string, reason = "Maintenance") => [
    new Date(at(from)).toISOString(),
    new Date(at(to)).toISOString(),
    reason,
  ];

  it.each([
    ["a larger one around it", ["13:00", "14:00"], ["12:00", "15:00"], ["12:00", "15:00"]],
    ["one that starts later", ["13:00", "15:00"], ["14:00", "16:00"], ["13:00", "16:00"]],
    ["one that starts earlier", ["14:00", "16:00"], ["13:00", "15:00"], ["13:00", "16:00"]],
    ["a smaller one inside it", ["12:00", "15:00"], ["13:00", "14:00"], ["12:00", "15:00"]],
    ["the same time", ["12:00", "15:00"], ["12:00", "15:00"], ["12:00", "15:00"]],
  ])("merges a block with %s", async (_name, first, second, result) => {
    for (const [from = "", to = ""] of [first, second]) await block(admin, from, to).expect(200);
    expect(await blocksOf(hall)).toEqual([span(result[0] ?? "", result[1] ?? "")]);
  });

  it("joins several blocks, keeps every reason once, and works per room", async () => {
    await block(admin, "10:00", "12:00", [hall], "Painting").expect(200);
    await block(admin, "14:00", "16:00", [hall], "Power cut").expect(200);
    await block(admin, "11:00", "15:00", [hall, studio], "Painting").expect(200);
    expect(await blocksOf(hall)).toEqual([span("10:00", "16:00", "Painting; Power cut")]);
    expect(await blocksOf(studio)).toEqual([span("11:00", "15:00", "Painting")]);
  });

  it("does not merge blocks that only touch", async () => {
    await block(admin, "10:00", "12:00").expect(200);
    await block(admin, "12:00", "13:00").expect(200);
    expect(await blocksOf(hall)).toEqual([span("10:00", "12:00"), span("12:00", "13:00")]);
  });

  it("leaves the old block alone while the admin has not agreed to cancel bookings", async () => {
    await block(admin, "10:00", "12:00").expect(200);
    await post(coordinator, `/${await ask("13:00", "14:00")}/approve`).expect(200);
    expect((await block(admin, "11:00", "15:00").expect(200)).body.blocked).toBe(false);
    expect(await blocksOf(hall)).toEqual([span("10:00", "12:00")]);
  });

  it("leaves finished bookings alone when a block starts in the past", async () => {
    const hour = 60 * 60 * 1000;
    const now = Date.now();
    await db.update(festSettings).set({ bookingsOpenAt: new Date(now - 10 * hour) });
    const id = await ask("10:00", "12:00");
    await post(coordinator, `/${id}/approve`).expect(200);
    await db.update(bookings).set({ startsAt: new Date(now - 3 * hour), endsAt: new Date(now - 2 * hour) }).where(eq(bookings.id, id));
    const times = { startsAt: new Date(now - 4 * hour).toISOString(), endsAt: new Date(now + hour).toISOString() };
    const reply = await post(admin, "/blocks", { venueIds: [hall], ...times, reason: "Power cut", cancelIds: [] }).expect(200);
    expect(reply.body.blocked).toBe(true);
    expect(await statusOf(id)).toBe("approved");
  });

  it("never leaves both when a block and an approval arrive together", async () => {
    const id = await ask("10:00", "12:00");
    await Promise.all([block(admin, "10:00", "12:00"), post(coordinator, `/${id}/approve`)]);
    const kept = await db.select().from(bookings).where(inArray(bookings.status, ["approved", "blocked"]));
    expect(kept).toHaveLength(1);
  });

  it("refuses wrong details", async () => {
    await block(admin, "12:00", "10:00").expect(400);
    await block(admin, "10:00", "12:00", []).expect(400);
    await block(admin, "10:00", "12:00", [hall], " ").expect(400);
    await block(admin, "10:00", "12:00", [hall, crypto.randomUUID()]).expect(404);
    await post(admin, "/blocks", { venueIds: [hall], startsAt: at("10:00", "2020-01-01"), endsAt: at("11:00"), reason: "Early", cancelIds: [] }).expect(400);
  });

  it("frees the time when unblocked, and never deletes a real booking", async () => {
    await block(admin, "10:00", "12:00").expect(200);
    const [blocked] = await db.select().from(bookings);
    await unblock(admin, blocked?.id ?? "").expect(200);
    await unblock(admin, blocked?.id ?? "").expect(404);
    const id = await ask("10:00", "12:00");
    await unblock(admin, id).expect(404);
    await post(coordinator, `/${id}/approve`).expect(200);
  });
});

describe("people with bookings", () => {
  it("cannot be removed, so the history keeps their name", async () => {
    await ask("10:00", "12:00");
    const [requester] = await db.select().from(users).where(eq(users.email, "club@example.com"));
    const admin = await loginAs("admin", "admin@example.com");
    const reply = await request(app)
      .post("/api/members/remove")
      .set("Cookie", admin)
      .send({ userIds: [requester?.id] })
      .expect(200);
    expect(reply.body).toMatchObject([{ status: "failed" }]);
    expect(await db.select().from(bookings)).toHaveLength(1);
  });
});
