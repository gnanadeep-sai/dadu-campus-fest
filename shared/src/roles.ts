import { z } from "zod";
import { permissionsSchema } from "./auth";
import { LIMITS, textUpTo } from "./limits";
import { entryTimesSchema } from "./main-gate";

export const permissionSchema = permissionsSchema.keyof();
export type Permission = z.infer<typeof permissionSchema>;

export const permissionLabels: Record<Permission, string> = {
  canGetPasses: "Get event passes",
  canUseWallet: "Use wallet",
  canRequestRooms: "Request rooms",
  canManageEvents: "Manage own events",
  canRedeemCoupons: "Take payments",
  canApproveBookings: "Approve bookings",
  canCheckInGuests: "Scan at the main gate",
  canSeeGateHistory: "See the main gate history",
  canViewDashboard: "View dashboard",
  canManageUsers: "Manage users and roles",
};

export const roleSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  builtIn: z.boolean(),
  memberCount: z.number().int(),
  permissions: permissionsSchema,
});
export type Role = z.infer<typeof roleSchema>;

export const newRoleSchema = z.object({
  name: textUpTo(LIMITS.roleName, "The name")
    .min(2, "The name needs at least 2 characters")
    .regex(/^[\p{L}\p{N} _-]+$/u, "Use only letters, numbers, spaces, - and _"),
});

export const changePermissionSchema = z.object({
  permission: permissionSchema,
  allowed: z.boolean(),
});

const memberSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  // Empty until the person signs in for the first time.
  displayName: z.string().nullable(),
  pictureUrl: z.string().nullable(),
  role: z.object({ id: z.uuid(), name: z.string() }),
  // When they may enter by the main gate. Only for attendees.
  entryTimes: entryTimesSchema.nullable(),
});
export type Member = z.infer<typeof memberSchema>;

export const memberListSchema = z.object({
  members: z.array(memberSchema), // one page of matches
  page: z.number().int(), // 1 is the first page
  pages: z.number().int(),
  total: z.number().int(), // how many match altogether
});

export type MemberList = z.infer<typeof memberListSchema>;
export const MEMBERS_PER_PAGE = 50;

// A limit on one request, so a wrong or endless list is refused straight away.
export const MAX_PEOPLE = 1000;
export const MAX_CSV_LENGTH = MAX_PEOPLE * 160;
export const TOO_MANY_PEOPLE = `Add at most ${MAX_PEOPLE} people at a time`;

export const addMembersSchema = z.object({
  emails: z.array(z.string()).min(1, "Enter at least one email").max(MAX_PEOPLE, TOO_MANY_PEOPLE),
});

// One result per email, so good emails go through even when others have mistakes.
export const addMemberResultSchema = z.object({
  email: z.string(),
  status: z.enum(["added", "moved", "unchanged", "removed", "returned", "failed"]),
  message: z.string(),
  person: z.object({ id: z.uuid(), name: z.string() }).optional(), // only for "returned": who it is, to undo it
});
export type AddMemberResult = z.infer<typeof addMemberResultSchema>;

// For actions on everyone selected on the Members page.
export const selectedPeopleSchema = z.object({
  userIds: z.array(z.uuid()).min(1, "Select at least one person").max(MAX_PEOPLE, TOO_MANY_PEOPLE),
});
export const changeRolesSchema = selectedPeopleSchema.extend({ roleId: z.uuid() });

export const importMembersSchema = z.object({
  csv: z.string().max(MAX_CSV_LENGTH, `This file is too large. ${TOO_MANY_PEOPLE}`),
});

// The line number helps the admin find a mistake in their file.
export const importResultSchema = addMemberResultSchema.extend({ line: z.number().int() });
export type ImportResult = z.infer<typeof importResultSchema>;

// Permissions that can never be given. PostgreSQL also enforces the admin-only ones.
const adminOnly: Permission[] = ["canViewDashboard", "canManageUsers"];
const neverFor: Record<string, Permission[]> = {
  student: ["canManageEvents", "canRedeemCoupons"],
  attendee: ["canRequestRooms", "canManageEvents", "canRedeemCoupons"],
  club: ["canRedeemCoupons"], // clubs earn only from passes for their events
  vendor: ["canRequestRooms", "canManageEvents"],
};

// Used by the server to refuse a change, and by the page to grey out the switch.
export function isLocked(roleName: string, permission: Permission): boolean {
  if (roleName === "admin") return true; // admin always has everything
  return adminOnly.includes(permission) || (neverFor[roleName]?.includes(permission) ?? false);
}
