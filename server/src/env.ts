import { z } from "zod";

// Validate configuration at startup, so a missing value fails immediately with a
// clear message instead of causing a confusing error later.
export const env = z
  .object({
    DATABASE_URL: z.url(),
    // Hosting providers set PORT. Locally API_PORT wins, because dev tools may set
    // PORT for the Vite page and Express would otherwise take the same port.
    PORT: z.coerce.number().int().default(3000),
    API_PORT: z.coerce.number().int().optional(),
  })
  .transform(({ API_PORT, ...rest }) => ({ ...rest, PORT: API_PORT ?? rest.PORT }))
  .parse(process.env);
