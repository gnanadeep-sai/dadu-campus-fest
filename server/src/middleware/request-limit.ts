import type { Request, RequestHandler } from "express";

const MINUTE = 60_000;

interface Limit {
  perMinute: (req: Request) => number;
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
    if (count <= perMinute(req)) return next();
    res.set("Retry-After", String(Math.ceil(((now + 1) * MINUTE - Date.now()) / 1000)));
    res.status(429).json({ error: "Too many requests. Wait a minute and try again" });
  };
}

// An open page sends about 20 requests a minute, and a stall's about 70. All devices of one person
// count together. People who are not signed in are counted by address, and everyone on the campus
// Wi-Fi can have the same one, so that limit is higher.
export const limitEveryone = () =>
  limitRequests({
    perMinute: (req) => (req.user ? 300 : 1000),
    who: (req) => (req.user ? `person ${req.user.id}` : `address ${req.ip}`),
  });
