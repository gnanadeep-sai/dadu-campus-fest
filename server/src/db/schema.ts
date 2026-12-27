import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  bigint,
  boolean,
  check,
  index,
  integer,
  pgTable,
  primaryKey,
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

export const bookings = pgTable(
  "bookings",
  {
    id: uuid().primaryKey().defaultRandom(),
    venueId: uuid("venue_id")
      .notNull()
      .references(() => venues.id, { onDelete: "restrict" }),
    // "restrict": people with bookings cannot be deleted, so the history keeps its names.
    requestedBy: uuid("requested_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),

    purpose: text().notNull(),
    headcount: integer().notNull(),
    requirements: text(), // projector, extra chairs, ... Empty if nothing special
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),

    status: text({ enum: ["pending", "approved", "rejected", "cancelled", "blocked"] }).notNull().default("pending"),
    decidedBy: uuid("decided_by").references(() => users.id, { onDelete: "restrict" }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    rejectionReason: text("rejection_reason"),
    cancellationReason: text("cancellation_reason"), // only when an admin cancelled it to block the room
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  // "blocked" is not a booking: an admin closed the room for that time. Keeping it in this table
  // lets one rule cover both. That rule, bookings_no_overlap, is written by hand in the migrations
  // because Drizzle has no syntax for it: approved and blocked times of one venue never overlap.
  (t) => [
    index("bookings_venue_starts_idx").on(t.venueId, t.startsAt),
    index("bookings_status_starts_idx").on(t.status, t.startsAt),
    index("bookings_requested_by_idx").on(t.requestedBy),
    index("bookings_decided_by_idx").on(t.decidedBy),
    check("bookings_status_known", sql`${t.status} in ('pending', 'approved', 'rejected', 'cancelled', 'blocked')`),
    check("bookings_ends_after_start", sql`${t.endsAt} > ${t.startsAt}`),
    check("bookings_headcount_positive", sql`${t.headcount} > 0`),
    check("bookings_not_decided_by_requester", sql`${t.decidedBy} <> ${t.requestedBy}`),
    check(
      "bookings_decision_recorded",
      sql`${t.status} not in ('approved', 'rejected') or (${t.decidedBy} is not null and ${t.decidedAt} is not null)`,
    ),
    check("bookings_cancellation_reason_only_if_cancelled", sql`${t.cancellationReason} is null or ${t.status} = 'cancelled'`),
    check("bookings_rejection_has_reason", sql`${t.status} <> 'rejected' or ${t.rejectionReason} is not null`),
  ],
);

// "Any 2 to 4 hours between these times", instead of one exact slot. When rooms are allotted,
// a request that gets one becomes an approved booking. See docs/flexible-booking.md.
export const flexibleRequests = pgTable(
  "flexible_requests",
  {
    id: uuid().primaryKey().defaultRandom(),
    requestedBy: uuid("requested_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    purpose: text().notNull(),
    headcount: integer().notNull(),
    requirements: text(),

    minMinutes: integer("min_minutes").notNull(),
    maxMinutes: integer("max_minutes").notNull(),
    earliestStart: timestamp("earliest_start", { withTimezone: true }).notNull(),
    latestEnd: timestamp("latest_end", { withTimezone: true }).notNull(),
    anyRoom: boolean("any_room").notNull(), // rooms outside the preferences are fine too

    // What a coordinator decided before the allotment. Whatever is empty is left to the algorithm.
    priority: integer(), // 1 is the highest; several requests can share a number
    fixedVenueId: uuid("fixed_venue_id").references(() => venues.id, { onDelete: "restrict" }),
    fixedStart: timestamp("fixed_start", { withTimezone: true }),
    fixedMinutes: integer("fixed_minutes"),

    status: text({ enum: ["waiting", "placed", "rejected", "withdrawn"] }).notNull().default("waiting"),
    bookingId: uuid("booking_id")
      .unique()
      .references(() => bookings.id, { onDelete: "restrict" }),
    decidedBy: uuid("decided_by").references(() => users.id, { onDelete: "restrict" }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    rejectionReason: text("rejection_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("flexible_requests_status_idx").on(t.status, t.createdAt),
    index("flexible_requests_requested_by_idx").on(t.requestedBy),
    check("flexible_requests_status_known", sql`${t.status} in ('waiting', 'placed', 'rejected', 'withdrawn')`),
    check("flexible_requests_headcount_positive", sql`${t.headcount} > 0`),
    check("flexible_requests_durations", sql`${t.minMinutes} > 0 and ${t.minMinutes} <= ${t.maxMinutes}`),
    check("flexible_requests_minimum_fits", sql`${t.latestEnd} - ${t.earliestStart} >= ${t.minMinutes} * interval '1 minute'`),
    check("flexible_requests_priority_range", sql`${t.priority} between 1 and 9`),
    check(
      "flexible_requests_fixed_has_priority",
      sql`${t.priority} is not null or (${t.fixedVenueId} is null and ${t.fixedStart} is null and ${t.fixedMinutes} is null)`,
    ),
    check("flexible_requests_fixed_minutes_accepted", sql`${t.fixedMinutes} between ${t.minMinutes} and ${t.maxMinutes}`),
    check(
      "flexible_requests_fixed_start_accepted",
      sql`${t.fixedStart} >= ${t.earliestStart} and ${t.fixedStart} + coalesce(${t.fixedMinutes}, ${t.minMinutes}) * interval '1 minute' <= ${t.latestEnd}`,
    ),
    check("flexible_requests_placed_has_booking", sql`(${t.status} = 'placed') = (${t.bookingId} is not null)`),
    check("flexible_requests_not_decided_by_requester", sql`${t.decidedBy} <> ${t.requestedBy}`),
    check(
      "flexible_requests_rejection_recorded",
      sql`${t.status} <> 'rejected' or (${t.rejectionReason} is not null and ${t.decidedBy} is not null and ${t.decidedAt} is not null)`,
    ),
  ],
);

// The rooms and start times a club likes best. Rank 0 is the first choice.
export const flexibleChoices = pgTable(
  "flexible_choices",
  {
    requestId: uuid("request_id")
      .notNull()
      .references(() => flexibleRequests.id, { onDelete: "cascade" }),
    rank: integer().notNull(),
    venueId: uuid("venue_id")
      .notNull()
      .references(() => venues.id, { onDelete: "restrict" }),
    startsAt: timestamp("starts_at", { withTimezone: true }), // empty means any time
  },
  (t) => [primaryKey({ columns: [t.requestId, t.rank] })],
);

// Settings for the whole fest. The table always has exactly one row.
export const festSettings = pgTable(
  "fest_settings",
  {
    id: integer().primaryKey().default(1),
    // Rooms can only be booked between these two moments.
    bookingsOpenAt: timestamp("bookings_open_at", { withTimezone: true }).notNull(),
    bookingsCloseAt: timestamp("bookings_close_at", { withTimezone: true }).notNull(),
  },
  (t) => [
    check("fest_settings_one_row", sql`${t.id} = 1`),
    check("fest_settings_closes_after_opening", sql`${t.bookingsCloseAt} > ${t.bookingsOpenAt}`),
  ],
);

// Pretend money, in paise. The balance is what the lines in wallet_transactions add up to, kept
// here so that paying can check and lower it in one step.
export const wallets = pgTable(
  "wallets",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "restrict" }),
    balancePaise: integer("balance_paise").notNull().default(0),
  },
  (t) => [check("wallets_balance_not_negative", sql`${t.balancePaise} >= 0`)],
);

// The passbook: one line for every change of a balance. Lines are only ever added. A trigger in
// the migration refuses changing or deleting them.
export const walletTransactions = pgTable(
  "wallet_transactions",
  {
    id: uuid().primaryKey().defaultRandom(),
    // Counts up, so lines have a clear order even within the same moment.
    line: bigint({ mode: "number" }).generatedAlwaysAsIdentity().notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => wallets.userId, { onDelete: "restrict" }),
    kind: text({ enum: ["coupon", "payment", "refund"] }).notNull(),
    amountPaise: integer("amount_paise").notNull(), // negative when money leaves the wallet
    balanceAfterPaise: integer("balance_after_paise").notNull(),
    sellerId: uuid("seller_id").references(() => users.id, { onDelete: "restrict" }),
    note: text(), // what was bought
    // Sent by the page with each purchase, so repeating a request does not repeat the purchase.
    requestKey: uuid("request_key"),
    payCodeHash: text("pay_code_hash").unique(), // a code can pay only once, ever
    refundOf: uuid("refund_of")
      .unique() // a payment can be refunded only once
      .references((): AnyPgColumn => walletTransactions.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("wallet_transactions_request_unique").on(t.userId, t.requestKey),
    index("wallet_transactions_user_idx").on(t.userId, t.line),
    index("wallet_transactions_seller_idx").on(t.sellerId, t.line),
    check("wallet_transactions_balance_not_negative", sql`${t.balanceAfterPaise} >= 0`),
    check("wallet_transactions_not_to_self", sql`${t.sellerId} <> ${t.userId}`),
    // Each kind has exactly the details that belong to it.
    check(
      "wallet_transactions_kind_details",
      sql`case ${t.kind}
        when 'coupon' then ${t.amountPaise} > 0 and ${t.requestKey} is not null and ${t.sellerId} is null and ${t.payCodeHash} is null and ${t.refundOf} is null
        when 'payment' then ${t.amountPaise} < 0 and ${t.requestKey} is not null and ${t.sellerId} is not null and ${t.payCodeHash} is not null and ${t.refundOf} is null
        when 'refund' then ${t.amountPaise} > 0 and ${t.requestKey} is null and ${t.sellerId} is not null and ${t.payCodeHash} is null and ${t.refundOf} is not null
        else false end`,
    ),
  ],
);

// The code in the QR a person shows to pay. One per person: a new one replaces the old one, and
// paying removes it. Only its hash is kept, as with sessions.
export const payCodes = pgTable("pay_codes", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  codeHash: text("code_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});
