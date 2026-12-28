import { approveGuestSchema, guestScanSchema, pageNumber, rejectGuestSchema } from "@fest/shared";
import { type Request, type Response, Router } from "express";
import { z } from "zod";
import { requirePermission, userOf } from "../../middleware/auth";
import { isDemoAccount } from "../auth/demo";
import type { Refusal } from "../bookings/bookings";
import { approveGuest, listGuests, readPass, rejectGuest, sendPass } from "./admin";

const badRequest = (res: Response, error: z.ZodError) => void res.status(400).json({ error: error.issues[0]?.message ?? "Check the details" });
const refused = (res: Response, { status, error }: Refusal) => void res.status(status).json({ error });
const madeUpOnly = (req: Request) => isDemoAccount(userOf(req).email);

// app.ts already checks that the person is logged in. What a club does with its guests is in the
// routes of events.
export const guestsRouter = Router();
const isAdmin = requirePermission("canManageUsers");

guestsRouter.param("id", (_req, res, next, id) => {
  if (z.uuid().safeParse(id).success) return next();
  res.status(404).json({ error: "This guest does not exist" });
});

for (const list of ["waiting", "decided"] as const) {
  guestsRouter.get(`/${list}`, isAdmin, async (req, res) => {
    res.json(await listGuests(list, madeUpOnly(req), pageNumber.parse(req.query.page)));
  });
}

guestsRouter.post("/:id/approve", isAdmin, async (req: Request, res) => {
  const body = approveGuestSchema.safeParse(req.body);
  if (!body.success) return badRequest(res, body.error);
  const outcome = await approveGuest({ guestId: String(req.params.id), ...body.data, adminId: userOf(req).id, madeUpOnly: madeUpOnly(req) });
  if (outcome.ok) res.json({ emailProblem: outcome.emailProblem });
  else refused(res, outcome);
});

guestsRouter.post("/:id/reject", isAdmin, async (req: Request, res) => {
  const body = rejectGuestSchema.safeParse(req.body);
  if (!body.success) return badRequest(res, body.error);
  const { reason, askedAt } = body.data;
  const outcome = await rejectGuest({ guestId: String(req.params.id), askedAt, adminId: userOf(req).id, madeUpOnly: madeUpOnly(req) }, reason);
  if (outcome.ok) res.json(null);
  else refused(res, outcome);
});

guestsRouter.post("/:id/email", isAdmin, async (req: Request, res) => {
  const outcome = await sendPass(String(req.params.id), madeUpOnly(req));
  if (outcome.ok) res.json({ emailProblem: outcome.emailProblem });
  else refused(res, outcome);
});

// Open to people without an account: the code is the proof. It travels in the body, because
// addresses end up in logs and browser histories.
export const guestPassRouter = Router();

guestPassRouter.post("/open", async (req, res) => {
  const body = guestScanSchema.safeParse(req.body);
  const pass = body.success ? await readPass(body.data.code) : undefined;
  if (pass) res.json(pass);
  else res.status(404).json({ error: "This link does not work. Ask the club that invited you" });
});
