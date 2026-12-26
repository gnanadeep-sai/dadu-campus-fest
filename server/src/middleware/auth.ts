import type { CurrentUser } from "@fest/shared";
import type { RequestHandler } from "express";
import { findSessionUser } from "../modules/auth/sessions";

export const SESSION_COOKIE = "session";

// Tells TypeScript that our requests may carry the logged-in user.
declare global {
  namespace Express {
    interface Request {
      user?: CurrentUser;
    }
  }
}

export function readSessionToken(cookies: unknown): string | undefined {
  if (typeof cookies !== "object" || cookies === null || !(SESSION_COOKIE in cookies)) return undefined;
  const token = cookies[SESSION_COOKIE];
  return typeof token === "string" ? token : undefined;
}

// Runs before every route: works out who is asking. It never blocks anyone.
export const loadUser: RequestHandler = async (req, _res, next) => {
  const token = readSessionToken(req.cookies);
  if (token) req.user = (await findSessionUser(token)) ?? undefined;
  next();
};
