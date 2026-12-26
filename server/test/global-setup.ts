import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

const SERVER = "postgres://fest:fest_local_only@localhost:5432";

// Runs once before the tests: a fresh test database with every migration applied.
export default async function setup() {
  const main = new pg.Client(`${SERVER}/fest`);
  await main.connect();
  await main.query("drop database if exists fest_test with (force)");
  await main.query("create database fest_test");
  await main.end();

  const pool = new pg.Pool({ connectionString: `${SERVER}/fest_test` });
  await migrate(drizzle(pool), { migrationsFolder: "./drizzle" });
  await pool.end();
}
