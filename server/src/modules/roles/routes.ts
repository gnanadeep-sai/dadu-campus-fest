import { addMembersSchema, changePermissionSchema, chooseNameSchema, changeRolesSchema, entryTimesSchema, importMembersSchema, isLocked, LIMITS, pageNumber, permissionLabels, newRoleSchema, selectedPeopleSchema } from "@fest/shared";
import { and, eq, isNotNull, ne } from "drizzle-orm";
import { type Request, type Response, Router } from "express";
import { z } from "zod";
import { db } from "../../db";
import { dbErrorCode, STILL_IN_USE, UNIQUE_VIOLATION } from "../../db/errors";
import { roles, users } from "../../db/schema";
import { record } from "../activity/record";
import { isDemoAdmin } from "../auth/demo";
import { changeTimes } from "../main-gate/attendees";
import { importMembers } from "./import";
import { ADMINS_IN_SETTINGS, addMembers, changeRoles, listMembers, removePeople, renameMember } from "./members";
import { findRole, listRoles } from "./roles";

// app.ts already checks that the person may manage users before anything here runs.
export const rolesRouter = Router();

const fail = (res: Response, status: number, error: string) => {
  res.status(status).json({ error });
};
const madeUpOnly = (req: Request) => isDemoAdmin(req.user?.email ?? "");
const ROLE_GONE = "This role no longer exists";

// Anything odd in the address falls back to a sensible value instead of an error.
const listQuerySchema = z.object({
  search: z.string().trim().max(LIMITS.search).catch(""),
  page: pageNumber,
  // Several role ids separated by commas
  roles: z
    .string()
    .transform((ids) => ids.split(","))
    .pipe(z.array(z.uuid()).max(100))
    .catch([]),
});

rolesRouter.get("/", async (_req, res) => {
  res.json(await listRoles());
});

rolesRouter.post("/", async (req, res) => {
  const body = newRoleSchema.safeParse(req.body);
  if (!body.success) return fail(res, 400, body.error.issues[0]?.message ?? "Invalid role");
  try {
    const created = await db.transaction(async (tx) => {
      const [role] = await tx.insert(roles).values({ name: body.data.name }).returning({ id: roles.id });
      await record(tx, { action: "roles.add", details: body.data.name });
      return role;
    });
    res.status(201).json(await findRole(created?.id));
  } catch (err) {
    if (dbErrorCode(err) !== UNIQUE_VIOLATION) throw err;
    fail(res, 409, "A role with this name already exists");
  }
});

rolesRouter.post("/import", async (req, res) => {
  const body = importMembersSchema.safeParse(req.body);
  if (!body.success) return fail(res, 400, body.error.issues[0]?.message ?? "Invalid file");
  const outcome = await importMembers(body.data.csv, madeUpOnly(req));
  if ("error" in outcome) return fail(res, 400, outcome.error);
  res.json(outcome.results);
});

// Changes one switch at a time, so two admins editing together do not undo each other.
rolesRouter.patch("/:id", async (req, res) => {
  const body = changePermissionSchema.safeParse(req.body);
  if (!body.success) return fail(res, 400, "Invalid permission change");
  const role = await findRole(req.params.id);
  if (!role) return fail(res, 404, ROLE_GONE);

  const { permission, allowed } = body.data;
  if (isLocked(role.name, permission)) {
    return fail(res, 403, "This permission cannot be changed for this role");
  }
  await db.transaction(async (tx) => {
    // Only if it is different, so that pressing it twice is one line in the log.
    const changed = await tx.update(roles).set({ [permission]: allowed }).where(and(eq(roles.id, role.id), ne(roles[permission], allowed))).returning({ id: roles.id });
    const say = (on: boolean) => (on ? "Allowed" : "Not allowed");
    if (changed.length > 0) await record(tx, { action: "roles.permission", details: role.name, changes: [{ what: permissionLabels[permission], before: say(!allowed), after: say(allowed) }] });
  });
  const updated = await findRole(role.id);
  if (!updated) return fail(res, 404, ROLE_GONE);
  res.json(updated);
});

