ALTER TABLE "events" ADD COLUMN "people_per_pass" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "passes" ADD COLUMN "people" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_people_per_pass" CHECK ("events"."people_per_pass" between 1 and 6);--> statement-breakpoint
ALTER TABLE "passes" ADD CONSTRAINT "passes_people" CHECK ("passes"."people" between 1 and 6 and ("passes"."guest_id" is null or "passes"."people" = 1));