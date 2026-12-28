ALTER TABLE "pay_codes" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "pay_codes" CASCADE;--> statement-breakpoint
ALTER TABLE "wallet_transactions" DROP CONSTRAINT "wallet_transactions_pay_code_hash_unique";--> statement-breakpoint
ALTER TABLE "wallet_transactions" DROP CONSTRAINT "wallet_transactions_kind_details";--> statement-breakpoint
ALTER TABLE "wallet_transactions" DROP COLUMN "pay_code_hash";--> statement-breakpoint
ALTER TABLE "wallet_transactions" ADD CONSTRAINT "wallet_transactions_kind_details" CHECK (case "wallet_transactions"."kind"
        when 'coupon' then "wallet_transactions"."amount_paise" > 0 and "wallet_transactions"."request_key" is not null and "wallet_transactions"."seller_id" is null and "wallet_transactions"."event_id" is null and "wallet_transactions"."refund_of" is null
        when 'payment' then "wallet_transactions"."amount_paise" < 0 and "wallet_transactions"."request_key" is not null and "wallet_transactions"."seller_id" is not null and "wallet_transactions"."refund_of" is null
        when 'refund' then "wallet_transactions"."amount_paise" > 0 and "wallet_transactions"."request_key" is null and "wallet_transactions"."seller_id" is not null and "wallet_transactions"."refund_of" is not null
        else false end);