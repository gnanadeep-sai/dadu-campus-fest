import { Router } from "express";
import { getDashboard } from "./dashboard";

// app.ts already checks the permission before anything here runs.
export const dashboardRouter = Router();

dashboardRouter.get("/", async (_req, res) => {
  res.json(await getDashboard());
});
