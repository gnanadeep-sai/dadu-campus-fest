import { z } from "zod";
import { codeSchema, PASS_QR_PREFIX } from "./codes";
import { guestKindSchema, scheduledEventSchema } from "./events";

// The price and the number of people they saw, so nobody ever gets something else because the club
// just changed it.
export const newPassSchema = z.object({ eventId: z.uuid("Choose an event"), pricePaise: z.number().int(), people: z.number().int() });
export type NewPass = z.infer<typeof newPassSchema>;

export const passSchema = z.object({
  id: z.uuid(),
  code: z.string(),
  people: z.number().int(), // that it lets in, all together
  checkedInAt: z.string().nullable(),
  paidPaise: z.number().int(),
  cancelled: z.boolean(), // the event was cancelled, and what was paid is back in the wallet
  event: scheduledEventSchema,
});
export type Pass = z.infer<typeof passSchema>;

export const checkInSchema = z.object({
  eventId: z.uuid(),
  code: codeSchema(PASS_QR_PREFIX, "This is not an event pass"),
});
export type CheckIn = z.input<typeof checkInSchema>;

export const admittedSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  kind: z.enum([...guestKindSchema.options, "visitor"]), // visitor: someone with an account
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
