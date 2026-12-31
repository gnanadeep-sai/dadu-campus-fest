import type { CurrentUser, Permission } from "@fest/shared";
import type { Request, RequestHandler, Response } from "express";
import { findSessionUser } from "../modules/auth/sessions";

export const SESSION_COOKIE = "session";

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

// Says no to people who are not logged in, and to those who still have to choose their name.
function refused(req: Request, res: Response): boolean {
  if (!req.user) res.status(401).json({ error: "Please sign in first" });
  else if (req.user.needsName) res.status(403).json({ error: "Choose your display name first" });
  else return false;
  return true;
}

// Put this in front of routes that need a logged-in person.
export const requireLogin: RequestHandler = (req, res, next) => {
  if (!refused(req, res)) next();
};

// Put this in front of routes that need a permission: requirePermission("canManageUsers").
// With several, one of them is enough.
export const requirePermission =
  (...anyOf: Permission[]): RequestHandler =>
  (req, res, next) => {
    if (refused(req, res)) return;
    if (!anyOf.some((permission) => req.user?.permissions[permission])) {
      res.status(403).json({ error: "You do not have permission to do this" });
      return;
    }
    next();
  };

// The logged-in person, for routes that already have requireLogin in front of them.
export function userOf(req: Request) {
  if (!req.user) throw new Error("This route needs requireLogin in front of it");
  return req.user;
}
