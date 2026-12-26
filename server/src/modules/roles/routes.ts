import {
  addMembersSchema,
  changePermissionSchema,
  changeRolesSchema,
  importMembersSchema,
  isLocked,
  newRoleSchema,
  selectedPeopleSchema,
} from "@fest/shared";
import { eq } from "drizzle-orm";
import { type Request, type Response, Router } from "express";
import { z } from "zod";
import { db } from "../../db";
import { dbErrorCode, STILL_IN_USE, UNIQUE_VIOLATION } from "../../db/errors";
import { roles } from "../../db/schema";
import { isDemoAdmin } from "../auth/demo";
import { importMembers } from "./import";
import { ADMINS_IN_SETTINGS, addMembers, changeRoles, hasRole, listMembers, removePeople } from "./members";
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
  search: z.string().trim().max(100).catch(""),
  page: z.coerce.number().int().min(1).max(100_000).catch(1),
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
    const [created] = await db.insert(roles).values({ name: body.data.name }).returning({ id: roles.id });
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
  await db
    .update(roles)
    .set({ [permission]: allowed })
    .where(eq(roles.id, role.id));
  const updated = await findRole(role.id);
  if (!updated) return fail(res, 404, ROLE_GONE);
  res.json(updated);
});

rolesRouter.delete("/:id", async (req, res) => {
  const role = await findRole(req.params.id);
  if (!role) return fail(res, 404, ROLE_GONE);
  if (role.builtIn) return fail(res, 403, "Built-in roles cannot be deleted");
  try {
    await db.delete(roles).where(eq(roles.id, role.id));
    res.json(null);
  } catch (err) {
    if (!STILL_IN_USE.includes(dbErrorCode(err) ?? "")) throw err;
    fail(res, 409, "Some people still have this role. Move or remove them first");
  }
});

rolesRouter.get("/:id/members", async (req, res) => {
  const role = await findRole(req.params.id);
  if (!role) return fail(res, 404, ROLE_GONE);
  const { search, page } = listQuerySchema.parse(req.query);
  res.json(await listMembers({ madeUpOnly: madeUpOnly(req), roleIds: [role.id], search, page }));
});

rolesRouter.post("/:id/members", async (req, res) => {
  const body = addMembersSchema.safeParse(req.body);
  if (!body.success) return fail(res, 400, body.error.issues[0]?.message ?? "Invalid emails");
  const role = await findRole(req.params.id);
  if (!role) return fail(res, 404, ROLE_GONE);
  if (role.name === "admin") return fail(res, 403, ADMINS_IN_SETTINGS);
  res.json(await addMembers(role, body.data.emails, madeUpOnly(req)));
});

rolesRouter.delete("/:id/members/:userId", async (req, res) => {
  const role = await findRole(req.params.id);
  if (!role) return fail(res, 404, ROLE_GONE);
  const userId = z.uuid().safeParse(req.params.userId);
  const gone = "This person no longer has this role";
  if (!userId.success || !(await hasRole(role, userId.data))) return fail(res, 404, gone);
  const [result] = await removePeople([userId.data], madeUpOnly(req));
  if (!result) return fail(res, 404, gone);
  if (result.status === "failed") return fail(res, 403, result.message);
  res.json(null);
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

membersRouter.post("/remove", async (req, res) => {
  const body = selectedPeopleSchema.safeParse(req.body);
  if (!body.success) return fail(res, 400, body.error.issues[0]?.message ?? "Invalid selection");
  res.json(await removePeople(body.data.userIds, madeUpOnly(req)));
});
