import { z } from "zod";

// Pass codes are shown as a QR and can also be typed. The letters and digits are ones that are not
// easily mixed up: no 0/O, 1/I, L or U.
export const CODE_LETTERS = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
export const CODE_LENGTH = 12;

// Each kind of QR starts with its own word, so a pass is never taken for a payment.
export const PAY_QR_PREFIX = "FESTPAY:";
export const PASS_QR_PREFIX = "FESTPASS:";
export const GATE_QR_PREFIX = "FESTGATE:"; // for the main gate: attendees and guests

// They accept what the camera read and what a person typed: any case, with spaces or dashes.
const codeSchema = (prefix: string, pattern: RegExp, problem: string) =>
  z
    .string()
    .max(100, problem)
    .transform((typed) => typed.trim().toUpperCase().replace(prefix, "").replace(/[\s-]/g, ""))
    .pipe(z.string().regex(pattern, problem));

const longCode = new RegExp(`^[${CODE_LETTERS}]{${CODE_LENGTH}}$`);
export const passCodeSchema = codeSchema(PASS_QR_PREFIX, longCode, "This is not an event pass");

// What security sees. A QR that is not one of the main gate's gets no reason.
export const NOT_ALLOWED = "NOT ALLOWED";
export const ENTRY_NOT_SCANNED = "Entry not scanned"; // going out
export const EXIT_NOT_SCANNED = "Exit not scanned"; // coming in
export const gateCodeSchema = codeSchema(GATE_QR_PREFIX, longCode, NOT_ALLOWED);
export const stallCodeSchema = codeSchema(PAY_QR_PREFIX, /^[1-9][0-9]{3}$/, "This is not a stall's code");

// "ABCD EFGH JKMN" is easier to read out.
export const spacedCode = (code: string) => code.match(/.{1,4}/g)?.join(" ") ?? code;
