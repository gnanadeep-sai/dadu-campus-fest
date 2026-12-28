CREATE TABLE "guests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"name" text NOT NULL,
	"reason" text NOT NULL,
	"work_link" text,
	"requirements" text,
	"email" text NOT NULL,
	"asked_at" timestamp with time zone NOT NULL,
	"status" text DEFAULT 'waiting' NOT NULL,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"rejection_reason" text,
	"code" text,
	"emailed_at" timestamp with time zone,
	"arrived_at" timestamp with time zone,
	"let_in_by" uuid,
	CONSTRAINT "guests_code_unique" UNIQUE("code"),
	CONSTRAINT "guests_status_known" CHECK ("guests"."status" in ('waiting', 'approved', 'rejected')),
	CONSTRAINT "guests_decision_recorded" CHECK (("guests"."status" = 'waiting') = ("guests"."decided_at" is null)),
	CONSTRAINT "guests_rejection_has_reason" CHECK (("guests"."status" = 'rejected') = ("guests"."rejection_reason" is not null)),
	CONSTRAINT "guests_code_only_if_approved" CHECK (("guests"."status" = 'approved') = ("guests"."code" is not null)),
	CONSTRAINT "guests_arrival_recorded" CHECK (("guests"."arrived_at" is null) = ("guests"."let_in_by" is null) and ("guests"."arrived_at" is null or "guests"."status" = 'approved'))
);
--> statement-breakpoint
ALTER TABLE "roles" ADD COLUMN "can_check_in_guests" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "guests" ADD CONSTRAINT "guests_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guests" ADD CONSTRAINT "guests_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guests" ADD CONSTRAINT "guests_let_in_by_users_id_fk" FOREIGN KEY ("let_in_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "guests_event_email_unique" ON "guests" USING btree ("event_id",lower("email"));--> statement-breakpoint
CREATE INDEX "guests_status_idx" ON "guests" USING btree ("status","asked_at");--> statement-breakpoint
UPDATE "roles" SET "can_check_in_guests" = true WHERE "name" = 'admin';
