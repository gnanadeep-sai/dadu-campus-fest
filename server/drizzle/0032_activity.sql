CREATE TABLE "activity" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "activity_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"action" text NOT NULL,
	"refused" boolean DEFAULT false NOT NULL,
	"actor_id" uuid,
	"actor_name" text,
	"actor_role" text,
	"person_id" uuid,
	"person_name" text,
	"event_id" uuid,
	"event_name" text,
	"venue_id" uuid,
	"venue_name" text,
	"amount_paise" integer,
	"details" text,
	"changes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"made_up" boolean NOT NULL
);
--> statement-breakpoint
CREATE INDEX "activity_at_idx" ON "activity" USING btree ("at","id");--> statement-breakpoint
CREATE INDEX "activity_actor_idx" ON "activity" USING btree ("actor_id","at");--> statement-breakpoint
CREATE INDEX "activity_person_idx" ON "activity" USING btree ("person_id","at");--> statement-breakpoint
CREATE INDEX "activity_event_idx" ON "activity" USING btree ("event_id","at");--> statement-breakpoint
CREATE INDEX "activity_venue_idx" ON "activity" USING btree ("venue_id","at");--> statement-breakpoint
CREATE INDEX "activity_action_idx" ON "activity" USING btree ("action","at");--> statement-breakpoint
-- The log is only worth something if nobody can quietly change it.
CREATE FUNCTION "refuse_activity_change"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
	RAISE EXCEPTION 'activity lines cannot be changed or deleted';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "activity_only_grows" BEFORE UPDATE OR DELETE ON "activity"
	FOR EACH ROW EXECUTE FUNCTION "refuse_activity_change"();
