import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globalSetup: "./test/global-setup.ts",
    // Tests use their own database, so they never touch the real data.
    env: {
      DATABASE_URL: "postgres://fest:fest_local_only@localhost:5432/fest_test",
      GOOGLE_CLIENT_ID: "test.apps.googleusercontent.com",
      ADMIN_EMAILS: "admin@example.com",
    },
    // All test files share one database, so run them one after another.
    fileParallelism: false,
  },
});
