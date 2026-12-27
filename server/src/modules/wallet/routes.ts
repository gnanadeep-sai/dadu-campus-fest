import { buyCouponSchema, chargeSchema } from "@fest/shared";
import { type Request, type Response, Router } from "express";
import { z } from "zod";
import { requirePermission, userOf } from "../../middleware/auth";
import { createPayCode } from "./codes";
import { buyCoupon, charge, getWallet, listSales, type Outcome, refund } from "./wallet";

// app.ts already checks that the person is logged in before anything here runs.
export const walletRouter = Router();

const canPay = requirePermission("canUseWallet");
const canSell = requirePermission("canRedeemCoupons");

function reply<T>(res: Response, outcome: Outcome<T>) {
  if (outcome.ok) res.json(outcome.value);
  else res.status(outcome.status).json({ error: outcome.error });
}

const badRequest = (res: Response, error: z.ZodError) =>
  res.status(400).json({ error: error.issues[0]?.message ?? "Check the details" });

walletRouter.get("/", canPay, async (req, res) => {
  res.json(await getWallet(userOf(req).id));
});

walletRouter.post("/coupons", canPay, async (req, res) => {
  const body = buyCouponSchema.safeParse(req.body);
  if (!body.success) return void badRequest(res, body.error);
  reply(res, await buyCoupon(userOf(req).id, body.data));
});

walletRouter.post("/code", canPay, async (req, res) => {
  res.json(await createPayCode(userOf(req).id));
});

walletRouter.post("/charge", canSell, async (req, res) => {
  const body = chargeSchema.safeParse(req.body);
  if (!body.success) return void badRequest(res, body.error);
  reply(res, await charge(userOf(req).id, body.data));
});

walletRouter.get("/sales", canSell, async (req, res) => {
  res.json(await listSales(userOf(req).id));
});

walletRouter.post("/sales/:id/refund", canSell, async (req: Request<{ id: string }>, res) => {
  if (!z.uuid().safeParse(req.params.id).success) {
    res.status(404).json({ error: "This payment does not exist" });
    return;
  }
  reply(res, await refund(userOf(req as Request).id, req.params.id));
});
