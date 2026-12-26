// Runs before each test file, and before anything connects to the database.
const worker = process.env.VITEST_POOL_ID;
if (!worker) throw new Error("Vitest did not say which worker this is");
process.env.DATABASE_URL = `postgres://fest:fest_local_only@localhost:5432/fest_test_${worker}`;
