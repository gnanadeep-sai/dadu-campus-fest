ALTER TABLE "venues" DROP CONSTRAINT "venues_name_unique";--> statement-breakpoint
CREATE UNIQUE INDEX "venues_name_lower_unique" ON "venues" USING btree (lower("name"));