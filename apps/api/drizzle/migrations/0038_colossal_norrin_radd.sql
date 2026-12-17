CREATE TABLE "studio_inquiries" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"band_or_project_name" text,
	"email" text NOT NULL,
	"phone" text,
	"preferred_contact_method" text DEFAULT 'email' NOT NULL,
	"music_links" text,
	"background" text,
	"services" jsonb NOT NULL,
	"project_type" text,
	"project_details" text,
	"availability" text,
	"budget_range" text,
	"demo_interest" text,
	"referral_source" text,
	"newsletter_opt_in" boolean DEFAULT false NOT NULL,
	"newsletter_consent_text_version" text,
	"newsletter_policy_version" text,
	"status" text DEFAULT 'new' NOT NULL,
	"internal_notes" text DEFAULT '' NOT NULL,
	"notified_at" timestamp with time zone,
	"updated_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "studio_inquiries_contact_phone_check" CHECK (preferred_contact_method = 'email' OR (phone IS NOT NULL AND length(trim(phone)) > 0)),
	CONSTRAINT "studio_inquiries_newsletter_consent_check" CHECK ((newsletter_opt_in = false AND newsletter_consent_text_version IS NULL AND newsletter_policy_version IS NULL) OR (newsletter_opt_in = true AND newsletter_consent_text_version IS NOT NULL AND newsletter_policy_version IS NOT NULL)),
	CONSTRAINT "studio_inquiries_services_nonempty_check" CHECK (jsonb_typeof(services) = 'array' AND jsonb_array_length(services) >= 1),
	CONSTRAINT "studio_inquiries_status_check" CHECK (status IN ('new', 'contacted', 'demo_scheduled', 'booked', 'archived'))
);
--> statement-breakpoint
ALTER TABLE "studio_inquiries" ADD CONSTRAINT "studio_inquiries_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "studio_inquiries_status_created_idx" ON "studio_inquiries" USING btree ("status","created_at","id");--> statement-breakpoint
CREATE INDEX "studio_inquiries_created_idx" ON "studio_inquiries" USING btree ("created_at","id");--> statement-breakpoint
CREATE INDEX "studio_inquiries_lower_email_created_idx" ON "studio_inquiries" USING btree (lower("email"),"created_at");