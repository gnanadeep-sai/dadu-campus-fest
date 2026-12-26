import type { Venue } from "@fest/shared";
import { asc } from "drizzle-orm";
import { Router } from "express";
import { db } from "../../db";
import { venues } from "../../db/schema";

export const venuesRouter = Router();

venuesRouter.get("/", async (_req, res) => {
  // SELECT id, name, capacity FROM venues ORDER BY name;
  const rows: Venue[] = await db.select().from(venues).orderBy(asc(venues.name));
  res.json(rows);
});
