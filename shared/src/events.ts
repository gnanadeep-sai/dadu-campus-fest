import { z } from "zod";
import { guestSchema } from "./guests";
import { LIMITS, optionalText, textUpTo } from "./limits";
import { MAX_EVENT_PHONES, phonesSchema } from "./phones";
import { formatRupees } from "./wallet";

// public: everyone sees it and can get a pass. private: only the people the club adds.
const visibilitySchema = z.enum(["public", "private"]);
export type Visibility = z.infer<typeof visibilitySchema>;
export const MAX_PRICE_PAISE = 5_000_00;
export const MAX_PEOPLE_PER_PASS = 6;
export const MAX_PASS_LIMIT = 100_000;

const passLimitSchema = (missing: string) =>
  z
    .number(missing)
    .int("Enter a whole number of passes")
    .min(1, "There has to be at least one pass")
    .max(MAX_PASS_LIMIT, "This number is too large. Leave it empty for no limit")
    .nullable();

export const eventDetailsSchema = z.object({
  name: textUpTo(LIMITS.eventName, "The name").min(3, "The name needs at least 3 characters"),
  description: optionalText(LIMITS.eventDescription, "The description"),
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
  // How many passes there are, and how many one person can get. Null for no limit. Lowering them
  // takes no pass away.
  passLimit: passLimitSchema("Enter how many passes there are"),
  passesPerPerson: passLimitSchema("Enter how many passes one person can get"),
  extraPhones: phonesSchema(MAX_EVENT_PHONES), // shown together with the numbers of the club
}).refine(({ visibility, pricePaise }) => visibility === "public" || pricePaise === 0, "People you add to a private event do not pay");
export type EventDetails = z.input<typeof eventDetailsSchema>;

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
    myPasses: z.number().int(),
    passesPerPerson: z.number().int().nullable(), // null when there is no limit
    passesOpen: z.boolean(), // false while the club has stopped them
    passesLeft: z.number().int().nullable(), // null when there is no limit
    isOwn: z.boolean(),
  }),
);
export type ScheduleItem = z.infer<typeof scheduleSchema>[number];

// The page behind a shared link, which needs no account. The phone numbers are only filled in for
// people who are signed in.
export const publicEventSchema = scheduledEventSchema.extend({
  cancelled: z.boolean(),
  passesOpen: z.boolean(),
  passesLeft: z.number().int().nullable(), // null when there is no limit
});
export type PublicEvent = z.infer<typeof publicEventSchema>;

export const passesOpenSchema = z.object({ open: z.boolean() });

// How far the event is with getting a room.
const roomStateSchema = z.object({
  state: z.enum(["none", "waiting", "booked", "rejected", "late", "cancelled"]), // late: nobody decided in time
  reason: z.string().nullable(), // why it was rejected or cancelled, or the note of an approval
});
export type RoomState = z.infer<typeof roomStateSchema>;

export const ownEventSchema = scheduledEventSchema.extend({
  extraPhones: z.array(z.string()),
  cancelled: z.boolean(),
  room: roomStateSchema,
  passes: z.number().int(),
  passLimit: z.number().int().nullable(),
  passesPerPerson: z.number().int().nullable(),
  passesOpen: z.boolean(),
  takenPaise: z.number().int(), // paid for passes, without what was refunded
  guestCount: z.number().int(), // everyone the club asked for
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

// Someone with an account who has a pass.
const passHolderSchema = z.object({
  id: z.uuid(), // of the pass
  name: z.string(),
  email: z.string(),
  people: z.number().int(), // that the pass lets in at most
  paidPaise: z.number().int(),
  checkedInAt: z.string().nullable(),
});
export type PassHolder = z.infer<typeof passHolderSchema>;

const eventHelperSchema = z.object({ id: z.uuid(), name: z.string(), email: z.string() });
export type EventHelper = z.infer<typeof eventHelperSchema>;

// For adding people to a private event, and people who help scan.
const MAX_EMAILS = 200;
export const emailsSchema = z.object({
  emails: z.array(textUpTo(LIMITS.email, "Each email").toLowerCase()).min(1, "Enter at least one email").max(MAX_EMAILS, `Add at most ${MAX_EMAILS} people at a time`),
});

export const eventPageSchema = ownEventSchema.extend({
  guests: z.array(guestSchema),
  people: z.array(passHolderSchema),
  helpers: z.array(eventHelperSchema),
});
export type EventPage = z.infer<typeof eventPageSchema>;
