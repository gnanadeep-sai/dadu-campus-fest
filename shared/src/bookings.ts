import { z } from "zod";
import { LIMITS, optionalText, textUpTo } from "./limits";

const HOUR = 60 * 60 * 1000;
export const MAX_BOOKING_HOURS = 24;

// approved, rejected and cancelled are final, except that an approved booking can be cancelled.
// blocked is not a request: an admin closed the room for that time.
const bookingStatusSchema = z.enum(["pending", "approved", "rejected", "cancelled", "blocked"]);

export const bookingTime = z.iso.datetime({ offset: true, error: "Choose a date and time" });

// What every request says about itself.
export const bookingAbout = {
  eventId: z.uuid("Choose the event this room is for"), // a room is always for one of your own events
  headcount: z.number("Enter how many people will come").int("Enter a whole number of people").min(1, "At least one person has to come").max(100_000),
  requirements: textUpTo(LIMITS.requirements, "What you need"),
};

// A normal request: one room, one time.
export const newBookingSchema = z
  .object({ ...bookingAbout, venueId: z.uuid("Choose a room"), startsAt: bookingTime, endsAt: bookingTime })
  .refine(({ startsAt, endsAt }) => Date.parse(endsAt) > Date.parse(startsAt), "The end must be after the start")
  .refine(
    ({ startsAt, endsAt }) => Date.parse(endsAt) - Date.parse(startsAt) <= MAX_BOOKING_HOURS * HOUR,
    `A booking can last at most ${MAX_BOOKING_HOURS} hours`,
  );
export type NewBooking = z.infer<typeof newBookingSchema>;

export const approvalNote = optionalText(LIMITS.approvalNote, "The note").optional();
export const approveBookingSchema = z.object({ note: approvalNote });

export const rejectBookingSchema = z.object({
  reason: textUpTo(LIMITS.rejectionReason, "The reason").min(3, "Give a reason, so they know what to change"),
});

export const deleteBookingSchema = z.object({
  reason: textUpTo(LIMITS.rejectionReason, "The reason").min(3, "Give a reason, so they know why"),
});

// A booking as its requester and the approvers see it.
export const bookingSchema = z.object({
  id: z.uuid(),
  venue: z.object({ id: z.uuid(), name: z.string(), capacity: z.number() }),
  requestedBy: z.object({ id: z.uuid(), name: z.string() }),
  purpose: z.string(), // the name of the event
  headcount: z.number(),
  requirements: z.string().nullable(),
  startsAt: z.string(),
  endsAt: z.string(),
  status: bookingStatusSchema,
  decidedBy: z.string().nullable(), // a name
  rejectionReason: z.string().nullable(),
  approvalNote: z.string().nullable(),
  cancellationReason: z.string().nullable(), // set when someone other than the club cancelled it
  clashes: z.boolean(), // the room is already booked or blocked for part of this time
  flexible: z.boolean(), // came from a flexible request, so it can be moved within that
});
export type Booking = z.infer<typeof bookingSchema>;

// An admin closes one or more rooms for a time.
export const newBlockSchema = z
  .object({
    venueIds: z.array(z.uuid()).min(1, "Choose at least one room").max(500),
    startsAt: bookingTime,
    endsAt: bookingTime,
    reason: textUpTo(LIMITS.blockReason, "The reason").min(3, "Give a reason, in at least 3 characters"),
    // The approved bookings the admin has seen and agreed to cancel.
    cancelIds: z.array(z.uuid()).max(2000),
  })
  .refine(({ startsAt, endsAt }) => Date.parse(endsAt) > Date.parse(startsAt), "The end must be after the start");
export type NewBlock = z.infer<typeof newBlockSchema>;

// Not blocked means that approved bookings are in the way, and the admin has to agree first.
const oneInTheWay = z.object({
  id: z.uuid(),
  venue: z.string(),
  purpose: z.string(),
  requestedBy: z.string(),
  startsAt: z.string(),
  endsAt: z.string(),
});
const inTheWay = z.array(oneInTheWay);
export type InTheWay = z.infer<typeof inTheWay>;
export const blockResultSchema = z.object({ blocked: z.boolean(), inTheWay });
export type BlockResult = z.infer<typeof blockResultSchema>;

// What is lost when a room is deleted, for the admin to see first.
export const venueUsesSchema = z.object({
  inTheWay: z.array(oneInTheWay.extend({ waiting: z.boolean(), passes: z.number() })), // passes for its event
  blocks: z.number(),
  flexible: z.number(), // waiting requests that named this room
  onlyHere: z.number(), // those of them that accept no other room
});
export type VenueUses = z.infer<typeof venueUsesSchema>;

// The bookings and requests the admin saw and agreed to lose.
export const deleteVenueSchema = z.object({ cancelIds: z.array(z.uuid()).max(2000) });
export const deleteVenueResultSchema = z.object({ deleted: z.boolean() }); // false when there are others by now
export type DeleteVenueResult = z.infer<typeof deleteVenueResultSchema>;

const MAX_FEST_DAYS = 14;

// When rooms can be booked. An admin sets it for the whole fest.
export const bookingWindowSchema = z
  .object({ opensAt: bookingTime, closesAt: bookingTime })
  .refine(({ opensAt, closesAt }) => Date.parse(closesAt) > Date.parse(opensAt), "The end must be after the start")
  .refine(
    ({ opensAt, closesAt }) => Date.parse(closesAt) - Date.parse(opensAt) <= MAX_FEST_DAYS * 24 * HOUR,
    `The fest can last at most ${MAX_FEST_DAYS} days`,
  );
export type BookingWindow = z.infer<typeof bookingWindowSchema>;

// The same two moments, for people who are not signed in.
export const festDatesSchema = z.object({ opensAt: z.string(), closesAt: z.string() });
export type FestDates = z.infer<typeof festDatesSchema>;

// What everyone needs to know before asking for a room.
export const bookingRulesSchema = z.object({ opensAt: z.string(), closesAt: z.string(), flexible: z.boolean(), accepting: z.boolean() });
export type BookingRules = z.infer<typeof bookingRulesSchema>;

// Set by an admin for the whole fest. Whatever is left out stays as it is.
export const changeBookingSettingsSchema = z.object({
  flexible: z.boolean().optional(), // or normal. Can only be switched while no request is waiting
  accepting: z.boolean().optional(), // whether clubs can send new requests
});
export type ChangeBookingSettings = z.infer<typeof changeBookingSettingsSchema>;
export const bookingSettingsSchema = z.object({ flexible: z.boolean(), accepting: z.boolean(), waiting: z.number().int() });

// Changing the times keeps existing bookings, so the admin is told how many are now outside.
export const savedWindowSchema = z.object({ bookingsOutside: z.number() });

// One coloured block on the timeline. Details of requests that are not decided yet stay private.
export const calendarBookingSchema = z.object({
  id: z.uuid(),
  venueId: z.uuid(),
  startsAt: z.string(),
  endsAt: z.string(),
  status: z.enum(["pending", "approved", "blocked"]),
  purpose: z.string().nullable(), // the event, or the reason of a block. Empty for private events
  requestedBy: z.string().nullable(),
});
export type CalendarBooking = z.infer<typeof calendarBookingSchema>;
