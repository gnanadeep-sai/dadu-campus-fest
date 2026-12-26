import { googleLoginSchema, profileSchema } from "@fest/shared";
import { type CookieOptions, Router } from "express";
import { env } from "../../env";
import { readSessionToken, requireLogin, SESSION_COOKIE } from "../../middleware/auth";
import { checkGoogleNote } from "./google";
import { createSession, deleteSession, findSessionUser, SESSION_LENGTH_MS } from "./sessions";
import { signInUser, updateProfile } from "./users";

export const authRouter = Router();

const cookieOptions: CookieOptions = {
  httpOnly: true, // code running in the page cannot read it
  sameSite: "lax", // not sent with form posts or requests made by other websites
  secure: env.NODE_ENV === "production", // HTTPS only on the live site
};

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
    res.status(403).json({ error: "This email is not on the fest list. Ask the fest team to add you" });
    return;
  }

  const oldToken = readSessionToken(req.cookies);
  if (oldToken) await deleteSession(oldToken);

  const token = await createSession(userId);
  res.cookie(SESSION_COOKIE, token, { ...cookieOptions, maxAge: SESSION_LENGTH_MS });
  res.json(await findSessionUser(token));
});

// "Who am I?" The page asks this when it opens. Null means not logged in.
authRouter.get("/me", (req, res) => {
  res.json(req.user ?? null);
});

// People can only change their own details: the id comes from the session, not from the request.
authRouter.patch("/me", requireLogin, async (req, res) => {
  const body = profileSchema.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.issues[0]?.message ?? "Check the details" });
    return;
  }
  const user = req.user!; // requireLogin made sure of this
  await updateProfile(user.id, body.data);
  res.json({ ...user, ...body.data });
});

authRouter.post("/logout", async (req, res) => {
  const token = readSessionToken(req.cookies);
  if (token) await deleteSession(token);
  res.clearCookie(SESSION_COOKIE, cookieOptions);
  res.json(null);
});
