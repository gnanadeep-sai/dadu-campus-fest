import { z } from "zod";

// Validate configuration at startup, so a missing value fails immediately with a
// clear message instead of causing a confusing error later.
export const env = z
  .object({
    NODE_ENV: z.string().default("development"),
    DATABASE_URL: z.url(),
    GOOGLE_CLIENT_ID: z.string().endsWith(".apps.googleusercontent.com"),
    // Several emails separated by commas. This list is the only way to become an admin.
    ADMIN_EMAILS: z
      .string()
      .default("")
      .transform((list) => list.split(",").map((email) => email.trim().toLowerCase()).filter(Boolean)),
    // Shows buttons on the login page that let anyone in as a made-up person.
    DEMO_LOGIN: z
      .enum(["on", "off"])
      .default("off")
      .transform((value) => value === "on"),
    // For emailing guests their QR, through Brevo. Without them everything works, but nothing is sent.
    BREVO_API_KEY: z.string().optional().transform((key) => key || undefined),
    EMAIL_FROM: z.union([z.literal(""), z.email()]).optional().transform((email) => email || undefined),
    // The address of the page, for links in emails.
    APP_URL: z.union([z.literal(""), z.url()]).optional().transform((url) => (url || "http://localhost:5173").replace(/\/+$/, "")),
    // Hosting providers set PORT. Locally API_PORT wins, because dev tools may set
    // PORT for the Vite page and Express would otherwise take the same port.
    PORT: z.coerce.number().int().default(3000),
    API_PORT: z.coerce.number().int().optional(),
  })
  .transform(({ API_PORT, ...rest }) => ({ ...rest, PORT: API_PORT ?? rest.PORT }))
  .parse(process.env);
