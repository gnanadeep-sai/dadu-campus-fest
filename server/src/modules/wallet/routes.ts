import { buyCouponSchema, LIMITS, pageNumber, payStallSchema, saleNoteSchema, stallCodeSchema, stallOpenSchema } from "@fest/shared";
import { type Request, type Response, Router } from "express";
import { z } from "zod";
import { requirePermission, userOf } from "../../middleware/auth";
import { badRequest, type Outcome, refused } from "../../outcome";
import { findStall, listStalls, ownStall, setStallOpen, stallClosed } from "./stalls";
import { buyCoupon, getEarnings, getWallet, lastAtStall, lastForEvent, listSales, payStall, refund, setSaleNote } from "./wallet";

export const walletRouter = Router();

const canPay = requirePermission("canUseWallet");
const canSell = requirePermission("canRedeemCoupons");
const searchText = z.string().trim().max(LIMITS.search).catch(""); // anything odd means no search

function reply<T>(res: Response, outcome: Outcome<{ value: T }>) {
  if (outcome.ok) res.json(outcome.value);
  else refused(res, outcome);
}

walletRouter.get("/", canPay, async (req, res) => {
  res.json(await getWallet(userOf(req).id, pageNumber.parse(req.query.page)));
});

walletRouter.post("/coupons", canPay, async (req, res) => {
  const body = buyCouponSchema.safeParse(req.body);
  if (!body.success) return badRequest(res, body.error);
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

// What this person paid there last, shown before they pay again.
walletRouter.get("/stalls/:code/last", canPay, async (req: Request<{ code: string }>, res) => {
  const code = stallCodeSchema.safeParse(req.params.code);
  res.json(code.success ? await lastAtStall(userOf(req as Request).id, code.data) : null);
});

walletRouter.get("/events/:id/last", canPay, async (req: Request<{ id: string }>, res) => {
  const id = z.uuid().safeParse(req.params.id);
  res.json(id.success ? await lastForEvent(userOf(req as Request).id, id.data) : null);
});

walletRouter.post("/pay", canPay, async (req, res) => {
  const body = payStallSchema.safeParse(req.body);
  if (!body.success) return badRequest(res, body.error);
  reply(res, await payStall(userOf(req).id, body.data));
});

walletRouter.get("/stall", canSell, async (req, res) => {
  res.json(await ownStall(userOf(req).id));
});

walletRouter.post("/stall/open", canSell, async (req, res) => {
  const body = stallOpenSchema.safeParse(req.body);
  if (!body.success) return badRequest(res, body.error);
  res.json(await setStallOpen(userOf(req).id, body.data.open));
});

walletRouter.get("/sales", canSell, async (req, res) => {
  res.json(await listSales(userOf(req).id, pageNumber.parse(req.query.page), searchText.parse(req.query.search)));
});

walletRouter.get("/earnings", canSell, async (req, res) => {
  res.json(await getEarnings(userOf(req).id));
});

const noSuchPayment = (res: Response) => res.status(404).json({ error: "This payment does not exist" });

walletRouter.post("/sales/:id/note", canSell, async (req: Request<{ id: string }>, res) => {
  if (!z.uuid().safeParse(req.params.id).success) return noSuchPayment(res);
  const body = saleNoteSchema.safeParse(req.body);
  if (!body.success) return badRequest(res, body.error);
  reply(res, await setSaleNote(userOf(req as Request).id, req.params.id, body.data.note));
});

walletRouter.post("/sales/:id/refund", canSell, async (req: Request<{ id: string }>, res) => {
  if (!z.uuid().safeParse(req.params.id).success) return noSuchPayment(res);
  reply(res, await refund(userOf(req as Request).id, req.params.id));
});
