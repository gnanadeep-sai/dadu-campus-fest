import { z } from "zod";
import { LIMITS, pageNumber } from "./limits";
import { pageOf } from "./pages";

// Everything the activity log knows about, in the groups its filter shows.
export const activityGroups = {
  "Sign-in": {
    "auth.sign-in": "Sign in",
    "auth.sign-out": "Sign out",
    "auth.sign-out-elsewhere": "Sign out on other devices",
    "auth.name": "Choose a name",
    "auth.profile": "Edit own profile",
  },
  Passes: {
    "passes.get": "Get passes",
    "passes.give": "Give a pass",
    "passes.remove": "Take a pass away",
    "passes.scan": "Scan an event pass",
  },
  Wallet: {
    "wallet.coupon": "Buy a coupon",
    "wallet.pay": "Pay a stall",
    "wallet.refund": "Refund",
    "wallet.stall": "Stop or start payments",
    "wallet.note": "Edit a payment's note",
  },
  "Main gate": {
    "gate.in": "Scan in",
    "gate.out": "Scan out",
  },
  Events: {
    "events.add": "Add an event",
    "events.change": "Edit an event",
    "events.cancel": "Cancel an event",
    "events.passes-open": "Stop or start passes",
    "events.helper-add": "Add a helper",
    "events.helper-remove": "Remove a helper",
  },
  Announcements: {
    "announcements.post": "Post an announcement",
    "announcements.remove": "Remove an announcement",
  },
  Guests: {
    "guests.ask": "Ask for a guest",
    "guests.change": "Edit a guest request",
    "guests.remove": "Remove a guest",
    "guests.approve": "Approve a guest",
    "guests.reject": "Reject a guest",
    "guests.revoke": "Revoke a guest's QR",
    "guests.email": "Email a guest",
  },
  Rooms: {
    "rooms.request": "Request a room",
    "rooms.withdraw": "Cancel a room request",
    "rooms.preset": "Set a request by hand",
    "rooms.approve": "Approve a room",
    "rooms.reject": "Reject a room request",
    "rooms.move": "Move a booking",
    "rooms.cancel": "Cancel a room",
    "rooms.block": "Block a room",
    "rooms.unblock": "Unblock a room",
    "venues.add": "Add a room",
    "venues.change": "Edit a room",
    "venues.delete": "Delete a room",
  },
  "People and roles": {
    "people.add": "Add a person",
    "people.role": "Change a person's role",
    "people.remove": "Remove a person",
    "people.return": "Bring back a person",
    "people.rename": "Rename a person",
    "people.times": "Edit entry times",
    "roles.add": "Add a role",
    "roles.permission": "Change a permission",
    "roles.delete": "Delete a role",
  },
  Settings: {
    "settings.hours": "Edit the booking hours",
    "settings.requests": "Edit the booking settings",
  },
  Other: {
    "other.refused": "No permission",
  },
} as const;

type Groups = typeof activityGroups;
export type Action = { [Group in keyof Groups]: keyof Groups[Group] }[keyof Groups];

export const activityLabels = Object.assign({}, ...Object.values(activityGroups)) as Record<Action, string>;
export const activityActions = Object.keys(activityLabels) as [Action, ...Action[]];
const actionSchema = z.enum(activityActions);

const outcomeSchema = z.enum(["done", "refused"]);

const named = z.object({ id: z.uuid(), name: z.string() });
export type Named = z.infer<typeof named>;

const changeSchema = z.object({ what: z.string(), before: z.string(), after: z.string() });
export type ActivityChange = z.infer<typeof changeSchema>;

// Names are as they were at that moment, so a line stays true when something is renamed or removed.
const activityLineSchema = z.object({
  id: z.number().int(),
  at: z.string(),
  action: actionSchema,
  outcome: outcomeSchema,
  actor: named.extend({ role: z.string() }).nullable(), // empty when nobody was signed in
  stranger: z.string().nullable(), // the email, when somebody who is not on the fest list tried to sign in
  person: named.nullable(), // whom it happened to, when that is someone else
  event: named.nullable(),
  venue: named.nullable(),
  amountPaise: z.number().int().nullable(),
  details: z.string().nullable(), // more about it, or why it was refused
  changes: z.array(changeSchema),
});
export type ActivityLine = z.infer<typeof activityLineSchema>;
export const activityListSchema = z.object({ lines: z.array(activityLineSchema), ...pageOf });

const oneOf = z.uuid().optional().catch(undefined);
const moment = z.iso.datetime({ offset: true }).optional().catch(undefined);
const amount = z.coerce.number().int().min(0).max(100_000_000).optional().catch(undefined);

// What the page can ask for. All of it comes from the address, so anything odd is left out.
export const activityFilterSchema = z.object({
  page: pageNumber,
  search: z.string().trim().max(LIMITS.search).catch(""),
  // Several actions separated by commas. Unknown ones are dropped.
  actions: z
    .string()
    .transform((list) => activityActions.filter((action) => list.split(",").includes(action)))
    .catch([]),
  outcome: outcomeSchema.optional().catch(undefined),
  person: oneOf,
  part: z.enum(["any", "actor", "person"]).catch("any"), // did it, or it happened to them
  role: z.string().max(LIMITS.roleName).optional().catch(undefined), // of whoever did it
  event: oneOf,
  venue: oneOf,
  from: moment,
  until: moment,
  least: amount, // in paise
  most: amount,
  order: z.enum(["newest", "oldest"]).catch("newest"),
});
export type ActivityFilter = z.infer<typeof activityFilterSchema>;

// For the boxes that find a person, an event or a venue while typing.
export const findKindSchema = z.enum(["person", "event", "venue"]);
export type FindKind = z.infer<typeof findKindSchema>;
export const foundSchema = z.array(named.extend({ about: z.string().nullable() })); // about: tells two with the same name apart
export type Found = z.infer<typeof foundSchema>[number];
