import { activityFilterSchema, findKindSchema, LIMITS } from "@fest/shared";
import { type Request, Router } from "express";
import { z } from "zod";
import { isDemoAccount } from "../auth/demo";
import { userOf } from "../../middleware/auth";
import { find, listActivity } from "./list";

// app.ts already checks that the person manages users before anything here runs. There is no way to
// change or delete a line, on purpose.
export const activityRouter = Router();

// Anyone can open the demo admin, so it sees only lines about made-up people.
const madeUpOnly = (req: Request) => isDemoAccount(userOf(req).email);

activityRouter.get("/", async (req, res) => {
  res.json(await listActivity(activityFilterSchema.parse(req.query), madeUpOnly(req)));
});

const searchSchema = z.string().trim().max(LIMITS.search).catch("");
activityRouter.get("/find/:kind", async (req: Request<{ kind: string }>, res) => {
  const kind = findKindSchema.safeParse(req.params.kind);
  if (kind.success) res.json(await find(kind.data, searchSchema.parse(req.query.search), madeUpOnly(req as Request)));
  else res.status(404).json({ error: "Not found" });
});
