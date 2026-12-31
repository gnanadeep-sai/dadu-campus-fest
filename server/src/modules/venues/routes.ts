import { deleteVenueSchema, importVenuesSchema, newVenueSchema } from "@fest/shared";
import { type Request, Router } from "express";
import { z } from "zod";
import { requirePermission, userOf } from "../../middleware/auth";
import { badRequest, refused } from "../../outcome";
import { addVenue, changeVenue, deleteVenue, importVenues, listVenues, usesOf } from "./venues";

export const venuesRouter = Router();

// Only admins can have this permission, see isLocked.
const isAdmin = requirePermission("canManageUsers");

venuesRouter.param("id", (_req, res, next, id) => {
  if (z.uuid().safeParse(id).success) return next();
  res.status(404).json({ error: "This room no longer exists" });
});

// For the calendar and for asking for a room. Everyone else sees the room of each event in the schedule.
venuesRouter.get("/", requirePermission("canRequestRooms", "canApproveBookings"), async (_req, res) => {
  res.json(await listVenues());
});

venuesRouter.post("/", isAdmin, async (req, res) => {
  const body = newVenueSchema.safeParse(req.body);
  if (!body.success) return badRequest(res, body.error);
  const outcome = await addVenue(body.data);
  if (outcome.ok) res.status(201).json({ id: outcome.id });
  else refused(res, outcome);
});

venuesRouter.patch("/:id", isAdmin, async (req: Request<{ id: string }>, res) => {
  const body = newVenueSchema.safeParse(req.body);
  if (!body.success) return badRequest(res, body.error);
  const outcome = await changeVenue(req.params.id, body.data);
  if (outcome.ok) res.json({ bookingsTooLarge: outcome.bookingsTooLarge });
  else refused(res, outcome);
});

venuesRouter.get("/:id/uses", isAdmin, async (req: Request<{ id: string }>, res) => {
  const outcome = await usesOf(req.params.id);
  if (!outcome.ok) return refused(res, outcome);
  const { ok: _ok, ...uses } = outcome;
  res.json(uses);
});

venuesRouter.post("/:id/delete", isAdmin, async (req: Request<{ id: string }>, res) => {
  const body = deleteVenueSchema.safeParse(req.body);
  if (!body.success) return badRequest(res, body.error);
  const outcome = await deleteVenue(req.params.id, userOf(req as Request).id, body.data.cancelIds);
  if (outcome.ok) res.json({ deleted: outcome.deleted });
  else refused(res, outcome);
});

venuesRouter.post("/import", isAdmin, async (req, res) => {
  const body = importVenuesSchema.safeParse(req.body);
  if (!body.success) return badRequest(res, body.error);
  const outcome = await importVenues(body.data.csv);
  if ("error" in outcome) res.status(400).json({ error: outcome.error });
  else res.json(outcome.results);
});
