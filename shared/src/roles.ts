import { z } from "zod";
import { permissionsSchema } from "./auth";

export const permissionSchema = permissionsSchema.keyof();
export type Permission = z.infer<typeof permissionSchema>;

export const roleSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  builtIn: z.boolean(),
  memberCount: z.number().int(),
  permissions: permissionsSchema,
});
export type Role = z.infer<typeof roleSchema>;

export const newRoleSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "The name needs at least 2 characters")
    .max(30, "The name can have at most 30 characters")
    .regex(/^[\p{L}\p{N} _-]+$/u, "Use only letters, numbers, spaces, - and _"),
});

export const changePermissionSchema = z.object({
  permission: permissionSchema,
  allowed: z.boolean(),
});

export const memberSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  // Empty until the person signs in for the first time.
  displayName: z.string().nullable(),
  pictureUrl: z.string().nullable(),
});
export type Member = z.infer<typeof memberSchema>;

export const memberListSchema = z.object({
  members: z.array(memberSchema), // the first 50 matches
  total: z.number().int(), // how many match altogether
});

export const addMembersSchema = z.object({
  emails: z.array(z.string()).min(1, "Enter at least one email").max(500, "Add at most 500 people at a time"),
});

// One result per email, so good emails go through even when others have mistakes.
export const addMemberResultSchema = z.object({
  email: z.string(),
  status: z.enum(["added", "moved", "unchanged", "failed"]),
  message: z.string(),
});
export type AddMemberResult = z.infer<typeof addMemberResultSchema>;

// Permissions that can never be given. PostgreSQL also enforces the admin-only ones.
const adminOnly: Permission[] = ["canViewDashboard", "canManageUsers"];
const neverFor: Record<string, Permission[]> = {
  student: ["canManageEvents", "canRedeemCoupons"],
  attendee: ["canRequestRooms", "canManageEvents", "canScanPasses", "canRedeemCoupons"],
  vendor: ["canRequestRooms", "canManageEvents", "canScanPasses"],
};

// Used by the server to refuse a change, and by the page to grey out the switch.
export function isLocked(roleName: string, permission: Permission): boolean {
  if (roleName === "admin") return true; // admin always has everything
  return adminOnly.includes(permission) || (neverFor[roleName]?.includes(permission) ?? false);
}
