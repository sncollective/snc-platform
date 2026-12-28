CREATE TABLE "dmca_notices" (
	"id" text PRIMARY KEY NOT NULL,
	"status" text DEFAULT 'received' NOT NULL,
	"content_id" text,
	"target_creator_id" text,
	"target_user_id" text,
	"target_subject_hash" text,
	"target_subject_hash_version" integer,
	"reported_url" text NOT NULL,
	"work_description" text NOT NULL,
	"claimant_name" text NOT NULL,
	"claimant_email" text NOT NULL,
	"claimant_reference" text,
	"received_at" timestamp with time zone NOT NULL,
	"previous_published_at" timestamp with time zone,
	"already_removed_by_creator" boolean DEFAULT false NOT NULL,
	"takedown_executed_at" timestamp with time zone,
	"subject_notified_at" timestamp with time zone,
	"counter_notice_received_at" timestamp with time zone,
	"counter_notice_reference" text,
	"claimant_forwarded_at" timestamp with time zone,
	"put_back_earliest_at" timestamp with time zone,
	"put_back_latest_at" timestamp with time zone,
	"litigation_hold_at" timestamp with time zone,
	"litigation_reference" text,
	"restored_at" timestamp with time zone,
	"restore_basis" text,
	"resolution_notes" text,
	"handled_by_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "dmca_notices_status_check" CHECK (status IN ('received', 'rejected', 'takedown_executed', 'counter_notice_received', 'restored', 'litigation_hold', 'closed')),
	CONSTRAINT "dmca_notices_restore_basis_check" CHECK ((status = 'restored' AND restore_basis IN ('no_action_filed', 'claimant_withdrawn', 'court_resolved')) OR (status <> 'restored' AND restore_basis IS NULL)),
	CONSTRAINT "dmca_notices_putback_window_check" CHECK (counter_notice_received_at IS NULL OR (put_back_earliest_at IS NOT NULL AND put_back_latest_at IS NOT NULL AND put_back_earliest_at < put_back_latest_at)),
	CONSTRAINT "dmca_notices_subject_hash_check" CHECK ((target_subject_hash IS NULL AND target_subject_hash_version IS NULL) OR (target_subject_hash IS NOT NULL AND target_subject_hash_version IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "dmca_strikes" (
	"id" text PRIMARY KEY NOT NULL,
	"notice_id" text NOT NULL,
	"creator_id" text,
	"user_id" text,
	"subject_hash" text,
	"subject_hash_version" integer,
	"status" text DEFAULT 'active' NOT NULL,
	"issued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"issued_by_user_id" text,
	"retracted_at" timestamp with time zone,
	"retracted_by_user_id" text,
	"retraction_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "dmca_strikes_status_check" CHECK (status IN ('active', 'retracted')),
	CONSTRAINT "dmca_strikes_retracted_consistency_check" CHECK ((status = 'active' AND retracted_at IS NULL) OR (status = 'retracted' AND retracted_at IS NOT NULL)),
	CONSTRAINT "dmca_strikes_subject_hash_check" CHECK ((subject_hash IS NULL AND subject_hash_version IS NULL) OR (subject_hash IS NOT NULL AND subject_hash_version IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "content" ADD COLUMN "dmca_disabled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "dmca_notices" ADD CONSTRAINT "dmca_notices_content_id_content_id_fk" FOREIGN KEY ("content_id") REFERENCES "public"."content"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dmca_notices" ADD CONSTRAINT "dmca_notices_target_creator_id_creator_profiles_id_fk" FOREIGN KEY ("target_creator_id") REFERENCES "public"."creator_profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dmca_notices" ADD CONSTRAINT "dmca_notices_target_user_id_users_id_fk" FOREIGN KEY ("target_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dmca_notices" ADD CONSTRAINT "dmca_notices_handled_by_user_id_users_id_fk" FOREIGN KEY ("handled_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dmca_strikes" ADD CONSTRAINT "dmca_strikes_notice_id_dmca_notices_id_fk" FOREIGN KEY ("notice_id") REFERENCES "public"."dmca_notices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dmca_strikes" ADD CONSTRAINT "dmca_strikes_creator_id_creator_profiles_id_fk" FOREIGN KEY ("creator_id") REFERENCES "public"."creator_profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dmca_strikes" ADD CONSTRAINT "dmca_strikes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dmca_strikes" ADD CONSTRAINT "dmca_strikes_issued_by_user_id_users_id_fk" FOREIGN KEY ("issued_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dmca_strikes" ADD CONSTRAINT "dmca_strikes_retracted_by_user_id_users_id_fk" FOREIGN KEY ("retracted_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "dmca_notices_created_id_idx" ON "dmca_notices" USING btree ("created_at","id");--> statement-breakpoint
CREATE INDEX "dmca_notices_status_putback_idx" ON "dmca_notices" USING btree ("status","put_back_latest_at");--> statement-breakpoint
CREATE INDEX "dmca_notices_content_status_idx" ON "dmca_notices" USING btree ("content_id","status");--> statement-breakpoint
CREATE INDEX "dmca_notices_creator_idx" ON "dmca_notices" USING btree ("target_creator_id");--> statement-breakpoint
CREATE INDEX "dmca_notices_user_idx" ON "dmca_notices" USING btree ("target_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "dmca_strikes_notice_uidx" ON "dmca_strikes" USING btree ("notice_id");--> statement-breakpoint
CREATE INDEX "dmca_strikes_creator_status_issued_idx" ON "dmca_strikes" USING btree ("creator_id","status","issued_at");--> statement-breakpoint
CREATE INDEX "dmca_strikes_user_status_issued_idx" ON "dmca_strikes" USING btree ("user_id","status","issued_at");--> statement-breakpoint
CREATE INDEX "dmca_strikes_subject_status_issued_idx" ON "dmca_strikes" USING btree ("subject_hash","status","issued_at");