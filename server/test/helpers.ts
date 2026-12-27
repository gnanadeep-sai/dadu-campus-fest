import { eq } from "drizzle-orm";
import request from "supertest";
import { app } from "../src/app";
import { db } from "../src/db";
import { bookings, roles, users } from "../src/db/schema";
import { createSession } from "../src/modules/auth/sessions";

export async function roleNamed(name: string) {
  const [role] = await db.select().from(roles).where(eq(roles.name, name));
  if (!role) throw new Error(`No role named ${name}`);
  return role;
}

// Creates a made-up person with this role and returns the cookie that logs them in.
export async function loginAs(roleName: string, email = `${crypto.randomUUID()}@example.com`) {
  const role = await roleNamed(roleName);
  const [user] = await db.insert(users).values({ email, roleId: role.id }).returning();
  if (!user) throw new Error("User was not created");
  return `session=${await createSession(user.id)}`;
}

// A request for one exact time. Clubs cannot make these any more, but old ones still have to work.
export async function addExactRequest(cookie: string, details: Omit<typeof bookings.$inferInsert, "requestedBy">): Promise<string> {
  const me = await request(app).get("/api/auth/me").set("Cookie", cookie).expect(200);
  const [added] = await db.insert(bookings).values({ ...details, requestedBy: me.body.id }).returning({ id: bookings.id });
  if (!added) throw new Error("The request was not added");
  return added.id;
}
