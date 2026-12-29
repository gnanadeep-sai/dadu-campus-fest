import { byHandSchema, confirmPlanSchema, moveBookingSchema, newFlexibleRequestSchema, rejectBookingSchema, type SearchLine, searchPlanSchema } from "@fest/shared";
import { type Request, Router } from "express";
import { z } from "zod";
import { requirePermission, userOf } from "../../middleware/auth";
import { badRequest, refused } from "../../outcome";
import { moveBooking } from "./move";
import { confirmPlan, makeDraft, setByHand } from "./plan";
import { addRequest, listOwnRequests, listWaitingRequests, rejectRequest, wishesOf, withdrawRequest } from "./requests";

export const allotmentRouter = Router();

const canRequest = requirePermission("canRequestRooms");
const canApprove = requirePermission("canApproveBookings");

allotmentRouter.param("id", (_req, res, next, id) => {
  if (z.uuid().safeParse(id).success) return next();
  res.status(404).json({ error: "This request no longer exists" });
});

// The id is that of the booking.
allotmentRouter.get("/bookings/:id/wishes", canApprove, async (req: Request<{ id: string }>, res) => {
  const wishes = await wishesOf(req.params.id);
  if (wishes) res.json(wishes);
  else res.status(404).json({ error: "The club asked for exactly this room and time" });
});

allotmentRouter.post("/bookings/:id/move", canApprove, async (req: Request<{ id: string }>, res) => {
  const body = moveBookingSchema.safeParse(req.body);
  if (!body.success) return badRequest(res, body.error);
  const outcome = await moveBooking(req.params.id, userOf(req as Request).id, body.data);
  if (outcome.ok) res.json(null);
  else refused(res, outcome);
});

allotmentRouter.get("/requests/mine", canRequest, async (req, res) => {
  res.json(await listOwnRequests(userOf(req).id));
});

allotmentRouter.get("/requests/waiting", canApprove, async (_req, res) => {
  res.json(await listWaitingRequests());
});

allotmentRouter.post("/requests", canRequest, async (req, res) => {
  const body = newFlexibleRequestSchema.safeParse(req.body);
  if (!body.success) return badRequest(res, body.error);
  const outcome = await addRequest(userOf(req).id, body.data);
  if (outcome.ok) res.status(201).json({ id: outcome.id });
  else refused(res, outcome);
});

// No permission needed: someone who loses the permission can still take a request back.
allotmentRouter.post("/requests/:id/withdraw", async (req, res) => {
  const outcome = await withdrawRequest(req.params.id, userOf(req).id);
  if (outcome.ok) res.json(null);
  else refused(res, outcome);
});

allotmentRouter.post("/requests/:id/reject", canApprove, async (req: Request<{ id: string }>, res) => {
  const body = rejectBookingSchema.safeParse(req.body);
  if (!body.success) return badRequest(res, body.error);
  const outcome = await rejectRequest(req.params.id, userOf(req as Request).id, body.data.reason);
  if (outcome.ok) res.json(null);
  else refused(res, outcome);
});

allotmentRouter.post("/requests/:id/by-hand", canApprove, async (req: Request<{ id: string }>, res) => {
  const body = byHandSchema.safeParse(req.body);
  if (!body.success) return badRequest(res, body.error);
  const outcome = await setByHand(req.params.id, userOf(req as Request).id, body.data);
  if (outcome.ok) res.json(null);
  else refused(res, outcome);
});

// A search keeps the processor busy, so there is only one at a time.
let searching = false;

// Answers with one line of JSON at a time: the progress, and at the end the draft.
allotmentRouter.post("/search", canApprove, async (req, res) => {
  const body = searchPlanSchema.safeParse(req.body);
  if (!body.success) return badRequest(res, body.error);
  if (searching) {
    res.status(409).json({ error: "Another search is running. Try again in a few seconds" });
    return;
  }
  searching = true;
  try {
    const send = (line: SearchLine) => res.write(`${JSON.stringify(line)}\n`);
    const draft = await makeDraft({
      ...body.data,
      coordinatorId: userOf(req).id,
      onProgress: (progress) => {
        if (!res.headersSent) res.type("application/x-ndjson");
        send({ type: "progress", ...progress });
      },
      isStopped: () => res.closed, // the coordinator pressed Stop or left the page
    });
    if (!res.headersSent) res.type("application/x-ndjson");
    send({ type: "draft", draft });
    res.end();
  } finally {
    searching = false;
  }
});

allotmentRouter.post("/confirm", canApprove, async (req, res) => {
  const body = confirmPlanSchema.safeParse(req.body);
  if (!body.success) return badRequest(res, body.error);
  const outcome = await confirmPlan(userOf(req).id, body.data);
  if (outcome.ok) res.json(null);
  else refused(res, outcome);
});
