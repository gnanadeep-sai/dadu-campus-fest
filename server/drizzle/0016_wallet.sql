CREATE TABLE "pay_codes" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"code_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "pay_codes_code_hash_unique" UNIQUE("code_hash")
);
--> statement-breakpoint
CREATE TABLE "wallet_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"line" bigint GENERATED ALWAYS AS IDENTITY (sequence name "wallet_transactions_line_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"amount_paise" integer NOT NULL,
	"balance_after_paise" integer NOT NULL,
	"seller_id" uuid,
	"note" text,
	"request_key" uuid,
	"pay_code_hash" text,
	"refund_of" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "wallet_transactions_pay_code_hash_unique" UNIQUE("pay_code_hash"),
	CONSTRAINT "wallet_transactions_refund_of_unique" UNIQUE("refund_of"),
	CONSTRAINT "wallet_transactions_balance_not_negative" CHECK ("wallet_transactions"."balance_after_paise" >= 0),
	CONSTRAINT "wallet_transactions_not_to_self" CHECK ("wallet_transactions"."seller_id" <> "wallet_transactions"."user_id"),
	CONSTRAINT "wallet_transactions_kind_details" CHECK (case "wallet_transactions"."kind"
        when 'coupon' then "wallet_transactions"."amount_paise" > 0 and "wallet_transactions"."request_key" is not null and "wallet_transactions"."seller_id" is null and "wallet_transactions"."pay_code_hash" is null and "wallet_transactions"."refund_of" is null
        when 'payment' then "wallet_transactions"."amount_paise" < 0 and "wallet_transactions"."request_key" is not null and "wallet_transactions"."seller_id" is not null and "wallet_transactions"."pay_code_hash" is not null and "wallet_transactions"."refund_of" is null
        when 'refund' then "wallet_transactions"."amount_paise" > 0 and "wallet_transactions"."request_key" is null and "wallet_transactions"."seller_id" is not null and "wallet_transactions"."pay_code_hash" is null and "wallet_transactions"."refund_of" is not null
        else false end)
);
--> statement-breakpoint
CREATE TABLE "wallets" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"balance_paise" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "wallets_balance_not_negative" CHECK ("wallets"."balance_paise" >= 0)
);
--> statement-breakpoint
ALTER TABLE "pay_codes" ADD CONSTRAINT "pay_codes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wallet_transactions" ADD CONSTRAINT "wallet_transactions_user_id_wallets_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."wallets"("user_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wallet_transactions" ADD CONSTRAINT "wallet_transactions_seller_id_users_id_fk" FOREIGN KEY ("seller_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wallet_transactions" ADD CONSTRAINT "wallet_transactions_refund_of_wallet_transactions_id_fk" FOREIGN KEY ("refund_of") REFERENCES "public"."wallet_transactions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wallets" ADD CONSTRAINT "wallets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "wallet_transactions_request_unique" ON "wallet_transactions" USING btree ("user_id","request_key");--> statement-breakpoint
CREATE INDEX "wallet_transactions_user_idx" ON "wallet_transactions" USING btree ("user_id","line");--> statement-breakpoint
CREATE INDEX "wallet_transactions_seller_idx" ON "wallet_transactions" USING btree ("seller_id","line");--> statement-breakpoint
-- Written by hand: the history can only grow. A mistake is put right with a new line (a refund).
CREATE FUNCTION "refuse_wallet_history_change"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
	RAISE EXCEPTION 'wallet_transactions lines cannot be changed or deleted';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "wallet_transactions_only_grow" BEFORE UPDATE OR DELETE ON "wallet_transactions"
	FOR EACH ROW EXECUTE FUNCTION "refuse_wallet_history_change"();
