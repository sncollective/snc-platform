CREATE TABLE "mailing_list_consent_events" (
	"id" text PRIMARY KEY NOT NULL,
	"subscriber_id" text NOT NULL,
	"event_type" text NOT NULL,
	"policy_version" text NOT NULL,
	"consent_text_version" text,
	"source" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mailing_list_consent_events_event_type_check" CHECK (event_type IN ('requested', 'confirmed', 'unsubscribed', 'admin_unsubscribed')),
	CONSTRAINT "mailing_list_consent_events_source_check" CHECK (source IN ('web_subscribe', 'email_confirm', 'one_click_unsubscribe', 'web_unsubscribe', 'admin'))
);
--> statement-breakpoint
CREATE TABLE "mailing_list_subscribers" (
	"id" text PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"name" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"confirmed_at" timestamp with time zone,
	"unsubscribed_at" timestamp with time zone,
	"last_confirmation_sent_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mailing_list_subscribers_status_check" CHECK (status IN ('pending', 'active', 'unsubscribed')),
	CONSTRAINT "mailing_list_subscribers_state_timestamps_check" CHECK ((status = 'pending' AND confirmed_at IS NULL AND unsubscribed_at IS NULL) OR (status = 'active' AND confirmed_at IS NOT NULL AND unsubscribed_at IS NULL) OR (status = 'unsubscribed' AND unsubscribed_at IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "mailing_list_consent_events" ADD CONSTRAINT "mailing_list_consent_events_subscriber_id_mailing_list_subscribers_id_fk" FOREIGN KEY ("subscriber_id") REFERENCES "public"."mailing_list_subscribers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "mailing_list_consent_events_sub_created_idx" ON "mailing_list_consent_events" USING btree ("subscriber_id","created_at","id");--> statement-breakpoint
CREATE UNIQUE INDEX "mailing_list_subscribers_lower_email_uidx" ON "mailing_list_subscribers" USING btree (lower("email"));--> statement-breakpoint
CREATE INDEX "mailing_list_subscribers_status_created_idx" ON "mailing_list_subscribers" USING btree ("status","created_at","id");