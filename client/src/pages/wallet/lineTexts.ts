import { formatRupees, paymentNumber, type WalletLine } from "@fest/shared";

// "Juice Lab", "Refund from Juice Lab" or "Coupon"
export const lineTitle = ({ kind, seller }: WalletLine) => ({ coupon: "Coupon", payment: seller, refund: `Refund from ${seller}` })[kind];

// "#8FA6", as the stall sees it. A refund has the number of the payment it gives back.
export const lineNumber = ({ id, refundOf }: WalletLine) => paymentNumber(refundOf ?? id);

// "+₹200" or "−₹80"
export const signedAmount = ({ amountPaise }: WalletLine) => `${amountPaise > 0 ? "+" : "−"}${formatRupees(Math.abs(amountPaise))}`;
