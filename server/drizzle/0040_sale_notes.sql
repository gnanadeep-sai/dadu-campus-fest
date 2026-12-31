CREATE TABLE "sale_notes" (
	"payment_id" uuid PRIMARY KEY NOT NULL,
	"note" text NOT NULL,
	CONSTRAINT "sale_notes_not_empty" CHECK (length(trim("sale_notes"."note")) > 0)
);
--> statement-breakpoint
ALTER TABLE "sale_notes" ADD CONSTRAINT "sale_notes_payment_id_wallet_transactions_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."wallet_transactions"("id") ON DELETE restrict ON UPDATE no action;