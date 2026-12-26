import { z } from "zod";

// Anyone with this kind of email is a student unless an admin gives them another role.
export const isBitsEmail = (email: string) =>
  email.toLowerCase().endsWith("@hyderabad.bits-pilani.ac.in");

// What the page sends: the signed note from Google.
export const googleLoginSchema = z.object({ credential: z.string().min(1) });

export const permissionsSchema = z.object({
  canGetPasses: z.boolean(),
  canUseWallet: z.boolean(),
  canRequestRooms: z.boolean(),
  canManageEvents: z.boolean(),
  canScanPasses: z.boolean(),
  canRedeemCoupons: z.boolean(),
  canApproveBookings: z.boolean(),
  canViewDashboard: z.boolean(),
  canManageUsers: z.boolean(),
});

// The logged-in person, as the page sees them.
export const currentUserSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  displayName: z.string(),
  pictureUrl: z.string().nullable(),
  role: z.string(),
  permissions: permissionsSchema,
});

export type CurrentUser = z.infer<typeof currentUserSchema>;

export const DISPLAY_NAME_MAX = 50;

// What people may change about themselves.
export const profileSchema = z.object({
  displayName: z
    .string()
    .trim()
    .max(DISPLAY_NAME_MAX, `Use at most ${DISPLAY_NAME_MAX} characters`)
    // Also refuses names made only of spaces or invisible characters.
    .regex(/[\p{L}\p{N}]/u, "Use at least one letter or number"),
});

export type Profile = z.infer<typeof profileSchema>;

// The roles that have a demo account, in the order the login page shows them.
export const demoRoles = ["student", "attendee", "club", "vendor", "coordinator", "admin"] as const;
export const demoRoleSchema = z.enum(demoRoles);
export const demoLoginSchema = z.object({ role: demoRoleSchema });

export type DemoRole = z.infer<typeof demoRoleSchema>;
