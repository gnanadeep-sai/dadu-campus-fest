import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const venues = pgTable(
  "venues",
  {
    id: uuid().primaryKey().defaultRandom(),
    name: text().notNull(),
    capacity: integer().notNull(),
  },
  (t) => [
    uniqueIndex("venues_name_lower_unique").on(sql`lower(${t.name})`),
    check("venues_capacity_positive", sql`${t.capacity} > 0`),
  ],
);

export const roles = pgTable(
  "roles",
  {
    id: uuid().primaryKey().defaultRandom(),
    name: text().notNull(),
    // Our code relies on the built-in roles, so they must not be renamed or deleted.
    builtIn: boolean("built_in").notNull().default(false),

    // Permissions. A new role starts with none.
    canGetPasses: boolean("can_get_passes").notNull().default(false),
    canUseWallet: boolean("can_use_wallet").notNull().default(false),
    canRequestRooms: boolean("can_request_rooms").notNull().default(false),
    canManageEvents: boolean("can_manage_events").notNull().default(false),
    canScanPasses: boolean("can_scan_passes").notNull().default(false),
    canRedeemCoupons: boolean("can_redeem_coupons").notNull().default(false),
    canApproveBookings: boolean("can_approve_bookings").notNull().default(false),

    // Admin only, see the check below.
    canViewDashboard: boolean("can_view_dashboard").notNull().default(false),
    canManageUsers: boolean("can_manage_users").notNull().default(false),
  },
  (t) => [
    uniqueIndex("roles_name_lower_unique").on(sql`lower(${t.name})`),
    check(
      "roles_admin_only_permissions",
      sql`${t.name} = 'admin' or not (${t.canViewDashboard} or ${t.canManageUsers})`,
    ),
  ],
);

export const users = pgTable(
  "users",
  {
    id: uuid().primaryKey().defaultRandom(),
    email: text().notNull(),
    // Must match a row in roles. A role that people still have cannot be deleted.
    roleId: uuid("role_id")
      .notNull()
      .references(() => roles.id, { onDelete: "restrict" }),

    // Empty until the person's first Google login: an admin may add them before that.
    googleId: text("google_id").unique(),
    name: text(),
    displayName: text("display_name"),

    // Empty means the page shows the first letter of the display name.
    pictureUrl: text("picture_url"),

    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("users_email_lower_unique").on(sql`lower(${t.email})`),
    index("users_role_id_idx").on(t.roleId),
  ],
);

export const sessions = pgTable(
  "sessions",
  {
    // A scrambled copy (hash) of the code in the cookie. If this table leaked,
    // the hashes could not be used to log in.
    tokenHash: text("token_hash").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("sessions_user_id_idx").on(t.userId)],
);
