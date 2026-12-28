CREATE TABLE "stalls" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	CONSTRAINT "stalls_code_unique" UNIQUE("code"),
	CONSTRAINT "stalls_code_format" CHECK ("stalls"."code" ~ '^[1-9][0-9]{3}$')
);
--> statement-breakpoint
ALTER TABLE "stalls" ADD CONSTRAINT "stalls_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;