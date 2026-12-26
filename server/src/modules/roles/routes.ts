import {
  addMembersSchema,
  changePermissionSchema,
  importMembersSchema,
  isLocked,
  newRoleSchema,
} from "@fest/shared";
import { eq } from "drizzle-orm";
import { type Response, Router } from "express";
import { z } from "zod";
import { db } from "../../db";
import { dbErrorCode, STILL_IN_USE, UNIQUE_VIOLATION } from "../../db/errors";
import { roles } from "../../db/schema";
import { importMembers } from "./import";
import { addMembers, listMembers, removeMember } from "./members";
import { findRole, listRoles } from "./roles";

// app.ts already checks that the person may manage users before anything here runs.
export const rolesRouter = Router();

const fail = (res: Response, status: number, error: string) => {
  res.status(status).json({ error });
};
const ROLE_GONE = "This role no longer exists";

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
  const outcome = await importMembers(body.data.csv);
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
  const search = z.string().trim().max(100).catch("").parse(req.query.search);
  res.json(await listMembers(role.id, search));
});

rolesRouter.post("/:id/members", async (req, res) => {
  const body = addMembersSchema.safeParse(req.body);
  if (!body.success) return fail(res, 400, body.error.issues[0]?.message ?? "Invalid emails");
  const role = await findRole(req.params.id);
  if (!role) return fail(res, 404, ROLE_GONE);
  if (role.name === "admin") return fail(res, 403, "Admins are set in the server settings");
  res.json(await addMembers(role, body.data.emails));
});

rolesRouter.delete("/:id/members/:userId", async (req, res) => {
  const role = await findRole(req.params.id);
  if (!role) return fail(res, 404, ROLE_GONE);
  if (role.name === "admin") return fail(res, 403, "Admins are set in the server settings");
  if (role.name === "student") {
    return fail(res, 403, "Everyone with a BITS email is a student. Give them another role instead");
  }
  const userId = z.uuid().safeParse(req.params.userId);
  if (!userId.success || !(await removeMember(role, userId.data))) {
    return fail(res, 404, "This person no longer has this role");
  }
  res.json(null);
});
