import { approveBookingSchema, bookingWindowSchema, changeBookingSettingsSchema, deleteBookingSchema, newBlockSchema, newBookingSchema, rejectBookingSchema } from "@fest/shared";
import { type Request, Router } from "express";
import { z } from "zod";
import { requirePermission, userOf } from "../../middleware/auth";
import { badRequest, refused } from "../../outcome";
import {
  addBooking,
  blockRooms,
  cancelBooking,
  decideBooking,
  deleteBooking,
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

bookingsRouter.get("/calendar", requirePermission("canRequestRooms", "canApproveBookings"), async (req, res) => {
  res.json(await listCalendar(userOf(req)));
});

bookingsRouter.get("/window", async (_req, res) => {
  res.json(await getRules());
});

bookingsRouter.patch("/window", isAdmin, async (req, res) => {
  const body = bookingWindowSchema.safeParse(req.body);
  if (!body.success) return badRequest(res, body.error);
  res.json({ bookingsOutside: await saveWindow(body.data) });
});

bookingsRouter.get("/settings", isAdmin, async (_req, res) => {
  res.json(await getSettings());
});

bookingsRouter.patch("/settings", isAdmin, async (req, res) => {
  const body = changeBookingSettingsSchema.safeParse(req.body);
  if (!body.success) return badRequest(res, body.error);
  const outcome = await saveSettings(body.data);
  if (outcome.ok) res.json(null);
  else refused(res, outcome);
});

bookingsRouter.post("/", canRequest, async (req, res) => {
  const body = newBookingSchema.safeParse(req.body);
  if (!body.success) return badRequest(res, body.error);
  const outcome = await addBooking(userOf(req).id, body.data);
  if (outcome.ok) res.status(201).json({ id: outcome.id });
  else refused(res, outcome);
});

bookingsRouter.post("/blocks", isAdmin, async (req, res) => {
  const body = newBlockSchema.safeParse(req.body);
  if (!body.success) return badRequest(res, body.error);
  const outcome = await blockRooms(userOf(req).id, body.data);
  if (outcome.ok) res.json({ blocked: outcome.blocked, inTheWay: outcome.inTheWay });
  else refused(res, outcome);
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
  const body = approveBookingSchema.safeParse(req.body ?? {});
  if (!body.success) return badRequest(res, body.error);
  const decision = { status: "approved" as const, note: body.data.note ?? null };
  const outcome = await decideBooking(req.params.id, userOf(req as Request).id, decision);
  if (outcome.ok) res.json(null);
  else refused(res, outcome);
});

bookingsRouter.post("/:id/reject", canApprove, async (req: Request<{ id: string }>, res) => {
  const body = rejectBookingSchema.safeParse(req.body);
  if (!body.success) return badRequest(res, body.error);
  const decision = { status: "rejected" as const, reason: body.data.reason };
  const outcome = await decideBooking(req.params.id, userOf(req as Request).id, decision);
  if (outcome.ok) res.json(null);
  else refused(res, outcome);
});

// An approved booking of someone else. Its event stays, without a room.
bookingsRouter.post("/:id/delete", canApprove, async (req: Request<{ id: string }>, res) => {
  const body = deleteBookingSchema.safeParse(req.body);
  if (!body.success) return badRequest(res, body.error);
  const outcome = await deleteBooking(req.params.id, userOf(req as Request).id, body.data.reason);
  if (outcome.ok) res.json(null);
  else refused(res, outcome);
});

// No permission needed: someone who loses the permission can still give a room back.
bookingsRouter.post("/:id/cancel", async (req, res) => {
  const outcome = await cancelBooking(req.params.id, userOf(req).id);
  if (outcome.ok) res.json(null);
  else refused(res, outcome);
});
