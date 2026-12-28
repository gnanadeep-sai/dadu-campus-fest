CREATE TABLE "events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"booking_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "events_booking_id_unique" UNIQUE("booking_id")
);
--> statement-breakpoint
CREATE TABLE "guests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"arrives_at" timestamp with time zone,
	"logistics" text,
	"link_hash" text NOT NULL,
	"status" text DEFAULT 'invited' NOT NULL,
	"message" text,
	"answered_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "guests_link_hash_unique" UNIQUE("link_hash"),
	CONSTRAINT "guests_kind_known" CHECK ("guests"."kind" in ('guest', 'performer')),
	CONSTRAINT "guests_status_known" CHECK ("guests"."status" in ('invited', 'accepted', 'declined')),
	CONSTRAINT "guests_answer_recorded" CHECK (("guests"."status" = 'invited') = ("guests"."answered_at" is null))
);
--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guests" ADD CONSTRAINT "guests_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "guests_event_email_unique" ON "guests" USING btree ("event_id",lower("email"));