import { eq } from "drizzle-orm";
import { db } from "../src/db";
import { roles, users } from "../src/db/schema";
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
