import { z } from "zod";

// All money is a whole number of paise: 100 paise = ₹1. The money is pretend.
export const MAX_COUPON_PAISE = 5_000_00;
export const MAX_BALANCE_PAISE = 10_000_00;
export const PAY_CODE_SECONDS = 120;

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

// Codes use letters and digits that are not easily mixed up: no 0/O, 1/I, L or U.
export const PAY_CODE_LETTERS = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
export const PAY_CODE_LENGTH = 12;
// Says what the QR is for, so an event pass scanned by mistake is not taken for one of these.
export const PAY_QR_PREFIX = "FESTPAY:";

export const chargeSchema = z.object({
  // Accepts what the camera read and what a person typed: any case, with spaces or dashes.
  code: z
    .string()
    .max(100, "This is not a payment code")
    .transform((typed) => typed.trim().toUpperCase().replace(PAY_QR_PREFIX, "").replace(/[\s-]/g, ""))
    .pipe(z.string().regex(new RegExp(`^[${PAY_CODE_LETTERS}]{${PAY_CODE_LENGTH}}$`), "This is not a payment code")),
  amountPaise: amountPaise.max(MAX_BALANCE_PAISE, `A payment can be at most ${formatRupees(MAX_BALANCE_PAISE)}`),
  note: z.string().trim().max(80, "Keep the description under 80 characters"),
  requestKey: z.uuid(),
});
export type Charge = z.input<typeof chargeSchema>;

export const payCodeSchema = z.object({
  id: z.string(), // the payment made with this code carries the same id
  code: z.string(),
  expiresAt: z.iso.datetime(),
});
export type PayCode = z.infer<typeof payCodeSchema>;

export const walletLineSchema = z.object({
  id: z.uuid(),
  kind: z.enum(["coupon", "payment", "refund"]),
  amountPaise: z.number().int(), // negative when money left the wallet
  balanceAfterPaise: z.number().int(),
  seller: z.string().nullable(),
  note: z.string().nullable(),
  payCodeId: z.string().nullable(),
  createdAt: z.iso.datetime(),
});
export type WalletLine = z.infer<typeof walletLineSchema>;

export const walletSchema = z.object({
  balancePaise: z.number().int(),
  lines: z.array(walletLineSchema), // the newest first
});
export type Wallet = z.infer<typeof walletSchema>;

export const saleSchema = z.object({
  id: z.uuid(),
  buyer: z.string(),
  amountPaise: z.number().int(),
  note: z.string().nullable(),
  refunded: z.boolean(),
  createdAt: z.iso.datetime(),
});
export type Sale = z.infer<typeof saleSchema>;

export const salesSchema = z.object({
  takenPaise: z.number().int(), // refunds are already taken off
  count: z.number().int(),
  sales: z.array(saleSchema), // the newest first
});
export type Sales = z.infer<typeof salesSchema>;
