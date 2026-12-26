import { z } from "zod";

const HOUR = 60 * 60 * 1000;
export const MAX_BOOKING_HOURS = 24;

// The fest runs on Indian time, whatever the clock of the device or the server says.
export const istTime = (date: string, time = "00:00") => new Date(`${date}T${time}:00+05:30`);

// approved, rejected and cancelled are final, except that an approved booking can be cancelled.
// blocked is not a request: an admin closed the room for that time.
export const bookingStatusSchema = z.enum(["pending", "approved", "rejected", "cancelled", "blocked"]);
export type BookingStatus = z.infer<typeof bookingStatusSchema>;

const time = z.iso.datetime({ offset: true, error: "Choose a date and time" });

export const newBookingSchema = z
  .object({
    venueId: z.uuid("Choose a venue"),
    purpose: z
      .string()
      .trim()
      .min(3, "Say what the room is for, in at least 3 characters")
      .max(100, "Keep the purpose under 100 characters"),
    headcount: z.number("Enter how many people will come").int("Enter a whole number of people").min(1, "At least one person has to come").max(100_000),
    requirements: z.string().trim().max(500, "Keep the requirements under 500 characters"),
    startsAt: time,
    endsAt: time,
  })
  .refine(({ startsAt, endsAt }) => Date.parse(endsAt) > Date.parse(startsAt), "The end must be after the start")
  .refine(
    ({ startsAt, endsAt }) => Date.parse(endsAt) - Date.parse(startsAt) <= MAX_BOOKING_HOURS * HOUR,
    `A booking can last at most ${MAX_BOOKING_HOURS} hours`,
  );
export type NewBooking = z.infer<typeof newBookingSchema>;

export const rejectBookingSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, "Give a reason, so they know what to change")
    .max(300, "Keep the reason under 300 characters"),
});

// A booking as its requester and the approvers see it.
export const bookingSchema = z.object({
  id: z.uuid(),
  venue: z.object({ id: z.uuid(), name: z.string(), capacity: z.number() }),
  requestedBy: z.object({ id: z.uuid(), name: z.string() }),
  purpose: z.string(),
  headcount: z.number(),
  requirements: z.string().nullable(),
  startsAt: z.string(),
  endsAt: z.string(),
  status: bookingStatusSchema,
  decidedBy: z.string().nullable(), // a name
  decidedAt: z.string().nullable(),
  rejectionReason: z.string().nullable(),
  cancellationReason: z.string().nullable(), // set when an admin cancelled it to block the room
  clashes: z.boolean(), // the room is already booked or blocked for part of this time
});
export type Booking = z.infer<typeof bookingSchema>;

// An admin closes one or more rooms for a time.
export const newBlockSchema = z
  .object({
    venueIds: z.array(z.uuid()).min(1, "Choose at least one room").max(500),
    startsAt: time,
    endsAt: time,
    reason: z
      .string()
      .trim()
      .min(3, "Give a reason, in at least 3 characters")
      .max(100, "Keep the reason under 100 characters"),
    // The approved bookings the admin has seen and agreed to cancel.
    cancelIds: z.array(z.uuid()).max(2000),
  })
  .refine(({ startsAt, endsAt }) => Date.parse(endsAt) > Date.parse(startsAt), "The end must be after the start");
export type NewBlock = z.infer<typeof newBlockSchema>;

// Not blocked means that approved bookings are in the way, and the admin has to agree first.
export const blockResultSchema = z.object({
  blocked: z.boolean(),
  inTheWay: z.array(
    z.object({
      id: z.uuid(),
      venue: z.string(),
      purpose: z.string(),
      requestedBy: z.string(),
      startsAt: z.string(),
      endsAt: z.string(),
    }),
  ),
});
export type BlockResult = z.infer<typeof blockResultSchema>;

export const MAX_FEST_DAYS = 14;

// When rooms can be booked. An admin sets it for the whole fest.
export const bookingWindowSchema = z
  .object({ opensAt: time, closesAt: time })
  .refine(({ opensAt, closesAt }) => Date.parse(closesAt) > Date.parse(opensAt), "The end must be after the start")
  .refine(
    ({ opensAt, closesAt }) => Date.parse(closesAt) - Date.parse(opensAt) <= MAX_FEST_DAYS * 24 * HOUR,
    `The fest can last at most ${MAX_FEST_DAYS} days`,
  );
export type BookingWindow = z.infer<typeof bookingWindowSchema>;

// Changing the times keeps existing bookings, so the admin is told how many are now outside.
export const savedWindowSchema = z.object({ bookingsOutside: z.number() });

// One coloured block on the timeline. Details of requests that are not decided yet stay private.
export const calendarBookingSchema = z.object({
  id: z.uuid(),
  venueId: z.uuid(),
  startsAt: z.string(),
  endsAt: z.string(),
  status: z.enum(["pending", "approved", "blocked"]),
  purpose: z.string().nullable(), // for a blocked time, the reason
  requestedBy: z.string().nullable(),
});
export type CalendarBooking = z.infer<typeof calendarBookingSchema>;
