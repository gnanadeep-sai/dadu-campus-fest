DROP INDEX "passes_event_user_unique";--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "passes_per_person" integer;--> statement-breakpoint
ALTER TABLE "passes" ADD COLUMN "request_key" uuid DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "passes" ADD COLUMN "request_place" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "passes_request_unique" ON "passes" USING btree ("event_id","user_id","request_key","request_place");--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_passes_per_person_positive" CHECK ("events"."passes_per_person" > 0);