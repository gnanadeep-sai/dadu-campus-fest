import type { ActivityChange } from "@fest/shared";
import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  bigint,
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const venues = pgTable(
  "venues",
  {
    id: uuid().primaryKey().defaultRandom(),
    name: text().notNull(),
    capacity: integer().notNull(),
    // Set instead of deleting the row, because past bookings still point to it. Its name is free again.
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("venues_name_lower_unique").on(sql`lower(${t.name})`).where(sql`${t.deletedAt} is null`),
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
    canRedeemCoupons: boolean("can_redeem_coupons").notNull().default(false),
    canApproveBookings: boolean("can_approve_bookings").notNull().default(false),
    canCheckInGuests: boolean("can_check_in_guests").notNull().default(false),
    canSeeGateHistory: boolean("can_see_gate_history").notNull().default(false),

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
    displayName: text("display_name"), // empty until they choose one, right after their first login

    // Empty means the page shows the first letter of the display name.
    pictureUrl: text("picture_url"),
    // For clubs: up to two numbers, shown on every event of theirs.
    phones: text().array().notNull().default(sql`'{}'`),
    // The newest line of the activity log they had seen in their updates, for the number on the bell.
    updatesSeen: bigint("updates_seen", { mode: "number" }).notNull().default(0),
    // Set when an admin removes someone. The row stays, because payments and passes point to it.
    // Empty again when they are added back.
    removedAt: timestamp("removed_at", { withTimezone: true }),

    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("users_email_lower_unique").on(sql`lower(${t.email})`),
    index("users_role_id_idx").on(t.roleId),
    check("users_two_phones", sql`cardinality(${t.phones}) <= 2`),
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

// Made first, by a club. Its room and time come later, from the booking that is approved for it, so
// they are never stored twice. Without one the event is shown as "to be announced".
export const events = pgTable(
  "events",
  {
    id: uuid().primaryKey().defaultRandom(),
    organiserId: uuid("organiser_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    name: text().notNull(),
    description: text(),
    visibility: text({ enum: ["public", "private"] }).notNull(), // private: only people the club adds
    pricePaise: integer("price_paise").notNull().default(0), // 0 is free
    peoplePerPass: integer("people_per_pass").notNull().default(1), // for passes given out from now on
    // These are only about people getting passes themselves. Passes already given out stay.
    passLimit: integer("pass_limit"), // empty means no limit
    passesPerPerson: integer("passes_per_person"), // empty means no limit
    passesOpen: boolean("passes_open").notNull().default(true),
    extraPhones: text("extra_phones").array().notNull().default(sql`'{}'`), // besides those of the club
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("events_organiser_idx").on(t.organiserId),
    unique("events_id_organiser_unique").on(t.id, t.organiserId), // lets a booking point to both
    check("events_visibility_known", sql`${t.visibility} in ('public', 'private')`),
    check("events_price_not_negative", sql`${t.pricePaise} >= 0`),
    check("events_people_per_pass", sql`${t.peoplePerPass} between 1 and 6`),
    check("events_pass_limit_positive", sql`${t.passLimit} > 0`),
    check("events_passes_per_person_positive", sql`${t.passesPerPerson} > 0`),
    check("events_private_is_free", sql`${t.visibility} = 'public' or ${t.pricePaise} = 0`),
  ],
);

// People who may scan passes at one event, besides the club itself.
export const eventHelpers = pgTable(
  "event_helpers",
  {
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.eventId, t.userId] }), index("event_helpers_user_idx").on(t.userId)],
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

    eventId: uuid("event_id"), // empty only for a blocked room
    purpose: text().notNull(), // the name of the event, or the reason of a block
    headcount: integer().notNull(),
    requirements: text(), // projector, extra chairs, ... Empty if nothing special
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),

    status: text({ enum: ["pending", "approved", "rejected", "cancelled", "blocked"] }).notNull().default("pending"),
    decidedBy: uuid("decided_by").references(() => users.id, { onDelete: "restrict" }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    rejectionReason: text("rejection_reason"),
    approvalNote: text("approval_note"), // for the club, if whoever approved it wrote one
    cancellationReason: text("cancellation_reason"), // only when someone other than the club cancelled it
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
    index("bookings_event_idx").on(t.eventId),
    // Both columns together, so a room can only be asked for by the club whose event it is.
    foreignKey({ name: "bookings_event_of_requester_fk", columns: [t.eventId, t.requestedBy], foreignColumns: [events.id, events.organiserId] }).onDelete("restrict"),
    // One room per event, even when two requests arrive at the same moment.
    uniqueIndex("bookings_one_per_event").on(t.eventId).where(sql`${t.status} in ('pending', 'approved')`),
    check("bookings_has_event_unless_blocked", sql`(${t.status} = 'blocked') = (${t.eventId} is null)`),
    check("bookings_status_known", sql`${t.status} in ('pending', 'approved', 'rejected', 'cancelled', 'blocked')`),
    check("bookings_ends_after_start", sql`${t.endsAt} > ${t.startsAt}`),
    check("bookings_headcount_positive", sql`${t.headcount} > 0`),
    check("bookings_not_decided_by_requester", sql`${t.decidedBy} <> ${t.requestedBy}`),
    check(
      "bookings_decision_recorded",
      sql`${t.status} not in ('approved', 'rejected') or (${t.decidedBy} is not null and ${t.decidedAt} is not null)`,
    ),
    check("bookings_cancellation_reason_only_if_cancelled", sql`${t.cancellationReason} is null or ${t.status} = 'cancelled'`),
    check("bookings_approval_note_only_if_approved", sql`${t.approvalNote} is null or ${t.status} in ('approved', 'cancelled')`),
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
    eventId: uuid("event_id").notNull(),
    purpose: text().notNull(), // the name of the event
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
    index("flexible_requests_event_idx").on(t.eventId),
    foreignKey({ name: "flexible_requests_event_of_requester_fk", columns: [t.eventId, t.requestedBy], foreignColumns: [events.id, events.organiserId] }).onDelete("restrict"),
    uniqueIndex("flexible_requests_one_per_event").on(t.eventId).where(sql`${t.status} = 'waiting'`),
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
    // true: clubs say what they can accept, and rooms are allotted together.
    // false: clubs ask for one exact room and time.
    flexibleBookings: boolean("flexible_bookings").notNull().default(true),
    acceptingRequests: boolean("accepting_requests").notNull().default(true), // an admin can stop new ones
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
    eventId: uuid("event_id").references(() => events.id, { onDelete: "restrict" }), // when an event pass was bought or refunded
    refundOf: uuid("refund_of")
      .unique() // a payment can be refunded only once
      .references((): AnyPgColumn => walletTransactions.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("wallet_transactions_request_unique").on(t.userId, t.requestKey),
    index("wallet_transactions_user_idx").on(t.userId, t.line),
    index("wallet_transactions_seller_idx").on(t.sellerId, t.line),
    index("wallet_transactions_event_idx").on(t.eventId),
    check("wallet_transactions_balance_not_negative", sql`${t.balanceAfterPaise} >= 0`),
    check("wallet_transactions_not_to_self", sql`${t.sellerId} <> ${t.userId}`),
    // Each kind has exactly the details that belong to it.
    check(
      "wallet_transactions_kind_details",
      sql`case ${t.kind}
        when 'coupon' then ${t.amountPaise} > 0 and ${t.requestKey} is not null and ${t.sellerId} is null and ${t.eventId} is null and ${t.refundOf} is null
        when 'payment' then ${t.amountPaise} < 0 and ${t.requestKey} is not null and ${t.sellerId} is not null and ${t.refundOf} is null
        when 'refund' then ${t.amountPaise} > 0 and ${t.requestKey} is null and ${t.sellerId} is not null and ${t.refundOf} is not null
        else false end`,
    ),
  ],
);

