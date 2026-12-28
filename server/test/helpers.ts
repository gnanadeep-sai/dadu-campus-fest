import { eq, sql } from "drizzle-orm";
import request from "supertest";
import { app } from "../src/app";
import { db } from "../src/db";
import { bookings, events, roles, users } from "../src/db/schema";
import { createSession } from "../src/modules/auth/sessions";

export async function roleNamed(name: string) {
  const [role] = await db.select().from(roles).where(eq(roles.name, name));
  if (!role) throw new Error(`No role named ${name}`);
  return role;
}

// Creates a made-up person with this role and returns the cookie that logs them in.
export async function loginAs(roleName: string, email = `${crypto.randomUUID()}@example.com`) {
  const role = await roleNamed(roleName);
  const [user] = await db.insert(users).values({ email, displayName: email, roleId: role.id }).returning();
  if (!user) throw new Error("User was not created");
  return `session=${await createSession(user.id)}`;
}

// Every event with everything that belongs to it, and every booking. "cascade" also empties the
// wallet lines, because some of them are about passes.
export const clearEvents = () => db.execute(sql`truncate events, bookings cascade`);

export async function idOf(cookie: string): Promise<string> {
  return (await request(app).get("/api/auth/me").set("Cookie", cookie).expect(200)).body.id;
}

// An event straight in the database, without a room.
export async function addEventFor(organiserId: string, details: Partial<typeof events.$inferInsert> = {}): Promise<string> {
  const [added] = await db.insert(events).values({ organiserId, name: "Star Night", visibility: "public", ...details }).returning({ id: events.id });
  if (!added) throw new Error("The event was not added");
  return added.id;
}

// A request for one exact time, with an event of its own.
export async function addExactRequest(cookie: string, details: Omit<typeof bookings.$inferInsert, "requestedBy">): Promise<string> {
  const requestedBy = await idOf(cookie);
  const eventId = await addEventFor(requestedBy, { name: details.purpose });
  const [added] = await db.insert(bookings).values({ eventId, ...details, requestedBy }).returning({ id: bookings.id });
  if (!added) throw new Error("The request was not added");
  return added.id;
}
