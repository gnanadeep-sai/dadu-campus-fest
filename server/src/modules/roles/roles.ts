import { permissionsSchema, type Role } from "@fest/shared";
import { asc, count, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "../../db";
import { roles, users } from "../../db/schema";

// LEFT JOIN keeps roles that nobody has, with a count of 0.
const rolesWithCount = () =>
  db
    .select({ role: roles, memberCount: count(users.id) })
    .from(roles)
    .leftJoin(users, eq(users.roleId, roles.id))
    .groupBy(roles.id);

const toRole = ({ role, memberCount }: { role: typeof roles.$inferSelect; memberCount: number }): Role => ({
  id: role.id,
  name: role.name,
  builtIn: role.builtIn,
  memberCount,
  permissions: permissionsSchema.parse(role),
});

export async function listRoles(): Promise<Role[]> {
  return (await rolesWithCount().orderBy(desc(roles.builtIn), asc(roles.name))).map(toRole);
}

export async function findRole(id: unknown): Promise<Role | undefined> {
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return undefined;
  const [row] = await rolesWithCount().where(eq(roles.id, parsed.data));
  return row && toRole(row);
}
