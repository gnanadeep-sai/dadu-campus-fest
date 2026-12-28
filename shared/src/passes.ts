import { z } from "zod";
import { codeSchema, PASS_QR_PREFIX } from "./codes";
import { guestKindSchema, scheduledEventSchema } from "./events";

// The price the person saw, so nobody ever pays another one because it was just changed.
export const newPassSchema = z.object({ eventId: z.uuid("Choose an event"), pricePaise: z.number().int() });
export type NewPass = z.infer<typeof newPassSchema>;

export const passSchema = z.object({
  id: z.uuid(),
  code: z.string(),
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
  passes: z.number().int(), // given out
  admitted: z.number().int(),
});
export type Gate = z.infer<typeof gateSchema>;

export const gatePageSchema = gateSchema.extend({ latest: z.array(admittedSchema) }); // the newest first
export type GatePage = z.infer<typeof gatePageSchema>;
