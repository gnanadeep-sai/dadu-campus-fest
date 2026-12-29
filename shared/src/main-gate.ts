import { z } from "zod";
import { gateCodeSchema } from "./codes";
import { guestCardSchema } from "./guests";
import { pageOf } from "./pages";

// The people who need a QR to get onto the campus and off it again. Guests from outside have
// their own kind, which works once.
export const isAttendee = (roleName: string) => roleName === "attendee";

// Between which moments an attendee may enter. Empty means no limit on that side. Leaving is
// always possible.
export const entryTimesSchema = z
  .object({ earliest: z.iso.datetime({ offset: true }).nullable(), latest: z.iso.datetime({ offset: true }).nullable() })
  .refine(({ earliest, latest }) => !earliest || !latest || Date.parse(earliest) < Date.parse(latest), "The latest check-in must be after the earliest");
export type EntryTimes = z.infer<typeof entryTimesSchema>;

// What an attendee sees about their own QR.
export const attendeePassSchema = z.object({
  code: z.string(),
  earliest: z.string().nullable(),
  latest: z.string().nullable(),
  isInside: z.boolean(),
  lastScanAt: z.string().nullable(),
});
export type AttendeePass = z.infer<typeof attendeePassSchema>;

const directionSchema = z.enum(["in", "out"]);
export type Direction = z.infer<typeof directionSchema>;
export const gateScanSchema = z.object({ code: gateCodeSchema, direction: directionSchema });

export const gateMovementSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  direction: directionSchema,
  at: z.string(),
  guest: guestCardSchema.omit({ name: true }).nullable(), // where a guest has to go; empty for attendees
});
export type GateMovement = z.infer<typeof gateMovementSchema>;

export const gateHistorySchema = z.object({
  lines: z.array(gateMovementSchema.extend({ by: z.string().nullable() })), // the newest first, with who scanned them
  ...pageOf,
});
export type GateHistory = z.infer<typeof gateHistorySchema>;
