import { chooseNameSchema, demoLoginSchema, googleLoginSchema, profileSchema } from "@fest/shared";
import { type CookieOptions, type Request, type Response, Router } from "express";
import { db } from "../../db";
import { env } from "../../env";
import { readSessionToken, requireLogin, SESSION_COOKIE, userOf } from "../../middleware/auth";
import { badRequest } from "../../outcome";
import { record, recordStranger } from "../activity/record";
import { listDemoRoles, openDemoAccount } from "./demo";
import { checkGoogleNote } from "./google";
import { createSession, deleteOtherSessions, deleteSession, findSessionUser, SESSION_LENGTH_MS } from "./sessions";
import { chooseFirstName, saveProfile, signInUser } from "./users";

export const authRouter = Router();

const cookieOptions: CookieOptions = {
  httpOnly: true, // code running in the page cannot read it
  sameSite: "lax", // not sent with form posts or requests made by other websites
  secure: env.NODE_ENV === "production", // HTTPS only on the live site
};

// Logs this browser in as the person, and replies with who they are.
async function startSession(req: Request, res: Response, userId: string) {
  const oldToken = readSessionToken(req.cookies);
  if (oldToken) await deleteSession(oldToken);

  const token = await createSession(userId);
  res.cookie(SESSION_COOKIE, token, { ...cookieOptions, maxAge: SESSION_LENGTH_MS });
  res.json(await findSessionUser(token));
}

authRouter.post("/google", async (req, res) => {
  const body = googleLoginSchema.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: "Google sign-in details are missing" });
    return;
  }

  const person = await checkGoogleNote(body.data.credential);
  if (!person?.email || !person.email_verified) {
    res.status(401).json({ error: "Google sign-in could not be confirmed" });
    return;
  }

  const userId = await signInUser({
    googleId: person.sub,
    email: person.email,
    name: person.name ?? person.email,
  });
  if (!userId) {
    await recordStranger(person.email.toLowerCase(), "This email is not on the fest list");
    res.status(403).json({ error: "This email is not on the fest list. Ask the fest team to add you" });
    return;
  }

  await startSession(req, res, userId);
});

// Which demo accounts the login page should offer.
authRouter.get("/demo", async (_req, res) => {
  res.json(await listDemoRoles());
});

authRouter.post("/demo", async (req, res) => {
  const body = demoLoginSchema.safeParse(req.body);
  const userId = body.success ? await openDemoAccount(body.data.role) : null;
  if (!userId) {
    res.status(404).json({ error: "This demo account is not available" });
    return;
  }
  await startSession(req, res, userId);
});

// "Who am I?" The page asks this when it opens. Null means not logged in.
authRouter.get("/me", (req, res) => {
  res.json(req.user ?? null);
});

// The one thing someone without a name can do, besides logging out.
authRouter.post("/name", async (req, res) => {
  const user = req.user;
  if (!user) return void res.status(401).json({ error: "Please sign in first" });
  const body = chooseNameSchema.safeParse(req.body);
  if (!body.success) return badRequest(res, body.error);

  const { displayName } = body.data;
  if (await chooseFirstName(user.id, displayName)) res.json({ ...user, displayName, needsName: false });
  else res.status(409).json({ error: "You have already chosen your name" });
});

// People can only change their own details: the id comes from the session, not from the request.
authRouter.patch("/me", requireLogin, async (req, res) => {
  const body = profileSchema.safeParse(req.body);
  if (!body.success) return badRequest(res, body.error);
  const user = req.user!; // requireLogin made sure of this
  // Nobody else's number is shown anywhere, so there is no reason to store it.
  if (body.data.phones?.length && !user.permissions.canManageEvents) {
    res.status(403).json({ error: "Only people who organise events have contact numbers" });
    return;
  }
  const { displayName = user.displayName, phones = user.phones } = body.data;
  if (displayName !== user.displayName && !user.permissions.canManageUsers) {
    res.status(403).json({ error: "Your display name cannot be changed. Ask an admin if it is wrong" });
    return;
  }
  await saveProfile(user.id, { displayName, phones });
  res.json({ ...user, displayName, phones });
});

authRouter.post("/logout-elsewhere", requireLogin, async (req, res) => {
  const token = readSessionToken(req.cookies)!; // requireLogin made sure of this
  res.json({ count: await deleteOtherSessions(userOf(req).id, token) });
});

authRouter.post("/logout", async (req, res) => {
  const token = readSessionToken(req.cookies);
  if (token) await deleteSession(token);
  if (req.user) await record(db, { action: "auth.sign-out" });
  res.clearCookie(SESSION_COOKIE, cookieOptions);
  res.json(null);
});
