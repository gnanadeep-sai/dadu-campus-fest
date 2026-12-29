import { newAnnouncementSchema } from "@fest/shared";
import { type Request, Router } from "express";
import { z } from "zod";
import { userOf } from "../../middleware/auth";
import { listAnnouncements, post, remove } from "./announcements";

// app.ts already checks the login. Who may post what is checked in announcements.ts.
export const announcementsRouter = Router();
const uuid = z.uuid().optional().catch(undefined);

announcementsRouter.get("/", async (req, res) => {
  res.json(await listAnnouncements(userOf(req), uuid.parse(req.query.event)));
});

announcementsRouter.post("/", async (req, res) => {
  const body = newAnnouncementSchema.safeParse(req.body);
  if (!body.success) return void res.status(400).json({ error: body.error.issues[0]?.message ?? "Check the details" });
  const outcome = await post(userOf(req), body.data);
  if (outcome.ok) res.status(201).json({ id: outcome.id });
  else res.status(outcome.status).json({ error: outcome.error });
});

announcementsRouter.delete("/:id", async (req: Request<{ id: string }>, res) => {
  const id = uuid.parse(req.params.id);
  const outcome = id && (await remove(userOf(req as Request), id));
  if (outcome && outcome.ok) res.json(null);
  else res.status(404).json({ error: outcome ? outcome.error : "This announcement no longer exists" });
});
