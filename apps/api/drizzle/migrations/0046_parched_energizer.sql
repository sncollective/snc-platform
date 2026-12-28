CREATE TABLE "privacy_requests" (
	"id" text PRIMARY KEY NOT NULL,
	"subject_hash" text NOT NULL,
	"hash_version" integer DEFAULT 1 NOT NULL,
	"user_id" text,
	"request_type" text NOT NULL,
	"jurisdiction" text DEFAULT 'co_cpa' NOT NULL,
	"source" text NOT NULL,
	"status" text DEFAULT 'received' NOT NULL,
	"received_at" timestamp with time zone NOT NULL,
	"due_at" timestamp with time zone NOT NULL,
	"completed_at" timestamp with time zone,
	"appealed_at" timestamp with time zone,
	"appeal_due_at" timestamp with time zone,
	"appeal_resolved_at" timestamp with time zone,
	"resolution_summary" text,
	"handled_by_user_id" text,
	"export_day_utc" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "privacy_requests_type_check" CHECK (request_type IN ('access', 'export', 'deletion', 'correction', 'opt_out')),
	CONSTRAINT "privacy_requests_jurisdiction_check" CHECK (jurisdiction IN ('co_cpa', 'eu_uk_gdpr', 'ca_ccpa', 'other')),
	CONSTRAINT "privacy_requests_source_check" CHECK (source IN ('self_service', 'email_admin')),
	CONSTRAINT "privacy_requests_status_check" CHECK (status IN ('received', 'in_progress', 'completed', 'denied', 'appealed', 'appeal_resolved')),
	CONSTRAINT "privacy_requests_export_day_check" CHECK ((source = 'self_service' AND request_type = 'export') OR export_day_utc IS NULL)
);
--> statement-breakpoint
ALTER TABLE "privacy_requests" ADD CONSTRAINT "privacy_requests_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "privacy_requests" ADD CONSTRAINT "privacy_requests_handled_by_user_id_users_id_fk" FOREIGN KEY ("handled_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "privacy_requests_created_id_idx" ON "privacy_requests" USING btree ("created_at","id");--> statement-breakpoint
CREATE INDEX "privacy_requests_status_due_idx" ON "privacy_requests" USING btree ("status","due_at");--> statement-breakpoint
CREATE INDEX "privacy_requests_subject_created_idx" ON "privacy_requests" USING btree ("subject_hash","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "privacy_requests_self_export_day_uidx" ON "privacy_requests" USING btree ("subject_hash","export_day_utc") WHERE "privacy_requests"."source" = 'self_service' AND "privacy_requests"."request_type" = 'export' AND "privacy_requests"."export_day_utc" IS NOT NULL;