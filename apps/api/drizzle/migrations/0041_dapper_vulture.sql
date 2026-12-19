ALTER TABLE "channels" ADD COLUMN "featured_live_creator_id" text;--> statement-breakpoint
ALTER TABLE "stream_sessions" ADD COLUMN "carried_on_broadcast" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "channels" ADD CONSTRAINT "channels_featured_live_creator_id_creator_profiles_id_fk" FOREIGN KEY ("featured_live_creator_id") REFERENCES "public"."creator_profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "channels_featured_live_creator_idx" ON "channels" USING btree ("featured_live_creator_id");--> statement-breakpoint
CREATE INDEX "stream_sessions_active_carried_idx" ON "stream_sessions" USING btree ("carried_on_broadcast","ended_at");