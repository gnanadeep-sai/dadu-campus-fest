import { z } from "zod";
import { LIMITS, textUpTo } from "./limits";

// The API contract for a venue: checked at runtime by Zod, and the source of the
// compile-time type below, so the two cannot drift apart.
export const venueSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  capacity: z.number().int().positive(),
});

export type Venue = z.infer<typeof venueSchema>;

const MAX_CAPACITY = 100_000;
export const newVenueSchema = z.object({
  name: textUpTo(LIMITS.venueName, "The name").min(1, "Give the room a name"),
  capacity: z
    .number("Enter how many people fit")
    .int("Enter a whole number of people")
    .min(1, "At least one person has to fit")
    .max(MAX_CAPACITY, `A room holds at most ${MAX_CAPACITY.toLocaleString("en-IN")} people`),
});
export type NewVenue = z.infer<typeof newVenueSchema>;

// Making a room smaller keeps its bookings, so the admin is told how many no longer fit.
export const savedVenueSchema = z.object({ bookingsTooLarge: z.number().int() });

export const MAX_VENUES = 500;
export const MAX_VENUES_CSV = MAX_VENUES * 100;
export const TOO_MANY_VENUES = `Add at most ${MAX_VENUES} venues at a time`;
export const importVenuesSchema = z.object({
  csv: z.string().max(MAX_VENUES_CSV, `This file is too large. ${TOO_MANY_VENUES}`),
});

// One result per line, so good lines are saved even when others have mistakes.
export const venueResultSchema = z.object({
  line: z.number().int(),
  name: z.string(),
  status: z.enum(["added", "changed", "unchanged", "failed"]),
  message: z.string(),
});
export type VenueResult = z.infer<typeof venueResultSchema>;
