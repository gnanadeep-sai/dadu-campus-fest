import type { Response } from "express";
import type { ZodError } from "zod";

// Either it worked, or the reason it did not, with the HTTP status to send.
export type Refusal = { ok: false; status: 400 | 403 | 404 | 409; error: string };
export type Outcome<T = { id: string }> = ({ ok: true } & T) | Refusal;

export const refuse = (status: Refusal["status"], error: string): Refusal => ({ ok: false, status, error });

// For a refusal after something was already saved: throwing makes PostgreSQL undo the transaction.
export class Refused extends Error {
  readonly refusal: Refusal;
  constructor(status: Refusal["status"], error: string) {
    super(error);
    this.refusal = refuse(status, error);
  }
}

export const refused = (res: Response, { status, error }: Refusal) => void res.status(status).json({ error });
export const badRequest = (res: Response, error: ZodError) => void res.status(400).json({ error: error.issues[0]?.message ?? "Check the details" });
