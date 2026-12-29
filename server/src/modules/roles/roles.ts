import { permissionsSchema, type Role } from "@fest/shared";
import { and, count, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../../db";
import { roles, users } from "../../db/schema";

// Roles in the order they are shown everywhere: admins first, students last,
// and roles added by an admin in between, by name.
export const roleOrder = [
  sql`case ${roles.name}
    when 'admin' then 1
    when 'coordinator' then 2
    when 'security' then 3
    when 'vendor' then 4
    when 'club' then 5
    when 'attendee' then 7
    when 'student' then 8
    else 6
  end`,
  sql`lower(${roles.name})`,
];

// LEFT JOIN keeps roles that nobody has, with a count of 0.
const rolesWithCount = () =>
  db
    .select({ role: roles, memberCount: count(users.id) })
    .from(roles)
    .leftJoin(users, and(eq(users.roleId, roles.id), isNull(users.removedAt)))
    .groupBy(roles.id);

const toRole = ({ role, memberCount }: { role: typeof roles.$inferSelect; memberCount: number }): Role => ({
  id: role.id,
  name: role.name,
  builtIn: role.builtIn,
  memberCount,
  permissions: permissionsSchema.parse(role),
});

export async function listRoles(): Promise<Role[]> {
  return (await rolesWithCount().orderBy(...roleOrder)).map(toRole);
}

export async function findRole(id: unknown): Promise<Role | undefined> {
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return undefined;
  const [row] = await rolesWithCount().where(eq(roles.id, parsed.data));
  return row && toRole(row);
}
