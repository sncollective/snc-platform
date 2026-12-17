CREATE TABLE "creator_band_palettes" (
	"id" text PRIMARY KEY NOT NULL,
	"creator_id" text NOT NULL,
	"slug" text NOT NULL,
	"label" text NOT NULL,
	"palette" jsonb NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "photo_mask_overrides" (
	"id" text PRIMARY KEY NOT NULL,
	"creator_id" text NOT NULL,
	"asset_id" text NOT NULL,
	"source_sha256" text NOT NULL,
	"mask_key" text NOT NULL,
	"mask_sha256" text NOT NULL,
	"origin" text NOT NULL,
	"prompts" jsonb,
	"updated_by_user_id" text,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "photo_segmentations" (
	"id" text PRIMARY KEY NOT NULL,
	"source_sha256" text NOT NULL,
	"model_profile" text NOT NULL,
	"segmentation_provider" text NOT NULL,
	"requested_cut_profile" text NOT NULL,
	"resolved_cut_profile" text NOT NULL,
	"mask_source" text NOT NULL,
	"active_mask_key" text NOT NULL,
	"raw_mask_keys" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"telemetry" jsonb,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "photo_treatment_jobs" (
	"id" text PRIMARY KEY NOT NULL,
	"creator_id" text NOT NULL,
	"asset_id" text NOT NULL,
	"source_sha256" text NOT NULL,
	"palette_id" text,
	"segmentation_id" text,
	"mask_override_id" text,
	"chain_treat_job_id" text,
	"op" text NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"boss_job_id" text,
	"request_payload" jsonb NOT NULL,
	"resolved_cut_profile" text,
	"resolved_mask_source" text,
	"resolved_medium_engine" text,
	"candidates" jsonb,
	"artifacts" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"manifest_key" text,
	"error_code" text,
	"error_message" text,
	"created_by_user_id" text,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp (3) with time zone
);
--> statement-breakpoint
ALTER TABLE "creator_band_palettes" ADD CONSTRAINT "creator_band_palettes_creator_id_creator_profiles_id_fk" FOREIGN KEY ("creator_id") REFERENCES "public"."creator_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photo_mask_overrides" ADD CONSTRAINT "photo_mask_overrides_creator_id_creator_profiles_id_fk" FOREIGN KEY ("creator_id") REFERENCES "public"."creator_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photo_mask_overrides" ADD CONSTRAINT "photo_mask_overrides_asset_id_content_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."content_assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photo_mask_overrides" ADD CONSTRAINT "photo_mask_overrides_source_sha256_content_blobs_sha256_fk" FOREIGN KEY ("source_sha256") REFERENCES "public"."content_blobs"("sha256") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photo_mask_overrides" ADD CONSTRAINT "photo_mask_overrides_updated_by_user_id_users_id_fk" FOREIGN KEY ("updated_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photo_segmentations" ADD CONSTRAINT "photo_segmentations_source_sha256_content_blobs_sha256_fk" FOREIGN KEY ("source_sha256") REFERENCES "public"."content_blobs"("sha256") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photo_treatment_jobs" ADD CONSTRAINT "photo_treatment_jobs_creator_id_creator_profiles_id_fk" FOREIGN KEY ("creator_id") REFERENCES "public"."creator_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photo_treatment_jobs" ADD CONSTRAINT "photo_treatment_jobs_asset_id_content_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."content_assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photo_treatment_jobs" ADD CONSTRAINT "photo_treatment_jobs_source_sha256_content_blobs_sha256_fk" FOREIGN KEY ("source_sha256") REFERENCES "public"."content_blobs"("sha256") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photo_treatment_jobs" ADD CONSTRAINT "photo_treatment_jobs_palette_id_creator_band_palettes_id_fk" FOREIGN KEY ("palette_id") REFERENCES "public"."creator_band_palettes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photo_treatment_jobs" ADD CONSTRAINT "photo_treatment_jobs_segmentation_id_photo_segmentations_id_fk" FOREIGN KEY ("segmentation_id") REFERENCES "public"."photo_segmentations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photo_treatment_jobs" ADD CONSTRAINT "photo_treatment_jobs_mask_override_id_photo_mask_overrides_id_fk" FOREIGN KEY ("mask_override_id") REFERENCES "public"."photo_mask_overrides"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photo_treatment_jobs" ADD CONSTRAINT "photo_treatment_jobs_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "creator_band_palettes_creator_slug_idx" ON "creator_band_palettes" USING btree ("creator_id","slug");--> statement-breakpoint
CREATE UNIQUE INDEX "creator_band_palettes_creator_default_idx" ON "creator_band_palettes" USING btree ("creator_id") WHERE "creator_band_palettes"."is_default" = true;--> statement-breakpoint
CREATE INDEX "creator_band_palettes_creator_idx" ON "creator_band_palettes" USING btree ("creator_id");--> statement-breakpoint
CREATE UNIQUE INDEX "photo_mask_overrides_creator_asset_idx" ON "photo_mask_overrides" USING btree ("creator_id","asset_id");--> statement-breakpoint
CREATE INDEX "photo_mask_overrides_creator_idx" ON "photo_mask_overrides" USING btree ("creator_id");--> statement-breakpoint
CREATE UNIQUE INDEX "photo_segmentations_canonical_idx" ON "photo_segmentations" USING btree ("source_sha256","model_profile","segmentation_provider","requested_cut_profile");--> statement-breakpoint
CREATE INDEX "photo_treatment_jobs_creator_created_idx" ON "photo_treatment_jobs" USING btree ("creator_id","created_at");--> statement-breakpoint
CREATE INDEX "photo_treatment_jobs_creator_asset_idx" ON "photo_treatment_jobs" USING btree ("creator_id","asset_id");--> statement-breakpoint
CREATE INDEX "photo_treatment_jobs_creator_status_idx" ON "photo_treatment_jobs" USING btree ("creator_id","status");