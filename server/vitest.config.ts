import { defineConfig } from "vitest/config";


export default defineConfig({
  test: {
    globalSetup: "./test/global-setup.ts",
    // Test files run at the same time, each worker with its own database (test/use-own-database.ts).
    setupFiles: "./test/use-own-database.ts",
    maxWorkers: 4,
    // Tests never touch the real data.
    env: {
      DATABASE_URL: "postgres://fest:fest_local_only@localhost:5432/fest_test",
      GOOGLE_CLIENT_ID: "test.apps.googleusercontent.com",
      ADMIN_EMAILS: "admin@example.com",
      DEMO_LOGIN: "on",
    },
  },
});
