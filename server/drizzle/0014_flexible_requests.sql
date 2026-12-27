CREATE TABLE "flexible_choices" (
	"request_id" uuid NOT NULL,
	"rank" integer NOT NULL,
	"venue_id" uuid NOT NULL,
	"starts_at" timestamp with time zone,
	CONSTRAINT "flexible_choices_request_id_rank_pk" PRIMARY KEY("request_id","rank")
);
--> statement-breakpoint
CREATE TABLE "flexible_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"requested_by" uuid NOT NULL,
	"purpose" text NOT NULL,
	"headcount" integer NOT NULL,
	"requirements" text,
	"min_minutes" integer NOT NULL,
	"max_minutes" integer NOT NULL,
	"earliest_start" timestamp with time zone NOT NULL,
	"latest_end" timestamp with time zone NOT NULL,
	"any_room" boolean NOT NULL,
	"status" text DEFAULT 'waiting' NOT NULL,
	"booking_id" uuid,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"rejection_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "flexible_requests_booking_id_unique" UNIQUE("booking_id"),
	CONSTRAINT "flexible_requests_status_known" CHECK ("flexible_requests"."status" in ('waiting', 'placed', 'rejected', 'withdrawn')),
	CONSTRAINT "flexible_requests_headcount_positive" CHECK ("flexible_requests"."headcount" > 0),
	CONSTRAINT "flexible_requests_durations" CHECK ("flexible_requests"."min_minutes" > 0 and "flexible_requests"."min_minutes" <= "flexible_requests"."max_minutes"),
	CONSTRAINT "flexible_requests_minimum_fits" CHECK ("flexible_requests"."latest_end" - "flexible_requests"."earliest_start" >= "flexible_requests"."min_minutes" * interval '1 minute'),
	CONSTRAINT "flexible_requests_placed_has_booking" CHECK (("flexible_requests"."status" = 'placed') = ("flexible_requests"."booking_id" is not null)),
	CONSTRAINT "flexible_requests_not_decided_by_requester" CHECK ("flexible_requests"."decided_by" <> "flexible_requests"."requested_by"),
	CONSTRAINT "flexible_requests_rejection_recorded" CHECK ("flexible_requests"."status" <> 'rejected' or ("flexible_requests"."rejection_reason" is not null and "flexible_requests"."decided_by" is not null and "flexible_requests"."decided_at" is not null))
);
--> statement-breakpoint
ALTER TABLE "flexible_choices" ADD CONSTRAINT "flexible_choices_request_id_flexible_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."flexible_requests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flexible_choices" ADD CONSTRAINT "flexible_choices_venue_id_venues_id_fk" FOREIGN KEY ("venue_id") REFERENCES "public"."venues"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flexible_requests" ADD CONSTRAINT "flexible_requests_requested_by_users_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flexible_requests" ADD CONSTRAINT "flexible_requests_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flexible_requests" ADD CONSTRAINT "flexible_requests_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "flexible_requests_status_idx" ON "flexible_requests" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "flexible_requests_requested_by_idx" ON "flexible_requests" USING btree ("requested_by");