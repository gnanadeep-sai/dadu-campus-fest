ALTER TABLE "users" ADD COLUMN "updates_seen" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
-- What happened before this list existed counts as seen.
UPDATE "users" SET "updates_seen" = coalesce((SELECT max("id") FROM "activity"), 0);