ALTER TABLE "roles" ADD COLUMN "can_see_gate_history" boolean DEFAULT false NOT NULL;--> statement-breakpoint
UPDATE "roles" SET "can_see_gate_history" = true WHERE "name" = 'admin';
