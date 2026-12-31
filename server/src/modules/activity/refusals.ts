import type { Action } from "@fest/shared";
import type { Request, RequestHandler } from "express";
import { z } from "zod";
import { db } from "../../db";
import { during, record, whatItWasAbout } from "./record";

const gateAction = (req: Request): Action => (req.body?.direction === "out" ? "gate.out" : "gate.in");

// What each address does. When it says no, the log needs to know what was tried. Null means that a
// refusal there is not worth a line.
const tried: Record<string, Action | null | ((req: Request) => Action)> = {
  "POST /api/auth/name": "auth.name",
  "PATCH /api/auth/me": "auth.profile",
  "POST /api/auth/google": null, // it has its own line, with the email
  "POST /api/auth/demo": null,
  "POST /api/auth/logout": null,
  "POST /api/auth/logout-elsewhere": null,
  "POST /api/passes/": "passes.get",
  "POST /api/passes/check-in": "passes.scan",
  "POST /api/wallet/coupons": "wallet.coupon",
  "POST /api/wallet/pay": "wallet.pay",
  "POST /api/wallet/stall/open": "wallet.stall",
  "POST /api/wallet/sales/:id/refund": "wallet.refund",
  "POST /api/wallet/sales/:id/note": "wallet.note",
  "POST /api/main-gate/": gateAction,
  "POST /api/events/": "events.add",
  "PATCH /api/events/:id": "events.change",
  "POST /api/events/:id/cancel": "events.cancel",
  "POST /api/events/:id/passes-open": "events.passes-open",
  "POST /api/events/:id/people": "passes.give",
  "DELETE /api/events/:id/people/:passId": "passes.remove",
  "POST /api/events/:id/helpers": "events.helper-add",
  "DELETE /api/events/:id/helpers/:userId": "events.helper-remove",
  "POST /api/events/:id/guests": "guests.ask",
  "PATCH /api/events/:id/guests/:guestId": "guests.change",
  "DELETE /api/events/:id/guests/:guestId": "guests.remove",
  "POST /api/guests/:id/approve": "guests.approve",
  "POST /api/guests/:id/reject": "guests.reject",
  "POST /api/guests/:id/revoke": "guests.revoke",
  "POST /api/guests/:id/email": "guests.email",
  "POST /api/announcements/": "announcements.post",
  "DELETE /api/announcements/:id": "announcements.remove",
  "POST /api/bookings/": "rooms.request",
  "POST /api/bookings/:id/approve": "rooms.approve",
  "POST /api/bookings/:id/reject": "rooms.reject",
  "POST /api/bookings/:id/cancel": "rooms.cancel",
  "POST /api/bookings/:id/delete": "rooms.cancel",
  "POST /api/bookings/blocks": "rooms.block",
  "DELETE /api/bookings/blocks/:id": "rooms.unblock",
  "PATCH /api/bookings/window": "settings.hours",
  "PATCH /api/bookings/settings": "settings.requests",
  "POST /api/allotment/bookings/:id/move": "rooms.move",
  "POST /api/allotment/requests": "rooms.request",
  "POST /api/allotment/requests/:id/withdraw": "rooms.withdraw",
  "POST /api/allotment/requests/:id/reject": "rooms.reject",
  "POST /api/allotment/requests/:id/by-hand": "rooms.preset",
  "POST /api/allotment/confirm": "rooms.approve",
  "POST /api/allotment/search": null, // only looks for a plan
  "POST /api/venues/": "venues.add",
  "PATCH /api/venues/:id": "venues.change",
  "POST /api/venues/:id/delete": "venues.delete",
  "POST /api/venues/import": "venues.add",
  "POST /api/roles/": "roles.add",
  "PATCH /api/roles/:id": "roles.permission",
  "DELETE /api/roles/:id": "roles.delete",
  "POST /api/roles/import": "people.add",
  "POST /api/roles/:id/members": "people.add",
  "POST /api/members/change-role": "people.role",
  "PATCH /api/members/:id/name": "people.rename",
  "PATCH /api/members/:id/entry-times": "people.times",
  "POST /api/members/remove": "people.remove",
};

const errorSchema = z.object({ error: z.string() });
const uuid = (value: unknown) => z.uuid().safeParse(value).data;
const REFUSALS = [403, 404, 409]; // 400 is a typing mistake in a form, not something to keep

// Runs before every route. Remembers who is asking, and writes a line when a signed-in person tried
// to change something and was refused. What works out is written by the action itself.
export const watch: RequestHandler = (req, res, next) => {
  const user = req.user;
  if (!user || req.method === "GET") return void during(user?.id, next);
  let error: string | undefined;
  const reply = res.json.bind(res);
  res.json = (body: unknown) => {
    error = errorSchema.safeParse(body).data?.error;
    return reply(body);
  };
  during(user.id, () => {
    const about = whatItWasAbout(); // the same object all along, so it is complete at the end
    res.on("finish", () => {
      if (!REFUSALS.includes(res.statusCode) || !error) return;
      const address = `${req.baseUrl}${String(req.route?.path ?? "")}`;
      // Without a route, the person was stopped before it: they have no permission for that whole part.
      const known = req.route ? tried[`${req.method} ${address}`] : undefined;
      if (known === null) return;
      const action = typeof known === "function" ? known(req) : (known ?? "other.refused");
      const details = known ? error : `${error} (${req.method} ${req.originalUrl.split("?")[0]})`;
      const eventId = uuid(req.baseUrl === "/api/events" ? req.params.id : req.body?.eventId);
      const entry = { eventId, venueId: uuid(req.body?.venueId), ...about, action, details };
      record(db, entry, { actorId: user.id, refused: true }).catch((err: unknown) => console.error("A refusal was not logged:", err));
    });
    next();
  });
};
