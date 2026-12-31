import { z } from "zod";
import { stallCodeSchema } from "./codes";
import { LIMITS, optionalText, textUpTo } from "./limits";
import { pageOf } from "./pages";

// All money is a whole number of paise: 100 paise = ₹1. The money is pretend.
export const MAX_COUPON_PAISE = 5_000_00;
export const MAX_BALANCE_PAISE = 10_000_00;

export const formatRupees = (paise: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
  }).format(paise / 100);

const amountPaise = z.number("Enter an amount").int("Enter an amount").min(100, "The smallest amount is ₹1");

// requestKey is made by the page, once per purchase. If the same request arrives twice, because
// of a double click or a bad connection, the server sees the same key and does it only once.
export const buyCouponSchema = z.object({
  amountPaise: amountPaise.max(MAX_COUPON_PAISE, `A coupon can be at most ${formatRupees(MAX_COUPON_PAISE)}`),
  requestKey: z.uuid(),
});
export type BuyCoupon = z.infer<typeof buyCouponSchema>;

// Every stall has one permanent code of 4 digits. It is no secret: it only says whom to pay.
export const stallSchema = z.object({ code: z.string(), name: z.string() });
export type Stall = z.infer<typeof stallSchema>;

// The stall as its owner sees it. While it is not open, nobody can pay it.
export const ownStallSchema = stallSchema.extend({ open: z.boolean() });
export type OwnStall = z.infer<typeof ownStallSchema>;
export const stallsSchema = z.array(ownStallSchema); // the list for buyers
export const stallOpenSchema = z.object({ open: z.boolean() });

export const payStallSchema = z.object({
  code: stallCodeSchema,
  amountPaise: amountPaise.max(MAX_BALANCE_PAISE, `A payment can be at most ${formatRupees(MAX_BALANCE_PAISE)}`),
  note: textUpTo(LIMITS.paymentNote, "The description"),
  requestKey: z.uuid(),
});
export type PayStall = z.input<typeof payStallSchema>;

// What the buyer sees after paying.
export const paymentSchema = z.object({
  id: z.uuid(),
  stall: z.string(),
  amountPaise: z.number().int(),
  balanceAfterPaise: z.number().int(),
  note: z.string().nullable(),
});
export type Payment = z.infer<typeof paymentSchema>;

// What someone paid last to one stall or for one event. Null if never, or if it was refunded.
export const lastPurchaseSchema = z.object({ amountPaise: z.number().int(), createdAt: z.iso.datetime() }).nullable();
export type LastPurchase = z.infer<typeof lastPurchaseSchema>;

// Short enough to compare by eye. The buyer and the stall both see it, so the stall can tell a real
// payment from an old screenshot.
export const paymentNumber = (id: string) => `#${id.slice(0, 4).toUpperCase()}`;

const walletLineSchema = z.object({
  id: z.uuid(),
  kind: z.enum(["coupon", "payment", "refund"]),
  amountPaise: z.number().int(), // negative when money left the wallet
  balanceAfterPaise: z.number().int(),
  seller: z.string().nullable(),
  note: z.string().nullable(),
  refundOf: z.uuid().nullable(), // the payment that a refund gives back
  createdAt: z.iso.datetime(),
});
export type WalletLine = z.infer<typeof walletLineSchema>;

export const walletSchema = z.object({
  balancePaise: z.number().int(),
  lines: z.array(walletLineSchema), // one page, the newest first
  ...pageOf,
});
export type Wallet = z.infer<typeof walletSchema>;

export const saleSchema = z.object({
  id: z.uuid(),
  buyer: z.string(),
  amountPaise: z.number().int(),
  note: z.string().nullable(), // from the buyer
  ownNote: z.string().nullable(), // from the stall, which is the only one to see it
  refunded: z.boolean(),
  createdAt: z.iso.datetime(),
});
export type Sale = z.infer<typeof saleSchema>;

// An empty note takes the old one away.
export const saleNoteSchema = z.object({ note: optionalText(LIMITS.saleNote, "The note") });
export type SaleNote = z.input<typeof saleNoteSchema>;

export const salesSchema = z.object({
  sales: z.array(saleSchema), // one page, the newest first
  ...pageOf,
});
export type Sales = z.infer<typeof salesSchema>;

// Everything a stall took in, and what it gave back of that. Event passes are not included.
export const earningsSchema = z.object({
  totalPaise: z.number().int(),
  refundedPaise: z.number().int(),
  payments: z.number().int(),
  refunds: z.number().int(),
});
export type Earnings = z.infer<typeof earningsSchema>;
