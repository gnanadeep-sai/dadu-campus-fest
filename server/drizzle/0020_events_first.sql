-- Events used to be made from an approved booking. Now the event comes first and asks for a room.
CREATE TABLE "event_helpers" (
	"event_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	CONSTRAINT "event_helpers_event_id_user_id_pk" PRIMARY KEY("event_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "wallet_transactions" DROP CONSTRAINT "wallet_transactions_kind_details";--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "event_id" uuid;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "organiser_id" uuid;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "visibility" text;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "price_paise" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "extra_phones" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "cancelled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "flexible_requests" ADD COLUMN "event_id" uuid;--> statement-breakpoint
ALTER TABLE "passes" ADD COLUMN "payment_id" uuid;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "phones" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "wallet_transactions" ADD COLUMN "event_id" uuid;--> statement-breakpoint
-- From here to "Data moved", written by hand.
ALTER TABLE "events" ALTER COLUMN "booking_id" DROP NOT NULL;--> statement-breakpoint
-- Events that exist stay as they are: seen by everyone, and free. Those of a cancelled booking were cancelled with it.
UPDATE "events" SET "organiser_id" = b."requested_by", "visibility" = 'public',
	"cancelled_at" = CASE WHEN b."status" = 'approved' THEN NULL ELSE now() END
FROM "bookings" b WHERE b."id" = "events"."booking_id";--> statement-breakpoint
UPDATE "bookings" SET "event_id" = e."id" FROM "events" e WHERE e."booking_id" = "bookings"."id";--> statement-breakpoint
-- Every other booking gets an event of its own. Private, so nothing appears in the schedule by surprise.
-- One that the club itself cancelled is over; one that an admin cancelled can ask for another room.
UPDATE "bookings" SET "event_id" = gen_random_uuid() WHERE "event_id" IS NULL AND "status" <> 'blocked';--> statement-breakpoint
INSERT INTO "events" ("id", "organiser_id", "name", "visibility", "cancelled_at", "created_at")
SELECT b."event_id", b."requested_by", b."purpose", 'private',
	CASE WHEN b."status" = 'cancelled' AND b."cancellation_reason" IS NULL THEN now() END, b."created_at"
FROM "bookings" b WHERE b."event_id" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "events" e WHERE e."id" = b."event_id");--> statement-breakpoint
-- A flexible request that got a room belongs to the event of that booking. The others get their own.
UPDATE "flexible_requests" SET "event_id" = b."event_id" FROM "bookings" b WHERE b."id" = "flexible_requests"."booking_id";--> statement-breakpoint
UPDATE "flexible_requests" SET "event_id" = gen_random_uuid() WHERE "event_id" IS NULL;--> statement-breakpoint
INSERT INTO "events" ("id", "organiser_id", "name", "visibility", "cancelled_at", "created_at")
SELECT f."event_id", f."requested_by", f."purpose", 'private', CASE WHEN f."status" = 'withdrawn' THEN now() END, f."created_at"
FROM "flexible_requests" f WHERE NOT EXISTS (SELECT 1 FROM "events" e WHERE e."id" = f."event_id");--> statement-breakpoint
ALTER TABLE "events" ALTER COLUMN "organiser_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ALTER COLUMN "visibility" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "flexible_requests" ALTER COLUMN "event_id" SET NOT NULL;--> statement-breakpoint
-- Data moved. The unique rule was moved up by hand: the foreign keys below need it.
ALTER TABLE "events" ADD CONSTRAINT "events_id_organiser_unique" UNIQUE("id","organiser_id");--> statement-breakpoint
ALTER TABLE "event_helpers" ADD CONSTRAINT "event_helpers_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_helpers" ADD CONSTRAINT "event_helpers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "event_helpers_user_idx" ON "event_helpers" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_event_of_requester_fk" FOREIGN KEY ("event_id","requested_by") REFERENCES "public"."events"("id","organiser_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_organiser_id_users_id_fk" FOREIGN KEY ("organiser_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flexible_requests" ADD CONSTRAINT "flexible_requests_event_of_requester_fk" FOREIGN KEY ("event_id","requested_by") REFERENCES "public"."events"("id","organiser_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "passes" ADD CONSTRAINT "passes_payment_id_wallet_transactions_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."wallet_transactions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wallet_transactions" ADD CONSTRAINT "wallet_transactions_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bookings_event_idx" ON "bookings" USING btree ("event_id");--> statement-breakpoint
CREATE UNIQUE INDEX "bookings_one_per_event" ON "bookings" USING btree ("event_id") WHERE "bookings"."status" in ('pending', 'approved');--> statement-breakpoint
CREATE INDEX "events_organiser_idx" ON "events" USING btree ("organiser_id");--> statement-breakpoint
CREATE INDEX "flexible_requests_event_idx" ON "flexible_requests" USING btree ("event_id");--> statement-breakpoint
CREATE UNIQUE INDEX "flexible_requests_one_per_event" ON "flexible_requests" USING btree ("event_id") WHERE "flexible_requests"."status" = 'waiting';--> statement-breakpoint
CREATE INDEX "wallet_transactions_event_idx" ON "wallet_transactions" USING btree ("event_id");--> statement-breakpoint
ALTER TABLE "passes" ADD CONSTRAINT "passes_payment_id_unique" UNIQUE("payment_id");--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_has_event_unless_blocked" CHECK (("bookings"."status" = 'blocked') = ("bookings"."event_id" is null));--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_visibility_known" CHECK ("events"."visibility" in ('public', 'private'));--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_price_not_negative" CHECK ("events"."price_paise" >= 0);--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_private_is_free" CHECK ("events"."visibility" = 'public' or "events"."price_paise" = 0);--> statement-breakpoint
ALTER TABLE "passes" ADD CONSTRAINT "passes_guests_do_not_pay" CHECK ("passes"."guest_id" is null or "passes"."payment_id" is null);--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_two_phones" CHECK (cardinality("users"."phones") <= 2);--> statement-breakpoint
ALTER TABLE "wallet_transactions" ADD CONSTRAINT "wallet_transactions_kind_details" CHECK (case "wallet_transactions"."kind"
        when 'coupon' then "wallet_transactions"."amount_paise" > 0 and "wallet_transactions"."request_key" is not null and "wallet_transactions"."seller_id" is null and "wallet_transactions"."pay_code_hash" is null and "wallet_transactions"."event_id" is null and "wallet_transactions"."refund_of" is null
        when 'payment' then "wallet_transactions"."amount_paise" < 0 and "wallet_transactions"."request_key" is not null and "wallet_transactions"."seller_id" is not null and num_nonnulls("wallet_transactions"."pay_code_hash", "wallet_transactions"."event_id") = 1 and "wallet_transactions"."refund_of" is null
        when 'refund' then "wallet_transactions"."amount_paise" > 0 and "wallet_transactions"."request_key" is null and "wallet_transactions"."seller_id" is not null and "wallet_transactions"."pay_code_hash" is null and "wallet_transactions"."refund_of" is not null
        else false end);