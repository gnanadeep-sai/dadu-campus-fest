import { importVenuesSchema, newVenueSchema } from "@fest/shared";
import { type Request, Router } from "express";
import { z } from "zod";
import { requirePermission } from "../../middleware/auth";
import { addVenue, changeVenue, importVenues, listVenues } from "./venues";

// app.ts already checks that the person is logged in before anything here runs.
export const venuesRouter = Router();

// Only admins can have this permission, see isLocked.
const isAdmin = requirePermission("canManageUsers");
const firstProblem = (error: z.ZodError) => ({ error: error.issues[0]?.message ?? "Check the details" });

venuesRouter.param("id", (_req, res, next, id) => {
  if (z.uuid().safeParse(id).success) return next();
  res.status(404).json({ error: "This venue no longer exists" });
});

venuesRouter.get("/", async (_req, res) => {
  res.json(await listVenues());
});

venuesRouter.post("/", isAdmin, async (req, res) => {
  const body = newVenueSchema.safeParse(req.body);
  if (!body.success) {
    res.status(400).json(firstProblem(body.error));
    return;
  }
  const outcome = await addVenue(body.data);
  if (outcome.ok) res.status(201).json({ id: outcome.id });
  else res.status(outcome.status).json({ error: outcome.error });
});

venuesRouter.patch("/:id", isAdmin, async (req: Request<{ id: string }>, res) => {
  const body = newVenueSchema.safeParse(req.body);
  if (!body.success) {
    res.status(400).json(firstProblem(body.error));
    return;
  }
  const outcome = await changeVenue(req.params.id, body.data);
  if (outcome.ok) res.json({ bookingsTooLarge: outcome.bookingsTooLarge });
  else res.status(outcome.status).json({ error: outcome.error });
});

venuesRouter.post("/import", isAdmin, async (req, res) => {
  const body = importVenuesSchema.safeParse(req.body);
  if (!body.success) {
    res.status(400).json(firstProblem(body.error));
    return;
  }
  const outcome = await importVenues(body.data.csv);
  if ("error" in outcome) res.status(400).json({ error: outcome.error });
  else res.json(outcome.results);
});