// What a stall wrote about a payment, only for itself. Not in the passbook, where nothing can change.
export const saleNotes = pgTable(
  "sale_notes",
  {
    paymentId: uuid("payment_id")
      .primaryKey()
      .references(() => walletTransactions.id, { onDelete: "restrict" }),
    note: text().notNull(),
  },
  (t) => [check("sale_notes_not_empty", sql`length(trim(${t.note})) > 0`)],
);

// The permanent code on a stall's counter, as a QR and as 4 digits. Made the first time someone who
// may take payments opens the Sales page. It is no secret, so it is stored as it is.
export const stalls = pgTable(
  "stalls",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    code: text().notNull().unique(),
    open: boolean().notNull().default(true), // its owner can stop payments for a while
  },
  (t) => [check("stalls_code_format", sql`${t.code} ~ '^[1-9][0-9]{3}$'`)],
);

// People from outside whom a club wants at its event. An admin decides, and approved ones get a QR
// for the main gate. They need no account.
export const guests = pgTable(
  "guests",
  {
    id: uuid().primaryKey().defaultRandom(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "restrict" }),
    name: text().notNull(),
    reason: text().notNull(), // why they are coming
    workLink: text("work_link"),
    requirements: text(),
    email: text().notNull(),
    askedAt: timestamp("asked_at", { withTimezone: true }).notNull(), // starts again when the club changes the request

    status: text({ enum: ["waiting", "approved", "rejected", "revoked"] }).notNull().default("waiting"),
    decidedBy: uuid("decided_by").references(() => users.id, { onDelete: "restrict" }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    rejectionReason: text("rejection_reason"),

    // What the QR holds, made when an admin approves. Stored as it is, so that it can be sent again.
    code: text().unique(),
    emailedAt: timestamp("emailed_at", { withTimezone: true }),
    arrivedAt: timestamp("arrived_at", { withTimezone: true }),
    letInBy: uuid("let_in_by").references(() => users.id, { onDelete: "restrict" }),
  },
  (t) => [
    uniqueIndex("guests_event_email_unique").on(t.eventId, sql`lower(${t.email})`),
    index("guests_status_idx").on(t.status, t.askedAt),
    check("guests_status_known", sql`${t.status} in ('waiting', 'approved', 'rejected', 'revoked')`),
    check("guests_decision_recorded", sql`(${t.status} = 'waiting') = (${t.decidedAt} is null)`),
    check("guests_rejection_has_reason", sql`(${t.status} in ('rejected', 'revoked')) = (${t.rejectionReason} is not null)`),
    // A revoked guest keeps the code, so that the main gate can say why it does not work.
    check("guests_code_only_if_approved", sql`(${t.status} in ('approved', 'revoked')) = (${t.code} is not null)`),
    check("guests_arrival_recorded", sql`(${t.arrivedAt} is null) = (${t.letInBy} is null) and (${t.arrivedAt} is null or ${t.status} = 'approved')`),
  ],
);

