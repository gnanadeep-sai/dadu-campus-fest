import { z } from "zod";

// The API contract for a venue: checked at runtime by Zod, and the source of the
// compile-time type below, so the two cannot drift apart.
export const venueSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  capacity: z.number().int().positive(),
});

export type Venue = z.infer<typeof venueSchema>;
