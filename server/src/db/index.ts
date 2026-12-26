import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { env } from "../env";
import * as schema from "./schema";

// A pool keeps several connections open and lends one to each query.
export const pool = new pg.Pool({
  connectionString: env.DATABASE_URL,
  connectionTimeoutMillis: 5000,
});

// Without a listener, an idle connection dropping would crash the process.
pool.on("error", (err) => console.error("Idle database connection failed:", err.message));

export const db = drizzle(pool, { schema });