// The QR of an attendee for the main gate, with the times between which they may enter. Empty times
// mean no limit.
export const attendeePasses = pgTable(
  "attendee_passes",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    code: text().notNull().unique(),
    earliestEntry: timestamp("earliest_entry", { withTimezone: true }),
    latestEntry: timestamp("latest_entry", { withTimezone: true }),
    isInside: boolean("is_inside").notNull().default(false),
  },
  (t) => [check("attendee_passes_times_in_order", sql`${t.earliestEntry} < ${t.latestEntry}`)],
);

// Every time an attendee went in or out. Lines are only ever added.
export const gateScans = pgTable(
  "gate_scans",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    direction: text({ enum: ["in", "out"] }).notNull(),
    scannedAt: timestamp("scanned_at", { withTimezone: true }).notNull().defaultNow(),
    scannedBy: uuid("scanned_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
  },
  (t) => [
    index("gate_scans_user_idx").on(t.userId, t.scannedAt),
    index("gate_scans_time_idx").on(t.scannedAt),
    check("gate_scans_direction_known", sql`${t.direction} in ('in', 'out')`),
  ],
);

// Lets one person or a small group into one event, once.
export const passes = pgTable(
  "passes",
  {
    id: uuid().primaryKey().defaultRandom(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "restrict" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    // At most how many come in together with one scan. Kept here, so a pass stays what it was when it was
    // given out, even if the club changes the event.
    people: integer().notNull().default(1),
    // The wallet line that paid for it. Empty for a free pass.
    paymentId: uuid("payment_id")
      .unique()
      .references(() => walletTransactions.id, { onDelete: "restrict" }),
    // Passes bought together share a key and are numbered. A repeated request has the same key, so
    // the unique rule below never lets it add more.
    requestKey: uuid("request_key").notNull().defaultRandom(),
    requestPlace: integer("request_place").notNull().default(1),
    // What the QR holds. Not a hash: the holder must be able to see it again.
    code: text().notNull().unique(),
    checkedInAt: timestamp("checked_in_at", { withTimezone: true }),
    checkedInBy: uuid("checked_in_by").references(() => users.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("passes_request_unique").on(t.eventId, t.userId, t.requestKey, t.requestPlace),
    index("passes_user_idx").on(t.userId),
    index("passes_checked_in_idx").on(t.eventId, t.checkedInAt),
    check("passes_people", sql`${t.people} between 1 and 6`),
    check("passes_check_in_recorded", sql`(${t.checkedInAt} is null) = (${t.checkedInBy} is null)`),
  ],
);

// Who did what, and when. Lines are only ever added: a trigger in the migration refuses changing or
// deleting them. There are no foreign keys on purpose. The names are copies from that moment, so a
// line stays the same when the person, event or venue is renamed or removed.
export const activity = pgTable(
  "activity",
  {
    id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    at: timestamp({ withTimezone: true }).notNull().defaultNow(),
    action: text().notNull(), // one of activityGroups in shared/src/activity.ts
    refused: boolean().notNull().default(false),
    actorId: uuid("actor_id"), // empty when nobody was signed in
    actorName: text("actor_name"),
    actorRole: text("actor_role"),
    personId: uuid("person_id"), // whom it happened to, when that is someone else
    personName: text("person_name"),
    eventId: uuid("event_id"),
    eventName: text("event_name"),
    venueId: uuid("venue_id"),
    venueName: text("venue_name"),
    amountPaise: integer("amount_paise"),
    details: text(),
    changes: jsonb().$type<ActivityChange[]>().notNull().default([]),
    // Only made-up people are in it, so the demo admin may see it.
    madeUp: boolean("made_up").notNull(),
  },
  (t) => [
    index("activity_at_idx").on(t.at, t.id),
    index("activity_actor_idx").on(t.actorId, t.at),
    index("activity_person_idx").on(t.personId, t.at),
    index("activity_event_idx").on(t.eventId, t.at),
    index("activity_venue_idx").on(t.venueId, t.at),
    index("activity_action_idx").on(t.action, t.at),
  ],
);

// Messages to the whole fest, to some roles, or to the people of one event.
export const announcements = pgTable(
  "announcements",
  {
    id: uuid().primaryKey().defaultRandom(),
    eventId: uuid("event_id").references(() => events.id, { onDelete: "restrict" }), // empty: from the fest team
    roleIds: uuid("role_ids").array().notNull().default(sql`'{}'`), // empty: everyone
    title: text().notNull(),
    text: text(),
    // The line in the activity log. The bell finds the announcement through it.
    ringsAs: bigint("rings_as", { mode: "number" }).notNull(),
    madeUpOnly: boolean("made_up_only").notNull(), // from a demo account, so real people never get it
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    removedAt: timestamp("removed_at", { withTimezone: true }),
  },
  (t) => [
    index("announcements_created_idx").on(t.createdAt),
    index("announcements_event_idx").on(t.eventId),
    uniqueIndex("announcements_rings_as_unique").on(t.ringsAs),
    check("announcements_one_audience", sql`${t.eventId} is null or cardinality(${t.roleIds}) = 0`),
  ],
);
