CREATE TABLE "bandsintown_events" (
	"id" text PRIMARY KEY NOT NULL,
	"creator_id" text NOT NULL,
	"external_id" text NOT NULL,
	"title" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"local_datetime" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"venue_name" text NOT NULL,
	"venue_city" text DEFAULT '' NOT NULL,
	"venue_region" text DEFAULT '' NOT NULL,
	"venue_country" text DEFAULT '' NOT NULL,
	"venue_type" text DEFAULT 'Venue' NOT NULL,
	"event_url" text,
	"ticket_url" text,
	"offer_status" text,
	"lineup" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bandsintown_events_local_datetime_check" CHECK (local_datetime ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}$')
);
--> statement-breakpoint
CREATE TABLE "creator_bandsintown_configs" (
	"creator_id" text PRIMARY KEY NOT NULL,
	"artist_identifier" text NOT NULL,
	"artist_display_name" text,
	"artist_url" text,
	"encrypted_api_key" text,
	"config_version" integer DEFAULT 1 NOT NULL,
	"last_synced_at" timestamp with time zone,
	"last_sync_attempt_at" timestamp with time zone,
	"last_sync_status" text DEFAULT 'pending' NOT NULL,
	"last_sync_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "creator_bandsintown_configs_status_check" CHECK (last_sync_status IN ('ok', 'error', 'pending'))
);
--> statement-breakpoint
ALTER TABLE "bandsintown_events" ADD CONSTRAINT "bandsintown_events_creator_id_creator_profiles_id_fk" FOREIGN KEY ("creator_id") REFERENCES "public"."creator_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "creator_bandsintown_configs" ADD CONSTRAINT "creator_bandsintown_configs_creator_id_creator_profiles_id_fk" FOREIGN KEY ("creator_id") REFERENCES "public"."creator_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "bandsintown_events_creator_external_idx" ON "bandsintown_events" USING btree ("creator_id","external_id");--> statement-breakpoint
CREATE INDEX "bandsintown_events_creator_local_dt_idx" ON "bandsintown_events" USING btree ("creator_id","local_datetime");--> statement-breakpoint
CREATE INDEX "bandsintown_events_starts_idx" ON "bandsintown_events" USING btree ("starts_at");--> statement-breakpoint
CREATE UNIQUE INDEX "creator_bandsintown_configs_artist_idx" ON "creator_bandsintown_configs" USING btree ("artist_identifier");--> statement-breakpoint
CREATE INDEX "creator_bandsintown_configs_attempt_idx" ON "creator_bandsintown_configs" USING btree ("last_sync_attempt_at");