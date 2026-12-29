import { seenSchema } from "@fest/shared";
import { Router } from "express";
import { userOf } from "../../middleware/auth";
import { listUpdates, markSeen } from "./updates";

// Everyone who is signed in, and only their own. app.ts already checks the login.
export const updatesRouter = Router();

updatesRouter.get("/", async (req, res) => {
  res.json(await listUpdates(userOf(req)));
});

updatesRouter.post("/seen", async (req, res) => {
  const body = seenSchema.safeParse(req.body);
  if (!body.success) return void res.status(400).json({ error: "Check the details" });
  await markSeen(userOf(req).id, body.data.upTo);
  res.json(null);
});
