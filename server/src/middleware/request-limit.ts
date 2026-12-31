import type { Request, RequestHandler } from "express";
import { readSessionToken } from "./auth";

const MINUTE = 60_000;

interface Limit {
  perMinute: number;
  who: (req: Request) => string;
}

// Refuses requests above the limit until the next minute starts. The counts are in memory: they
// only have to stop a flood, so losing them in a restart does no harm.
export function limitRequests({ perMinute, who }: Limit): RequestHandler {
  const counts = new Map<string, number>();
  let minute = 0;
  return (req, res, next) => {
    const now = Math.floor(Date.now() / MINUTE);
    if (now !== minute) {
      minute = now;
      counts.clear();
    }
    const key = who(req);
    const count = (counts.get(key) ?? 0) + 1;
    counts.set(key, count);
    if (count <= perMinute) return next();
    res.set("Retry-After", String(Math.ceil(((now + 1) * MINUTE - Date.now()) / 1000)));
    res.status(429).json({ error: "Too many requests. Wait a minute and try again" });
  };
}

const byAddress = (req: Request) => `address ${req.ip}`;
// By sign-in and not by person, because many people share one demo account.
const bySignIn = (req: Request) => (req.user ? `session ${readSessionToken(req.cookies)}` : byAddress(req));

// An open page sends about 20 requests a minute, and a stall's about 60. People on the campus Wi-Fi
// can all have the same address, so the limit for those who are not signed in is high as well.
export const limitEveryone = () => limitRequests({ perMinute: 1000, who: bySignIn });
// Every demo sign-in adds a line to the activity log, which nobody can delete.
export const limitDemoSignIns = () => limitRequests({ perMinute: 60, who: byAddress });
