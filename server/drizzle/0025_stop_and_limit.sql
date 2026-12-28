ALTER TABLE "events" ADD COLUMN "pass_limit" integer;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "passes_open" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "stalls" ADD COLUMN "open" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_pass_limit_positive" CHECK ("events"."pass_limit" > 0);