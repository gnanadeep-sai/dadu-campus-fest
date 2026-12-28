CREATE TABLE "attendee_passes" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"earliest_entry" timestamp with time zone,
	"latest_entry" timestamp with time zone,
	"is_inside" boolean DEFAULT false NOT NULL,
	CONSTRAINT "attendee_passes_code_unique" UNIQUE("code"),
	CONSTRAINT "attendee_passes_times_in_order" CHECK ("attendee_passes"."earliest_entry" < "attendee_passes"."latest_entry")
);
--> statement-breakpoint
CREATE TABLE "gate_scans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"direction" text NOT NULL,
	"scanned_at" timestamp with time zone DEFAULT now() NOT NULL,
	"scanned_by" uuid NOT NULL,
	CONSTRAINT "gate_scans_direction_known" CHECK ("gate_scans"."direction" in ('in', 'out'))
);
--> statement-breakpoint
ALTER TABLE "attendee_passes" ADD CONSTRAINT "attendee_passes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gate_scans" ADD CONSTRAINT "gate_scans_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gate_scans" ADD CONSTRAINT "gate_scans_scanned_by_users_id_fk" FOREIGN KEY ("scanned_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "gate_scans_user_idx" ON "gate_scans" USING btree ("user_id","scanned_at");--> statement-breakpoint
CREATE INDEX "gate_scans_time_idx" ON "gate_scans" USING btree ("scanned_at");