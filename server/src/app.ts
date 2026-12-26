import { sql } from "drizzle-orm";
import cookieParser from "cookie-parser";
import express from "express";
import { db } from "./db";
import { loadUser, requireLogin, requirePermission } from "./middleware/auth";
import { errorHandler, notFound } from "./middleware/errors";
import { authRouter } from "./modules/auth/routes";
import { membersRouter, rolesRouter } from "./modules/roles/routes";
import { venuesRouter } from "./modules/venues/routes";

export const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "200kb" })); // room for a CSV of 1000 people

app.get("/api/health", async (_req, res) => {
  await db.execute(sql`select 1`);
  res.json({ status: "ok" });
});

// From here on, req.user is the logged-in person, if there is one.
app.use(cookieParser());
app.use(loadUser);

app.use("/api/auth", authRouter);
app.use("/api/roles", requirePermission("canManageUsers"), rolesRouter);
app.use("/api/members", requirePermission("canManageUsers"), membersRouter);
app.use("/api/venues", requireLogin, venuesRouter);

// Order matters: these run only if nothing above handled the request.
app.use(notFound);
app.use(errorHandler);