rolesRouter.delete("/:id", async (req, res) => {
  const role = await findRole(req.params.id);
  if (!role) return fail(res, 404, ROLE_GONE);
  if (role.builtIn) return fail(res, 403, "Built-in roles cannot be deleted");
  try {
    await db.transaction(async (tx) => {
      // Removed people are not in any list, so they must not be in the way. If they are added back,
      // they get a role again anyway.
      const [attendee] = await tx.select({ id: roles.id }).from(roles).where(eq(roles.name, "attendee"));
      if (attendee) await tx.update(users).set({ roleId: attendee.id }).where(and(eq(users.roleId, role.id), isNotNull(users.removedAt)));
      await tx.delete(roles).where(eq(roles.id, role.id));
      await record(tx, { action: "roles.delete", details: role.name });
    });
    res.json(null);
  } catch (err) {
    if (!STILL_IN_USE.includes(dbErrorCode(err) ?? "")) throw err;
    fail(res, 409, "Some people still have this role. Move or remove them first");
  }
});

rolesRouter.post("/:id/members", async (req, res) => {
  const body = addMembersSchema.safeParse(req.body);
  if (!body.success) return fail(res, 400, body.error.issues[0]?.message ?? "Invalid emails");
  const role = await findRole(req.params.id);
  if (!role) return fail(res, 404, ROLE_GONE);
  if (role.name === "admin") return fail(res, 403, ADMINS_IN_SETTINGS);
  res.json(await addMembers(role, body.data.emails, madeUpOnly(req)));
});

// Everyone, whatever their role. app.ts guards this router in the same way.
export const membersRouter = Router();

membersRouter.get("/", async (req, res) => {
  const { search, page, roles: roleIds } = listQuerySchema.parse(req.query);
  res.json(await listMembers({ madeUpOnly: madeUpOnly(req), search, page, roleIds }));
});

membersRouter.post("/change-role", async (req, res) => {
  const body = changeRolesSchema.safeParse(req.body);
  if (!body.success) return fail(res, 400, body.error.issues[0]?.message ?? "Invalid selection");
  const role = await findRole(body.data.roleId);
  if (!role) return fail(res, 404, ROLE_GONE);
  if (role.name === "admin") return fail(res, 403, ADMINS_IN_SETTINGS);
  res.json(await changeRoles(role, body.data.userIds, madeUpOnly(req)));
});

membersRouter.patch("/:id/name", async (req: Request<{ id: string }>, res) => {
  if (!z.uuid().safeParse(req.params.id).success) return fail(res, 404, "This person no longer exists");
  const body = chooseNameSchema.safeParse(req.body);
  if (!body.success) return fail(res, 400, body.error.issues[0]?.message ?? "Check the name");
  const problem = await renameMember(req.params.id, body.data.displayName, madeUpOnly(req as Request));
  if (problem) return fail(res, problem.status, problem.error);
  res.json(null);
});

membersRouter.patch("/:id/entry-times", async (req: Request<{ id: string }>, res) => {
  const body = entryTimesSchema.safeParse(req.body);
  if (!body.success) return fail(res, 400, body.error.issues[0]?.message ?? "Check the times");
  const found = z.uuid().safeParse(req.params.id).success && (await changeTimes(req.params.id, body.data, madeUpOnly(req as Request)));
  if (!found) return fail(res, 404, "This person is not an attendee any more");
  res.json(null);
});

membersRouter.post("/remove", async (req, res) => {
  const body = selectedPeopleSchema.safeParse(req.body);
  if (!body.success) return fail(res, 400, body.error.issues[0]?.message ?? "Invalid selection");
  res.json(await removePeople(body.data.userIds, madeUpOnly(req)));
});
