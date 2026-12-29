ALTER TABLE "guests" DROP CONSTRAINT "guests_status_known";--> statement-breakpoint
ALTER TABLE "guests" DROP CONSTRAINT "guests_rejection_has_reason";--> statement-breakpoint
ALTER TABLE "guests" DROP CONSTRAINT "guests_code_only_if_approved";--> statement-breakpoint
ALTER TABLE "guests" ADD CONSTRAINT "guests_status_known" CHECK ("guests"."status" in ('waiting', 'approved', 'rejected', 'revoked'));--> statement-breakpoint
ALTER TABLE "guests" ADD CONSTRAINT "guests_rejection_has_reason" CHECK (("guests"."status" in ('rejected', 'revoked')) = ("guests"."rejection_reason" is not null));--> statement-breakpoint
ALTER TABLE "guests" ADD CONSTRAINT "guests_code_only_if_approved" CHECK (("guests"."status" in ('approved', 'revoked')) = ("guests"."code" is not null));