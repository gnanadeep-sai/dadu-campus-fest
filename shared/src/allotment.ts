import { z } from "zod";
import { approvalNote, bookingAbout, bookingTime, MAX_BOOKING_HOURS } from "./bookings";

// Flexible requests and the allotment. The whole design is in docs/flexible-booking.md.

export const STEP_MINUTES = 30; // times and durations are whole half hours
export const MAX_CHOICES = 3;
export const SEARCH_SECONDS = 7;

const STEP = STEP_MINUTES * 60 * 1000;
const halfHour = bookingTime.refine((value) => Date.parse(value) % STEP === 0, "Choose times on the hour or half hour");
const minutes = z
  .number("Choose how long you need the room")
  .int()
  .min(STEP_MINUTES)
  .max(MAX_BOOKING_HOURS * 60, `A booking can last at most ${MAX_BOOKING_HOURS} hours`)
  .multipleOf(STEP_MINUTES, "Choose whole half hours");

// "Any 2 to 4 hours between these times", instead of one exact slot.
export const newFlexibleRequestSchema = z
  .object({
    ...bookingAbout,
    minMinutes: minutes,
    maxMinutes: minutes,
    earliestStart: halfHour,
    latestEnd: halfHour,
    // The best first. No start means any time.
    choices: z
      .array(z.object({ venueId: z.uuid("Choose a room"), startsAt: halfHour.nullable() }))
      .max(MAX_CHOICES, `Choose at most ${MAX_CHOICES} preferences`),
    anyRoom: z.boolean(),
  })
  .refine(({ minMinutes, maxMinutes }) => minMinutes <= maxMinutes, "The longest time cannot be shorter than the shortest")
  .refine(
    ({ earliestStart, latestEnd, minMinutes }) => Date.parse(latestEnd) - Date.parse(earliestStart) >= minMinutes * 60_000,
    "There is not enough time between the earliest start and the latest end",
  )
  .refine(
    ({ choices, earliestStart, latestEnd, minMinutes }) =>
      choices.every(
        ({ startsAt }) =>
          startsAt === null ||
          (Date.parse(startsAt) >= Date.parse(earliestStart) &&
            Date.parse(startsAt) + minMinutes * 60_000 <= Date.parse(latestEnd)),
      ),
    "Every preferred start has to fit between the earliest start and the latest end",
  )
  .refine(({ choices, anyRoom }) => anyRoom || choices.length > 0, "Choose a room, or say that any room is fine");
export type NewFlexibleRequest = z.infer<typeof newFlexibleRequestSchema>;

export const flexibleRequestSchema = z.object({
  id: z.uuid(),
  requestedBy: z.object({ id: z.uuid(), name: z.string() }),
  purpose: z.string(),
  headcount: z.number(),
  requirements: z.string().nullable(),
  minMinutes: z.number(),
  maxMinutes: z.number(),
  earliestStart: z.string(),
  latestEnd: z.string(),
  choices: z.array(z.object({ venueId: z.uuid(), venue: z.string(), startsAt: z.string().nullable() })),
  anyRoom: z.boolean(),
  status: z.enum(["waiting", "rejected", "withdrawn"]), // once placed, it is shown as a booking
  rejectionReason: z.string().nullable(),
});
export type FlexibleRequest = z.infer<typeof flexibleRequestSchema>;

// What a club accepts, for whoever moves its approved booking.
export const clubWishesSchema = flexibleRequestSchema.omit({ status: true, rejectionReason: true });
export type ClubWishes = z.infer<typeof clubWishesSchema>;

export const moveBookingSchema = z.object({ venueId: z.uuid("Choose a room"), startsAt: halfHour, endsAt: halfHour });
export type MoveBooking = z.infer<typeof moveBookingSchema>;

export const MAX_PRIORITY = 9;

// What a coordinator decides about a request before the allotment. Empty parts are left to it.
export const byHandSchema = z
  .object({
    priority: z.number().int().min(1).max(MAX_PRIORITY).nullable(), // 1 is the highest, and requests can share one
    venueId: z.uuid("Choose a room").nullable(),
    startsAt: halfHour.nullable(),
    minutes: minutes.nullable(),
  })
  .refine(
    ({ priority, venueId, startsAt, minutes }) => priority !== null || (venueId ?? startsAt ?? minutes) === null,
    "A request that was set by hand needs a priority",
  );
export type ByHand = z.infer<typeof byHandSchema>;

// Only coordinators see this part.
export const waitingRequestSchema = flexibleRequestSchema.extend({
  byHand: z.object({
    priority: z.number().nullable(),
    venueId: z.uuid().nullable(),
    startsAt: z.string().nullable(),
    minutes: z.number().nullable(),
  }),
});
export type WaitingRequest = z.infer<typeof waitingRequestSchema>;

const allotOrderSchema = z.enum(["first", "largest", "fewest", "random"]);
export type AllotOrder = z.infer<typeof allotOrderSchema>;
export const searchPlanSchema = z.object({
  order: allotOrderSchema,
  goal: z.enum(["most", "order"]), // fit the most requests, or never put someone later first
});
export type SearchPlan = z.infer<typeof searchPlanSchema>;

const placedSchema = z.object({
  id: z.uuid(),
  purpose: z.string(),
  requestedBy: z.string(),
  headcount: z.number(),
  venue: z.object({ id: z.uuid(), name: z.string(), capacity: z.number() }),
  startsAt: z.string(),
  endsAt: z.string(),
  choice: z.number().nullable(), // 1 for the first preference, null for a room they did not list
  priority: z.number().nullable(),
});
export type Placed = z.infer<typeof placedSchema>;

const draftSchema = z.object({
  plans: z.number(),
  placed: z.array(placedSchema),
  unplaced: z.array(
    z.object({ id: z.uuid(), purpose: z.string(), requestedBy: z.string(), priority: z.number().nullable(), reason: z.string() }),
  ),
  firstComeFirstServed: z.number(), // how many would have a room without the allotment
  ownLeftOut: z.number(), // the coordinator's own requests, which someone else has to allot
});
export type Draft = z.infer<typeof draftSchema>;

// The search answers in several lines, so the page can show how far it is.
export const searchLineSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("progress"), plans: z.number(), placed: z.number(), total: z.number() }),
  z.object({ type: z.literal("draft"), draft: draftSchema }),
]);
export type SearchLine = z.infer<typeof searchLineSchema>;

export const confirmPlanSchema = z.object({
  placed: z
    .array(
      z.object({
        id: z.uuid(),
        venueId: z.uuid(),
        startsAt: bookingTime,
        endsAt: bookingTime,
        edited: z.boolean().optional(), // changed in the draft, so it replaces what was set by hand before
        note: approvalNote,
      }),
    )
    .min(1, "Choose at least one booking")
    .max(500),
});
export type ConfirmPlan = z.infer<typeof confirmPlanSchema>;
