-- The booking points to its event now. Who may scan is decided per event, not by a role.
ALTER TABLE "events" DROP CONSTRAINT "events_booking_id_unique";--> statement-breakpoint
ALTER TABLE "events" DROP CONSTRAINT "events_booking_id_bookings_id_fk";
--> statement-breakpoint
ALTER TABLE "events" DROP COLUMN "booking_id";--> statement-breakpoint
ALTER TABLE "roles" DROP COLUMN "can_scan_passes";