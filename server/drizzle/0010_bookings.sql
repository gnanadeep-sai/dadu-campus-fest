-- Lets the no-overlap rule below compare venue ids with = and times with "overlaps" together.
CREATE EXTENSION IF NOT EXISTS btree_gist;--> statement-breakpoint
CREATE TABLE "bookings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"venue_id" uuid NOT NULL,
	"requested_by" uuid NOT NULL,
	"purpose" text NOT NULL,
	"headcount" integer NOT NULL,
	"requirements" text,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"rejection_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bookings_status_known" CHECK ("bookings"."status" in ('pending', 'approved', 'rejected', 'cancelled')),
	CONSTRAINT "bookings_ends_after_start" CHECK ("bookings"."ends_at" > "bookings"."starts_at"),
	CONSTRAINT "bookings_headcount_positive" CHECK ("bookings"."headcount" > 0),
	CONSTRAINT "bookings_not_decided_by_requester" CHECK ("bookings"."decided_by" <> "bookings"."requested_by"),
	CONSTRAINT "bookings_decision_recorded" CHECK ("bookings"."status" not in ('approved', 'rejected') or ("bookings"."decided_by" is not null and "bookings"."decided_at" is not null)),
	CONSTRAINT "bookings_rejection_has_reason" CHECK ("bookings"."status" <> 'rejected' or "bookings"."rejection_reason" is not null)
);
--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_venue_id_venues_id_fk" FOREIGN KEY ("venue_id") REFERENCES "public"."venues"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_requested_by_users_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bookings_venue_starts_idx" ON "bookings" USING btree ("venue_id","starts_at");--> statement-breakpoint
CREATE INDEX "bookings_status_starts_idx" ON "bookings" USING btree ("status","starts_at");--> statement-breakpoint
CREATE INDEX "bookings_requested_by_idx" ON "bookings" USING btree ("requested_by");--> statement-breakpoint
CREATE INDEX "bookings_decided_by_idx" ON "bookings" USING btree ("decided_by");--> statement-breakpoint
-- No two approved bookings may have the same venue and overlapping times.
-- [) means the start is included and the end is not, so 10-12 and 12-2 can follow each other.
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_no_overlap" EXCLUDE USING gist (
	"venue_id" WITH =,
	tstzrange("starts_at", "ends_at", '[)') WITH &&
) WHERE ("status" = 'approved');
