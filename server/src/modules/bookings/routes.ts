import { bookingWindowSchema, changeBookingSettingsSchema, newBlockSchema, newBookingSchema, rejectBookingSchema } from "@fest/shared";
import { type Request, Router } from "express";
import { z } from "zod";
import { requirePermission, userOf } from "../../middleware/auth";
import {
  addBooking,
  blockRooms,
  cancelBooking,
  decideBooking,
  getRules,
  getSettings,
  listCalendar,
  listDecided,
  listOwn,
  listWaiting,
  saveSettings,
  saveWindow,
  unblockRoom,
} from "./bookings";

// app.ts already checks that the person is logged in before anything here runs.
export const bookingsRouter = Router();

const canRequest = requirePermission("canRequestRooms");
const canApprove = requirePermission("canApproveBookings");
// Only admins can have this permission, see isLocked.
const isAdmin = requirePermission("canManageUsers");

// An id that is not even a uuid cannot belong to any booking.
bookingsRouter.param("id", (_req, res, next, id) => {
  if (z.uuid().safeParse(id).success) return next();
  res.status(404).json({ error: "This booking no longer exists" });
});

bookingsRouter.get("/calendar", async (req, res) => {
  res.json(await listCalendar(userOf(req)));
});

bookingsRouter.get("/window", async (_req, res) => {
  res.json(await getRules());
});

bookingsRouter.patch("/window", isAdmin, async (req, res) => {
  const body = bookingWindowSchema.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.issues[0]?.message ?? "Check the times" });
    return;
  }
  res.json({ bookingsOutside: await saveWindow(body.data) });
});

bookingsRouter.get("/settings", isAdmin, async (_req, res) => {
  res.json(await getSettings());
});

bookingsRouter.patch("/settings", isAdmin, async (req, res) => {
  const body = changeBookingSettingsSchema.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.issues[0]?.message ?? "Check the settings" });
    return;
  }
  const outcome = await saveSettings(body.data);
  if (outcome.ok) res.json(null);
  else res.status(outcome.status).json({ error: outcome.error });
});

bookingsRouter.post("/", canRequest, async (req, res) => {
  const body = newBookingSchema.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.issues[0]?.message ?? "Check the details" });
    return;
  }
  const outcome = await addBooking(userOf(req).id, body.data);
  if (outcome.ok) res.status(201).json({ id: outcome.id });
  else res.status(outcome.status).json({ error: outcome.error });
});

bookingsRouter.post("/blocks", isAdmin, async (req, res) => {
  const body = newBlockSchema.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.issues[0]?.message ?? "Check the details" });
    return;
  }
  const outcome = await blockRooms(userOf(req).id, body.data);
  if (outcome.ok) res.json({ blocked: outcome.blocked, inTheWay: outcome.inTheWay });
  else res.status(outcome.status).json({ error: outcome.error });
});

bookingsRouter.delete("/blocks/:id", isAdmin, async (req: Request<{ id: string }>, res) => {
  if (await unblockRoom(req.params.id)) res.json(null);
  else res.status(404).json({ error: "This room is no longer blocked at that time" });
});

bookingsRouter.get("/mine", canRequest, async (req, res) => {
  res.json(await listOwn(userOf(req).id));
});

bookingsRouter.get("/waiting", canApprove, async (_req, res) => {
  res.json(await listWaiting());
});

bookingsRouter.get("/decided", canApprove, async (_req, res) => {
  res.json(await listDecided());
});

bookingsRouter.post("/:id/approve", canApprove, async (req: Request<{ id: string }>, res) => {
  const outcome = await decideBooking(req.params.id, userOf(req as Request).id, { status: "approved" });
  if (outcome.ok) res.json(null);
  else res.status(outcome.status).json({ error: outcome.error });
});

bookingsRouter.post("/:id/reject", canApprove, async (req: Request<{ id: string }>, res) => {
  const body = rejectBookingSchema.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.issues[0]?.message ?? "Give a reason" });
    return;
  }
  const decision = { status: "rejected" as const, reason: body.data.reason };
  const outcome = await decideBooking(req.params.id, userOf(req as Request).id, decision);
  if (outcome.ok) res.json(null);
  else res.status(outcome.status).json({ error: outcome.error });
});

// No permission needed: someone who loses the permission can still give a room back.
bookingsRouter.post("/:id/cancel", async (req, res) => {
  const outcome = await cancelBooking(req.params.id, userOf(req).id);
  if (outcome.ok) res.json(null);
  else res.status(outcome.status).json({ error: outcome.error });
});
