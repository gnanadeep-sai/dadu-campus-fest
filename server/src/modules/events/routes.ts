import { answerInvitationSchema, emailsSchema, eventDetailsSchema, guestDetailsSchema, openInvitationSchema, passesOpenSchema } from "@fest/shared";
import { type Request, type Response, Router } from "express";
import { z } from "zod";
import { requirePermission, userOf } from "../../middleware/auth";
import type { Refusal } from "../bookings/bookings";
import { addEvent, cancelEvent, changeEvent, getEvent, listOwn, listSchedule, listWithoutRoom, NO_EVENT, setPassesOpen } from "./events";
import { addGuest, answerInvitation, changeGuest, NO_INVITATION, readInvitation, removeGuest, replaceLink } from "./guests";
import { addHelpers, addPeople, removeHelper, removePerson } from "./people";

const badRequest = (res: Response, error: z.ZodError) =>
  void res.status(400).json({ error: error.issues[0]?.message ?? "Check the details" });
const refused = (res: Response, { status, error }: Refusal) => void res.status(status).json({ error });

// app.ts already checks that the person is logged in before anything in this router runs.
export const eventsRouter = Router();
const canManage = requirePermission("canManageEvents");

for (const name of ["id", "guestId", "passId", "userId"]) {
  eventsRouter.param(name, (_req, res, next, id) => {
    if (z.uuid().safeParse(id).success) return next();
    res.status(404).json({ error: NO_EVENT });
  });
}

eventsRouter.get("/", async (req, res) => {
  res.json(await listSchedule(userOf(req).id));
});

eventsRouter.get("/mine", canManage, async (req, res) => {
  res.json(await listOwn(userOf(req).id));
});

eventsRouter.post("/", canManage, async (req, res) => {
  const body = eventDetailsSchema.safeParse(req.body);
  if (!body.success) return badRequest(res, body.error);
  const outcome = await addEvent(userOf(req).id, body.data);
  if (outcome.ok) res.status(201).json({ id: outcome.id });
  else refused(res, outcome);
});

eventsRouter.get("/without-room", requirePermission("canApproveBookings"), async (_req, res) => {
  res.json(await listWithoutRoom());
});

type OneEvent = Request<{ id: string }>;
type OneGuest = Request<{ id: string; guestId: string }>;
const userId = (req: OneEvent | OneGuest) => userOf(req as Request).id;

eventsRouter.get("/:id", canManage, async (req: OneEvent, res) => {
  const event = await getEvent(userId(req), req.params.id);
  if (event) res.json(event);
  else res.status(404).json({ error: NO_EVENT });
});

eventsRouter.patch("/:id", canManage, async (req: OneEvent, res) => {
  const body = eventDetailsSchema.safeParse(req.body);
  if (!body.success) return badRequest(res, body.error);
  const outcome = await changeEvent(userId(req), req.params.id, body.data);
  if (outcome.ok) res.json(null);
  else refused(res, outcome);
});

eventsRouter.post("/:id/cancel", canManage, async (req: OneEvent, res) => {
  const outcome = await cancelEvent(userId(req), req.params.id);
  if (outcome.ok) res.json(null);
  else refused(res, outcome);
});

eventsRouter.post("/:id/passes-open", canManage, async (req: OneEvent, res) => {
  const body = passesOpenSchema.safeParse(req.body);
  if (!body.success) return badRequest(res, body.error);
  const outcome = await setPassesOpen(userId(req), req.params.id, body.data.open);
  if (outcome.ok) res.json(null);
  else refused(res, outcome);
});

// Who gets into a private event, and who helps scan at the gate. Both work the same way.
for (const [path, add] of [["people", addPeople], ["helpers", addHelpers]] as const) {
  eventsRouter.post(`/:id/${path}`, canManage, async (req: Request, res) => {
    const body = emailsSchema.safeParse(req.body);
    if (!body.success) return badRequest(res, body.error);
    const outcome = await add(userOf(req), String(req.params.id), body.data.emails);
    if (outcome.ok) res.json(outcome.results);
    else refused(res, outcome);
  });
}

eventsRouter.delete("/:id/people/:passId", canManage, async (req: Request<{ id: string; passId: string }>, res) => {
  const outcome = await removePerson(userOf(req as Request), req.params.id, req.params.passId);
  if (outcome.ok) res.json(null);
  else refused(res, outcome);
});

eventsRouter.delete("/:id/helpers/:userId", canManage, async (req: Request<{ id: string; userId: string }>, res) => {
  const outcome = await removeHelper(userOf(req as Request), req.params.id, req.params.userId);
  if (outcome.ok) res.json(null);
  else refused(res, outcome);
});

eventsRouter.post("/:id/guests", canManage, async (req: OneEvent, res) => {
  const body = guestDetailsSchema.safeParse(req.body);
  if (!body.success) return badRequest(res, body.error);
  const outcome = await addGuest(userId(req), req.params.id, body.data);
  if (outcome.ok) res.status(201).json({ code: outcome.code });
  else refused(res, outcome);
});

eventsRouter.patch("/:id/guests/:guestId", canManage, async (req: OneGuest, res) => {
  const body = guestDetailsSchema.safeParse(req.body);
  if (!body.success) return badRequest(res, body.error);
  const outcome = await changeGuest(userId(req), req.params.id, req.params.guestId, body.data);
  if (outcome.ok) res.json(null);
  else refused(res, outcome);
});

eventsRouter.post("/:id/guests/:guestId/link", canManage, async (req: OneGuest, res) => {
  const outcome = await replaceLink(userId(req), req.params.id, req.params.guestId);
  if (outcome.ok) res.json({ code: outcome.code });
  else refused(res, outcome);
});

eventsRouter.delete("/:id/guests/:guestId", canManage, async (req: OneGuest, res) => {
  const outcome = await removeGuest(userId(req), req.params.id, req.params.guestId);
  if (outcome.ok) res.json(null);
  else refused(res, outcome);
});

// Open to people without an account: the code is the proof. It travels in the body, because
// addresses end up in logs and browser histories.
export const invitationsRouter = Router();

invitationsRouter.post("/open", async (req, res) => {
  const body = openInvitationSchema.safeParse(req.body);
  const invitation = body.success ? await readInvitation(body.data.code) : undefined;
  if (invitation) res.json(invitation);
  else res.status(404).json({ error: NO_INVITATION });
});

invitationsRouter.post("/answer", async (req, res) => {
  const body = answerInvitationSchema.safeParse(req.body);
  if (!body.success) return badRequest(res, body.error);
  const outcome = await answerInvitation(body.data);
  if (outcome.ok) res.json(null);
  else refused(res, outcome);
});
