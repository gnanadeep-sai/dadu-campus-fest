import { z } from "zod";
import { gateCodeSchema } from "./codes";
import { LIMITS, optionalText, textUpTo } from "./limits";
import { pageOf } from "./pages";

export const MAX_GUESTS = 500; // for one event

// People write "behance.net/asha" as often as the whole address. Only web addresses get through,
// because an admin will click on it.
const workLink = optionalText(LIMITS.workLink, "The link")
  .transform((link) => (link && !/^https?:\/\//i.test(link) ? `https://${link}` : link))
  .refine((link) => link === null || (URL.canParse(link) && /^[^\s@]+\.[^\s@]+$/.test(new URL(link).hostname)), "Enter a web address, such as behance.net/name");

// What a club writes when it asks for a guest.
export const guestDetailsSchema = z.object({
  name: textUpTo(LIMITS.guestName, "The name").min(2, "Enter their name"),
  reason: textUpTo(LIMITS.guestReason, "The reason").min(3, "Write why they are coming"),
  workLink,
  requirements: optionalText(LIMITS.guestRequirements, "The requirements"),
  email: textUpTo(LIMITS.email, "The email").toLowerCase().pipe(z.email("Enter a valid email")),
});
export type GuestDetails = z.input<typeof guestDetailsSchema>;

export const guestSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  reason: z.string(),
  workLink: z.string().nullable(),
  requirements: z.string().nullable(),
  email: z.string(),
  status: z.enum(["waiting", "approved", "rejected", "revoked"]),
  rejectionReason: z.string().nullable(), // also why it was revoked
  emailed: z.boolean(), // their QR was sent
  arrivedAt: z.string().nullable(), // at the main gate
});
export type Guest = z.infer<typeof guestSchema>;

// Everything a guest and the people at the main gate need to know, and nothing more.
export const guestCardSchema = z.object({
  name: z.string(),
  event: z.string(),
  club: z.string(),
  phones: z.array(z.string()),
  room: z.string().nullable(), // empty until it is decided
});

// For admins.
const guestRequestSchema = guestSchema.extend({
  ...guestCardSchema.shape,
  askedAt: z.string(),
  code: z.string().nullable(), // once approved, for copying the link to the pass
});
export type GuestRequest = z.infer<typeof guestRequestSchema>;
export const guestListSchema = z.object({ guests: z.array(guestRequestSchema), ...pageOf });
export type GuestList = z.infer<typeof guestListSchema>;

// When the request they saw was sent, so an admin never approves something the club just changed.
const seen = { askedAt: z.iso.datetime() };
export const approveGuestSchema = z.object(seen);
const reason = textUpTo(LIMITS.rejectionReason, "The reason").min(3, "Write a short reason");
export const rejectGuestSchema = z.object({ ...seen, reason });
export const revokeGuestSchema = z.object({ reason });

// Why the QR could not be emailed, or null when it was.
export const emailResultSchema = z.object({ emailProblem: z.string().nullable() });

// What the guest sees with the link from their email.
export const guestPassSchema = guestCardSchema.extend({
  cancelled: z.boolean(),
  revoked: z.boolean(),
  code: z.string(),
  arrivedAt: z.string().nullable(),
});
export type GuestPass = z.infer<typeof guestPassSchema>;

export const guestScanSchema = z.object({ code: gateCodeSchema });
