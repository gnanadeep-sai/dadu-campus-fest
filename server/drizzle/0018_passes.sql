-- Moved up by hand: passes_guest_of_event_fk below needs it.
ALTER TABLE "guests" ADD CONSTRAINT "guests_id_event_unique" UNIQUE("id","event_id");
--> statement-breakpoint
CREATE TABLE "passes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"user_id" uuid,
	"guest_id" uuid,
	"code" text NOT NULL,
	"checked_in_at" timestamp with time zone,
	"checked_in_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "passes_guest_id_unique" UNIQUE("guest_id"),
	CONSTRAINT "passes_code_unique" UNIQUE("code"),
	CONSTRAINT "passes_one_holder" CHECK (num_nonnulls("passes"."user_id", "passes"."guest_id") = 1),
	CONSTRAINT "passes_check_in_recorded" CHECK (("passes"."checked_in_at" is null) = ("passes"."checked_in_by" is null))
);
--> statement-breakpoint
ALTER TABLE "passes" ADD CONSTRAINT "passes_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "passes" ADD CONSTRAINT "passes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "passes" ADD CONSTRAINT "passes_checked_in_by_users_id_fk" FOREIGN KEY ("checked_in_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "passes" ADD CONSTRAINT "passes_guest_of_event_fk" FOREIGN KEY ("guest_id","event_id") REFERENCES "public"."guests"("id","event_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "passes_event_user_unique" ON "passes" USING btree ("event_id","user_id");--> statement-breakpoint
CREATE INDEX "passes_user_idx" ON "passes" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "passes_checked_in_idx" ON "passes" USING btree ("event_id","checked_in_at");
