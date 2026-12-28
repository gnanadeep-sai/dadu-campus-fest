import { gateScanSchema, isAttendee, type MainGate } from "@fest/shared";
import { type Request, Router } from "express";
import { requirePermission, userOf } from "../../middleware/auth";
import { isDemoAccount } from "../auth/demo";
import { attendeesInside, latestMoves, readOwnPass, scanAttendee } from "./attendees";
import { countGuests, latestGuests, scanGuest } from "./guests";

const LATEST_SHOWN = 20;
const madeUpOnly = (req: Request) => isDemoAccount(userOf(req).email);

// The main gate of the campus, for attendees and guests from outside. app.ts already checks that
// the person is logged in.
export const mainGateRouter = Router();
const isAtGate = requirePermission("canCheckInGuests");

// The QR of whoever asks, never someone else's.
mainGateRouter.get("/pass", async (req, res) => {
  const user = userOf(req);
  if (isAttendee(user.role)) res.json(await readOwnPass(user.id));
  else res.status(403).json({ error: "Only attendees have a QR for the main gate" });
});

mainGateRouter.get("/", isAtGate, async (req, res) => {
  const only = madeUpOnly(req);
  const [inside, guests, attendeeMoves, guestMoves] = await Promise.all([attendeesInside(only), countGuests(only), latestMoves(only, LATEST_SHOWN), latestGuests(only, LATEST_SHOWN)]);
  const latest = [...attendeeMoves, ...guestMoves].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, LATEST_SHOWN);
  res.json({ attendeesInside: inside, guests, latest } satisfies MainGate);
});

mainGateRouter.post("/", isAtGate, async (req, res) => {
  const body = gateScanSchema.safeParse(req.body);
  if (!body.success) return void res.status(400).json({ error: body.error.issues[0]?.message ?? "This is not a main gate QR" });
  const { code, direction } = body.data;
  const by = userOf(req).id;
  const outcome = (await scanAttendee(by, code, direction, madeUpOnly(req))) ?? (await scanGuest(by, code, direction, madeUpOnly(req)));
  if (!outcome) res.status(404).json({ error: "This QR is not valid" });
  else if (outcome.ok) res.json(outcome.movement);
  else res.status(outcome.status).json({ error: outcome.error });
});
