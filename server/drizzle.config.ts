import { existsSync } from "node:fs";
import { defineConfig } from "drizzle-kit";

// Local development reads .env; a host provides real environment variables.
if (existsSync("../.env")) process.loadEnvFile("../.env");

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dbCredentials: { url },
});
