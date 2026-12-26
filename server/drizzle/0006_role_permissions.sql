ALTER TABLE "roles" ADD COLUMN "can_get_passes" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "roles" ADD COLUMN "can_use_wallet" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "roles" ADD COLUMN "can_request_rooms" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "roles" ADD COLUMN "can_manage_events" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "roles" ADD COLUMN "can_scan_passes" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "roles" ADD COLUMN "can_redeem_coupons" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "roles" ADD COLUMN "can_approve_bookings" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "roles" ADD COLUMN "can_view_dashboard" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "roles" ADD COLUMN "can_manage_users" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "roles" ADD CONSTRAINT "roles_admin_only_permissions" CHECK ("roles"."name" = 'admin' or not ("roles"."can_approve_bookings" or "roles"."can_view_dashboard" or "roles"."can_manage_users"));--> statement-breakpoint
UPDATE "roles" SET "can_get_passes" = true, "can_use_wallet" = true WHERE "name" IN ('student', 'attendee', 'club', 'admin');--> statement-breakpoint
UPDATE "roles" SET "can_request_rooms" = true, "can_manage_events" = true, "can_scan_passes" = true WHERE "name" IN ('club', 'admin');--> statement-breakpoint
UPDATE "roles" SET "can_redeem_coupons" = true WHERE "name" IN ('club', 'vendor', 'admin');--> statement-breakpoint
UPDATE "roles" SET "can_approve_bookings" = true, "can_view_dashboard" = true, "can_manage_users" = true WHERE "name" = 'admin';
