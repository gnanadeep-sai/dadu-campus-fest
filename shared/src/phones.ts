import { z } from "zod";
import { LIMITS, textUpTo } from "./limits";

export const MAX_CLUB_PHONES = 2; // shown on every event of the club
export const MAX_EVENT_PHONES = 3; // more numbers for one event

const phone = textUpTo(LIMITS.phone, "A phone number")
  .regex(/^\+?[\d -]+$/, "Enter a phone number, such as +91 98765 43210")
  .refine((typed) => /^\d{8,15}$/.test(typed.replace(/\D/g, "")), "A phone number has 8 to 15 digits");

// Boxes left empty do not count.
export const phonesSchema = (most: number) =>
  z
    .array(z.string())
    .transform((typed) => [...new Set(typed.map((one) => one.trim()).filter(Boolean))])
    .pipe(z.array(phone).max(most, `Add at most ${most} numbers`));
