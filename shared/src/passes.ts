import { z } from "zod";
import { passCodeSchema } from "./codes";
import { scheduledEventSchema } from "./events";

// Keeps one request small. Whoever needs more can buy again.
export const MAX_PASSES_AT_ONCE = 100;

export const newPassesSchema = z.object({
  eventId: z.uuid("Choose an event"),
  count: z
    .number("Choose how many passes")
    .int("Choose how many passes")
    .min(1, "Choose at least one pass")
    .max(MAX_PASSES_AT_ONCE, `Get at most ${MAX_PASSES_AT_ONCE} passes at a time`),
  // What they saw for one pass, so nobody gets something else because the club just changed it.
  pricePaise: z.number().int(),
  people: z.number().int(),
  requestKey: z.uuid(), // the same for a repeated request, so nobody pays twice by accident
});
export type NewPasses = z.infer<typeof newPassesSchema>;

export const passesText = (count: number) => `${count} ${count === 1 ? "pass" : "passes"}`;

export const passSchema = z.object({
  id: z.uuid(),
  code: z.string(),
  people: z.number().int(), // that it lets in at most, all together
  checkedInAt: z.string().nullable(),
  paidPaise: z.number().int(),
  cancelled: z.boolean(), // the event was cancelled, and what was paid is back in the wallet
  event: scheduledEventSchema,
});
export type Pass = z.infer<typeof passSchema>;

export const checkInSchema = z.object({
  eventId: z.uuid(),
  code: passCodeSchema,
});
export type CheckIn = z.input<typeof checkInSchema>;

export const admittedSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  people: z.number().int(),
  checkedInAt: z.string(),
});
export type Admitted = z.infer<typeof admittedSchema>;

// An event as the people at its gate see it.
export const gateSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  venue: z.string(),
  startsAt: z.string(),
  endsAt: z.string(),
  capacity: z.number().int(),
  // People, not passes: one pass can let in several.
  expected: z.number().int(),
  admitted: z.number().int(),
});
export type Gate = z.infer<typeof gateSchema>;

export const gatePageSchema = gateSchema.extend({ latest: z.array(admittedSchema) }); // the newest first
export type GatePage = z.infer<typeof gatePageSchema>;
