import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import type { TestProject } from "vitest/node";

const SERVER = "postgres://fest:fest_local_only@localhost:5432";

// Runs once before the tests: a fresh test database with every migration applied,
// then one copy of it for each worker.
export default async function setup(project: TestProject) {
  const workers = Number(project.vitest.config.maxWorkers);
  const main = new pg.Client(`${SERVER}/fest`);
  await main.connect();
  await main.query("drop database if exists fest_test with (force)");
  await main.query("create database fest_test");
  await main.end();

  const pool = new pg.Pool({ connectionString: `${SERVER}/fest_test` });
  await migrate(drizzle(pool), { migrationsFolder: "./drizzle" });
  await pool.end();

  const copier = new pg.Client(`${SERVER}/fest`);
  await copier.connect();
  for (let worker = 1; worker <= workers; worker++) {
    await copier.query(`drop database if exists fest_test_${worker} with (force)`);
    await copier.query(`create database fest_test_${worker} template fest_test`);
  }
  await copier.end();
}
