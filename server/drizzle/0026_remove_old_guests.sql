-- Guests are asked for and approved in a new way (0027), so the old ones and their passes go.
DELETE FROM "passes" WHERE "guest_id" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "guests" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "guests" CASCADE;--> statement-breakpoint
ALTER TABLE "passes" DROP CONSTRAINT "passes_guest_id_unique";--> statement-breakpoint
ALTER TABLE "passes" DROP CONSTRAINT "passes_guests_do_not_pay";--> statement-breakpoint
ALTER TABLE "passes" DROP CONSTRAINT "passes_one_holder";--> statement-breakpoint
ALTER TABLE "passes" DROP CONSTRAINT "passes_people";--> statement-breakpoint
ALTER TABLE "passes" DROP CONSTRAINT IF EXISTS "passes_guest_of_event_fk";
--> statement-breakpoint
ALTER TABLE "passes" ALTER COLUMN "user_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "passes" DROP COLUMN "guest_id";--> statement-breakpoint
ALTER TABLE "passes" ADD CONSTRAINT "passes_people" CHECK ("passes"."people" between 1 and 6);