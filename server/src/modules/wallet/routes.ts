import { buyCouponSchema, pageNumber, payStallSchema, stallCodeSchema, stallOpenSchema } from "@fest/shared";
import { type Request, type Response, Router } from "express";
import { z } from "zod";
import { requirePermission, userOf } from "../../middleware/auth";
import { findStall, listStalls, ownStall, setStallOpen, stallClosed } from "./stalls";
import { buyCoupon, getEarnings, getWallet, listSales, type Outcome, payStall, refund } from "./wallet";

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
  res.json(await getWallet(userOf(req).id, pageNumber.parse(req.query.page)));
});

walletRouter.post("/coupons", canPay, async (req, res) => {
  const body = buyCouponSchema.safeParse(req.body);
  if (!body.success) return void badRequest(res, body.error);
  reply(res, await buyCoupon(userOf(req).id, body.data));
});

walletRouter.get("/stalls", canPay, async (req, res) => {
  res.json(await listStalls(userOf(req).id));
});

// Whose code is this? The buyer sees the name before paying.
walletRouter.get("/stalls/:code", canPay, async (req: Request<{ code: string }>, res) => {
  const code = stallCodeSchema.safeParse(req.params.code);
  const stall = code.success ? await findStall(code.data) : undefined;
  if (stall?.open) res.json({ code: stall.code, name: stall.name });
  else if (stall) res.status(409).json({ error: stallClosed(stall) });
  else res.status(404).json({ error: "No stall has this code" });
});

walletRouter.post("/pay", canPay, async (req, res) => {
  const body = payStallSchema.safeParse(req.body);
  if (!body.success) return void badRequest(res, body.error);
  reply(res, await payStall(userOf(req).id, body.data));
});

walletRouter.get("/stall", canSell, async (req, res) => {
  res.json(await ownStall(userOf(req).id));
});

walletRouter.post("/stall/open", canSell, async (req, res) => {
  const body = stallOpenSchema.safeParse(req.body);
  if (!body.success) return void badRequest(res, body.error);
  res.json(await setStallOpen(userOf(req).id, body.data.open));
});

walletRouter.get("/sales", canSell, async (req, res) => {
  res.json(await listSales(userOf(req).id, pageNumber.parse(req.query.page)));
});

walletRouter.get("/earnings", canSell, async (req, res) => {
  res.json(await getEarnings(userOf(req).id));
});

walletRouter.post("/sales/:id/refund", canSell, async (req: Request<{ id: string }>, res) => {
  if (!z.uuid().safeParse(req.params.id).success) {
    res.status(404).json({ error: "This payment does not exist" });
    return;
  }
  reply(res, await refund(userOf(req as Request).id, req.params.id));
});
