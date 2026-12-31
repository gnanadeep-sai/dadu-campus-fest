import { sql } from "drizzle-orm";
import cookieParser from "cookie-parser";
import express from "express";
import { db } from "./db";
import { loadUser, requireLogin, requirePermission } from "./middleware/auth";
import { errorHandler, notFound } from "./middleware/errors";
import { limitDemoSignIns, limitEveryone } from "./middleware/request-limit";
import { watch } from "./modules/activity/refusals";
import { activityRouter } from "./modules/activity/routes";
import { allotmentRouter } from "./modules/allotment/routes";
import { announcementsRouter } from "./modules/announcements/routes";
import { authRouter } from "./modules/auth/routes";
import { getFestDates } from "./modules/bookings/bookings";
import { bookingsRouter } from "./modules/bookings/routes";
import { dashboardRouter } from "./modules/dashboard/routes";
import { eventsRouter, publicEventRouter } from "./modules/events/routes";
import { guestPassRouter, guestsRouter } from "./modules/guests/routes";
import { mainGateRouter } from "./modules/main-gate/routes";
import { passesRouter } from "./modules/passes/routes";
import { membersRouter, rolesRouter } from "./modules/roles/routes";
import { updatesRouter } from "./modules/updates/routes";
import { venuesRouter } from "./modules/venues/routes";
import { walletRouter } from "./modules/wallet/routes";

export const app = express();
app.disable("x-powered-by");
// Vercel and Render pass requests on, so the visitor's own address is in a header. Someone who asks
// Render directly can make one up; it is only used for limits on people who are not signed in.
app.set("trust proxy", true);
app.use(express.json({ limit: "300kb" })); // room for a CSV of 1000 people

// Replies are about one person, so nothing between us and the browser may keep a copy. They are data,
// so a browser must never show one as a page. The headers of the page itself are in vercel.json.
app.use("/api", (_req, res, next) => {
  res.set({ "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'" });
  next();
});

app.get("/api/health", async (_req, res) => {
  await db.execute(sql`select 1`);
  res.json({ status: "ok" });
});

// From here on, req.user is the logged-in person, if there is one.
app.use(cookieParser());
app.use(loadUser);
app.use(limitEveryone());
app.post("/api/auth/demo", limitDemoSignIns());
app.use(watch); // writes refused attempts in the activity log

app.use("/api/auth", authRouter);
app.use("/api/roles", requirePermission("canManageUsers"), rolesRouter);
app.use("/api/members", requirePermission("canManageUsers"), membersRouter);
app.use("/api/activity", requirePermission("canManageUsers"), activityRouter);
app.use("/api/dashboard", requirePermission("canViewDashboard"), dashboardRouter);
app.use("/api/venues", requireLogin, venuesRouter);
app.use("/api/bookings", requireLogin, bookingsRouter);
app.use("/api/allotment", requireLogin, allotmentRouter);
app.use("/api/wallet", requireLogin, walletRouter);
app.use("/api/events", requireLogin, eventsRouter);
app.use("/api/passes", requireLogin, passesRouter);
app.use("/api/guests", requireLogin, guestsRouter);
app.use("/api/main-gate", requireLogin, mainGateRouter);
app.use("/api/announcements", requireLogin, announcementsRouter);
app.use("/api/updates", requireLogin, updatesRouter);
app.get("/api/fest-dates", async (_req, res) => {
  res.json(await getFestDates()); // no login: for the sign-in page
});
app.use("/api/public-events", publicEventRouter); // no login: for shared links
app.use("/api/guest-pass", guestPassRouter); // no login: guests have no account

// Order matters: these run only if nothing above handled the request.
app.use(notFound);
app.use(errorHandler);
