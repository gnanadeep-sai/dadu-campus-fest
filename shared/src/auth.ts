import { z } from "zod";
import { LIMITS, textUpTo } from "./limits";
import { MAX_CLUB_PHONES, phonesSchema } from "./phones";

// Anyone with this kind of email is a student unless an admin gives them another role.
export const isBitsEmail = (email: string) =>
  email.toLowerCase().endsWith("@hyderabad.bits-pilani.ac.in");

// What the page sends: the signed note from Google.
export const googleLoginSchema = z.object({ credential: z.string().min(1).max(10_000) });

export const permissionsSchema = z.object({
  canGetPasses: z.boolean(),
  canUseWallet: z.boolean(),
  canRequestRooms: z.boolean(),
  canManageEvents: z.boolean(),
  canRedeemCoupons: z.boolean(),
  canApproveBookings: z.boolean(),
  canCheckInGuests: z.boolean(),
  canSeeGateHistory: z.boolean(),
  canViewDashboard: z.boolean(),
  canManageUsers: z.boolean(),
});

type Permissions = z.infer<typeof permissionsSchema>;
function hasOnly(allowed: (keyof Permissions)[], permissions: Permissions) {
  const theirs = permissionsSchema.keyof().options.filter((name) => permissions[name]);
  return theirs.length > 0 && theirs.every((name) => allowed.includes(name));
}

// People with a single job here, who see only the pages for it: running a stall, or the main gate.
export const isStallOnly = (permissions: Permissions) => hasOnly(["canRedeemCoupons"], permissions);
export const isGateOnly = (permissions: Permissions) => hasOnly(["canCheckInGuests", "canSeeGateHistory"], permissions);

// The logged-in person, as the page sees them.
export const currentUserSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  displayName: z.string(),
  needsName: z.boolean(), // they have to choose a display name before anything else
  pictureUrl: z.string().nullable(),
  phones: z.array(z.string()), // for clubs: shown on their events
  role: z.string(),
  permissions: permissionsSchema,
});

export type CurrentUser = z.infer<typeof currentUserSchema>;

// Several people may have the same name. Letters of every language are fine; \p{M} is for the vowel
// signs that languages such as Hindi and Telugu write around a letter.
export const displayNameSchema = z
  .string()
  .max(1000) // before any work is done on it
  .transform((name) => name.replace(/\s+/g, " ").trim())
  .pipe(textUpTo(LIMITS.displayName, "The name").regex(/^[\p{L}\p{M} ]*\p{L}[\p{L}\p{M} ]*$/u, "Use only letters and spaces"));
export const chooseNameSchema = z.object({ displayName: displayNameSchema });

// What people may change about themselves. The name only if they manage users: everyone else
// chooses it once.
export const profileSchema = z.object({
  displayName: displayNameSchema.optional(),
  // Only for people who organise events. Left out, the numbers stay as they are.
  phones: phonesSchema(MAX_CLUB_PHONES).optional(),
});

export type Profile = z.infer<typeof profileSchema>;

// The roles that have a demo account, in the order the login page shows them.
export const demoRoles = ["student", "attendee", "club", "vendor", "security", "coordinator", "admin"] as const;
export const demoRoleSchema = z.enum(demoRoles);
export const demoLoginSchema = z.object({ role: demoRoleSchema });

export type DemoRole = z.infer<typeof demoRoleSchema>;
