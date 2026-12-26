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
