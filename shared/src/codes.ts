import { z } from "zod";

// Codes that are shown as a QR and can also be typed. The letters and digits are ones that are not
// easily mixed up: no 0/O, 1/I, L or U.
export const CODE_LETTERS = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
export const CODE_LENGTH = 12;

// Each kind of QR starts with its own word, so a pass is never taken for a payment.
export const PAY_QR_PREFIX = "FESTPAY:";
export const PASS_QR_PREFIX = "FESTPASS:";

// Accepts what the camera read and what a person typed: any case, with spaces or dashes.
export const codeSchema = (prefix: string, problem: string) =>
  z
    .string()
    .max(100, problem)
    .transform((typed) => typed.trim().toUpperCase().replace(prefix, "").replace(/[\s-]/g, ""))
    .pipe(z.string().regex(new RegExp(`^[${CODE_LETTERS}]{${CODE_LENGTH}}$`), problem));

// "ABCD EFGH JKMN" is easier to read out.
export const spacedCode = (code: string) => code.match(/.{1,4}/g)?.join(" ") ?? code;
