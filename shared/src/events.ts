import { z } from "zod";
import { bookingTime } from "./bookings";
import { MAX_EVENT_PHONES, phonesSchema } from "./phones";
import { formatRupees } from "./wallet";

export const MAX_GUESTS = 500;

// Text that may be left empty is stored as null.
const optionalText = (max: number, what: string) =>
  z
    .string()
    .trim()
    .max(max, `Keep ${what} under ${max} characters`)
    .transform((text) => text || null);

// public: everyone sees it and can get a pass. private: only the people the club adds.
const visibilitySchema = z.enum(["public", "private"]);
export type Visibility = z.infer<typeof visibilitySchema>;
export const MAX_PRICE_PAISE = 5_000_00;
export const MAX_PEOPLE_PER_PASS = 6;

export const eventDetailsSchema = z.object({
  name: z.string().trim().min(3, "The name needs at least 3 characters").max(100, "Keep the name under 100 characters"),
  description: optionalText(1000, "the description"),
  visibility: visibilitySchema,
  // 0 is free. Changing it later does not touch passes that were already bought.
  pricePaise: z
    .number("Enter a price")
    .int("Enter a price")
    .refine((price) => price === 0 || price >= 100, "The smallest price is ₹1")
    .refine((price) => price >= 0 && price <= MAX_PRICE_PAISE, `A pass can cost at most ${formatRupees(MAX_PRICE_PAISE)}`),
  // They come in together, with one scan. Like the price, it does not touch passes already given out.
  peoplePerPass: z
    .number("Choose how many people a pass lets in")
    .int("Choose how many people a pass lets in")
    .min(1, "A pass lets in at least one person")
    .max(MAX_PEOPLE_PER_PASS, `A pass can let in at most ${MAX_PEOPLE_PER_PASS} people`),
  extraPhones: phonesSchema(MAX_EVENT_PHONES), // shown together with the numbers of the club
}).refine(({ visibility, pricePaise }) => visibility === "public" || pricePaise === 0, "People you add to a private event do not pay");
export type EventDetails = z.input<typeof eventDetailsSchema>;

export const guestKindSchema = z.enum(["guest", "performer"]);
export type GuestKind = z.infer<typeof guestKindSchema>;
const guestStatusSchema = z.enum(["invited", "accepted", "declined"]);

export const guestDetailsSchema = z.object({
  kind: guestKindSchema,
  name: z.string().trim().min(2, "Enter their name").max(100, "Keep the name under 100 characters"),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(200)
    .pipe(z.email("Enter a valid email")),
  arrivesAt: bookingTime.nullable(),
  logistics: optionalText(500, "the arrangements"),
});
export type GuestDetails = z.input<typeof guestDetailsSchema>;

// What everyone sees on the schedule.
export const scheduledEventSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  description: z.string().nullable(),
  visibility: visibilitySchema,
  pricePaise: z.number().int(), // of the whole pass, however many people it lets in
  peoplePerPass: z.number().int(),
  organiser: z.string(),
  phones: z.array(z.string()), // of the club, then the extra ones of this event
  // All three are empty until a room is confirmed.
  venue: z.string().nullable(),
  startsAt: z.string().nullable(),
  endsAt: z.string().nullable(),
});

export type ScheduledEvent = z.infer<typeof scheduledEventSchema>;

export const scheduleSchema = z.array(
  scheduledEventSchema.extend({
    // The person looking at it.
    hasPass: z.boolean(),
    isOwn: z.boolean(),
  }),
);
export type ScheduleItem = z.infer<typeof scheduleSchema>[number];

// How far the event is with getting a room.
const roomStateSchema = z.object({
  state: z.enum(["none", "waiting", "booked", "rejected", "late", "cancelled"]), // late: nobody decided in time
  reason: z.string().nullable(), // why it was rejected or cancelled
});
export type RoomState = z.infer<typeof roomStateSchema>;

export const ownEventSchema = scheduledEventSchema.extend({
  extraPhones: z.array(z.string()),
  cancelled: z.boolean(),
  room: roomStateSchema,
  passes: z.number().int(), // of people with an account
  takenPaise: z.number().int(), // paid for passes, without what was refunded
  invited: z.number().int(), // everyone on the list, whatever they answered
  accepted: z.number().int(),
});
export type OwnEvent = z.infer<typeof ownEventSchema>;

// For coordinators and admins: passes are out, but there is no room yet, so they can call the club.
export const withoutRoomSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  organiser: z.string(),
  phones: z.array(z.string()),
  room: roomStateSchema,
  passes: z.number().int(),
  takenPaise: z.number().int(),
});
export type WithoutRoom = z.infer<typeof withoutRoomSchema>;

const guestSchema = z.object({
  id: z.uuid(),
  kind: guestKindSchema,
  name: z.string(),
  email: z.string(),
  arrivesAt: z.string().nullable(),
  logistics: z.string().nullable(),
  status: guestStatusSchema,
  message: z.string().nullable(),
});
export type Guest = z.infer<typeof guestSchema>;

// Someone with an account who has a pass.
const passHolderSchema = z.object({
  id: z.uuid(), // of the pass
  name: z.string(),
  email: z.string(),
  people: z.number().int(), // that the pass lets in
  paidPaise: z.number().int(),
  checkedInAt: z.string().nullable(),
});
export type PassHolder = z.infer<typeof passHolderSchema>;

const eventHelperSchema = z.object({ id: z.uuid(), name: z.string(), email: z.string() });
export type EventHelper = z.infer<typeof eventHelperSchema>;

// For adding people to a private event, and people who help scan.
const MAX_EMAILS = 200;
export const emailsSchema = z.object({
  emails: z.array(z.string().trim().toLowerCase().max(200)).min(1, "Enter at least one email").max(MAX_EMAILS, `Add at most ${MAX_EMAILS} people at a time`),
});

export const eventPageSchema = ownEventSchema.extend({
  guests: z.array(guestSchema),
  people: z.array(passHolderSchema),
  helpers: z.array(eventHelperSchema),
});
export type EventPage = z.infer<typeof eventPageSchema>;

// The code for the private link. The server sends it once and keeps only its hash.
export const inviteCodeSchema = z.object({ code: z.string() });

export const openInvitationSchema = z.object({ code: z.string().max(100) });
export const answerInvitationSchema = openInvitationSchema.extend({
  answer: z.enum(["accepted", "declined"]),
  message: optionalText(300, "your message"),
});
export type AnswerInvitation = z.input<typeof answerInvitationSchema>;

// What the guest sees. Nothing about other guests.
export const invitationSchema = z.object({
  event: scheduledEventSchema.omit({ id: true }),
  state: z.enum(["open", "started", "over", "cancelled"]), // only an open one can be answered
  guest: guestSchema.omit({ id: true, email: true }),
  pass: z.object({ code: z.string(), checkedInAt: z.string().nullable() }).nullable(), // once they have accepted
});
export type Invitation = z.infer<typeof invitationSchema>;
