import { checkInSchema, newPassSchema } from "@fest/shared";
import { type Request, Router } from "express";
import { z } from "zod";
import { requirePermission, userOf } from "../../middleware/auth";
import { checkIn, getGate, listGates } from "./gate";
import { getPass, listPasses, returnPass } from "./passes";

// app.ts already checks that the person is logged in before anything here runs.
export const passesRouter = Router();

const canGet = requirePermission("canGetPasses");

passesRouter.param("id", (_req, res, next, id) => {
  if (z.uuid().safeParse(id).success) return next();
  res.status(404).json({ error: "Not found" });
});

// Not only for people who can get passes themselves: a club can add anyone to a private event.
passesRouter.get("/mine", async (req, res) => {
  res.json(await listPasses(userOf(req).id));
});

passesRouter.post("/", canGet, async (req, res) => {
  const body = newPassSchema.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.issues[0]?.message ?? "Choose an event" });
    return;
  }
  const outcome = await getPass(userOf(req).id, body.data);
  if (outcome.ok) res.json({ id: outcome.id });
  else res.status(outcome.status).json({ error: outcome.error });
});

// No permission needed: someone who loses the permission can still give a pass back.
passesRouter.delete("/:id", async (req: Request<{ id: string }>, res) => {
  const outcome = await returnPass(userOf(req as Request).id, req.params.id);
  if (outcome.ok) res.json(null);
  else res.status(outcome.status).json({ error: outcome.error });
});

// Nobody needs a permission from here on: what counts is whether the event is theirs, or whether
// its club added them as a helper.
passesRouter.get("/gates", async (req, res) => {
  res.json(await listGates(userOf(req).id));
});

passesRouter.get("/gates/:id", async (req: Request<{ id: string }>, res) => {
  const gate = await getGate(userOf(req as Request).id, req.params.id);
  if (gate) res.json(gate);
  else res.status(404).json({ error: "You cannot check people in for this event, or it is over" });
});

passesRouter.post("/check-in", async (req, res) => {
  const body = checkInSchema.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.issues[0]?.message ?? "This is not an event pass" });
    return;
  }
  const outcome = await checkIn(userOf(req).id, body.data);
  if (outcome.ok) res.json(outcome.person);
  else res.status(outcome.status).json({ error: outcome.error });
});
