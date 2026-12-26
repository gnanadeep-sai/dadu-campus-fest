import { sql } from "drizzle-orm";
import express from "express";
import { db } from "./db";
import { errorHandler, notFound } from "./middleware/errors";
import { venuesRouter } from "./modules/venues/routes";

export const app = express();
app.disable("x-powered-by");
app.use(express.json());

app.get("/api/health", async (_req, res) => {
  await db.execute(sql`select 1`);
  res.json({ status: "ok" });
});
app.use("/api/venues", venuesRouter);

// Order matters: these run only if nothing above handled the request.
app.use(notFound);
app.use(errorHandler);
