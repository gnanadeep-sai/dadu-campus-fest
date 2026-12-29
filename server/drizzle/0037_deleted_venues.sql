DROP INDEX "venues_name_lower_unique";--> statement-breakpoint
ALTER TABLE "venues" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "venues_name_lower_unique" ON "venues" USING btree (lower("name")) WHERE "venues"."deleted_at" is null;