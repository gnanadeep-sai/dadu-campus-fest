import { DrizzleQueryError } from "drizzle-orm";
import pg from "pg";

// PostgreSQL gives every kind of error a code. Drizzle wraps the original error in its own.
export function dbErrorCode(err: unknown): string | undefined {
  const original = err instanceof DrizzleQueryError ? err.cause : err;
  return original instanceof pg.DatabaseError ? original.code : undefined;
}

export const UNIQUE_VIOLATION = "23505";
export const OVERLAP = "23P01"; // a venue is already booked or blocked for part of that time
// "Something still points to this row". Which of the two depends on the PostgreSQL version.
export const STILL_IN_USE = ["23503", "23001"];
