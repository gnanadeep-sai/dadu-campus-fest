CREATE TABLE "fest_settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"bookings_open_at" timestamp with time zone NOT NULL,
	"bookings_close_at" timestamp with time zone NOT NULL,
	CONSTRAINT "fest_settings_one_row" CHECK ("fest_settings"."id" = 1),
	CONSTRAINT "fest_settings_closes_after_opening" CHECK ("fest_settings"."bookings_close_at" > "fest_settings"."bookings_open_at")
);
--> statement-breakpoint
-- The one row. An admin can change these times on the Venues page.
INSERT INTO "fest_settings" ("bookings_open_at", "bookings_close_at") VALUES ('2026-12-31 18:00+05:30', '2027-01-04 06:00+05:30');
