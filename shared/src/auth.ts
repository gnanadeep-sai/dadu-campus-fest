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
  canViewDashboard: z.boolean(),
  canManageUsers: z.boolean(),
});

// Someone who runs a stall and does nothing else here. They see only the pages for their stall.
export const isStallOnly = ({ canRedeemCoupons, ...others }: z.infer<typeof permissionsSchema>) => canRedeemCoupons && !Object.values(others).includes(true);

// The logged-in person, as the page sees them.
export const currentUserSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  displayName: z.string(),
  pictureUrl: z.string().nullable(),
  phones: z.array(z.string()), // for clubs: shown on their events
  role: z.string(),
  permissions: permissionsSchema,
});

export type CurrentUser = z.infer<typeof currentUserSchema>;

// What people may change about themselves.
export const profileSchema = z.object({
  displayName: textUpTo(LIMITS.displayName, "The name")
    // Also refuses names made only of spaces or invisible characters.
    .regex(/[\p{L}\p{N}]/u, "Use at least one letter or number"),
  // Only for people who organise events. Left out, the numbers stay as they are.
  phones: phonesSchema(MAX_CLUB_PHONES).optional(),
});

export type Profile = z.infer<typeof profileSchema>;

// The roles that have a demo account, in the order the login page shows them.
export const demoRoles = ["student", "attendee", "club", "vendor", "coordinator", "admin"] as const;
export const demoRoleSchema = z.enum(demoRoles);
export const demoLoginSchema = z.object({ role: demoRoleSchema });

export type DemoRole = z.infer<typeof demoRoleSchema>;
