import { sql } from "drizzle-orm";
import { boolean, index, jsonb, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

import type {
  BandPalette,
  CutProfile,
  MediumEngine,
  ModelProfile,
  PhotoSubjectCandidate,
  PhotoSubjectPrompts,
  PhotoTreatmentStoredArtifact,
  SegmentationProvider,
} from "@snc/shared";

import { creatorProfiles } from "./creator.schema.js";
import { contentAssets, contentBlobs } from "./library.schema.js";
import { users } from "./user.schema.js";

export const creatorBandPalettes = pgTable(
  "creator_band_palettes",
  {
    id: text("id").primaryKey(),
    creatorId: text("creator_id").notNull().references(() => creatorProfiles.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    label: text("label").notNull(),
    palette: jsonb("palette").$type<BandPalette>().notNull(),
    isDefault: boolean("is_default").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true, precision: 3 }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, precision: 3 }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("creator_band_palettes_creator_slug_idx").on(table.creatorId, table.slug),
    uniqueIndex("creator_band_palettes_creator_default_idx").on(table.creatorId)
      .where(sql`${table.isDefault} = true`),
    index("creator_band_palettes_creator_idx").on(table.creatorId),
  ],
);

export const photoSegmentations = pgTable(
  "photo_segmentations",
  {
    id: text("id").primaryKey(),
    sourceSha256: text("source_sha256").notNull().references(() => contentBlobs.sha256, { onDelete: "cascade" }),
    modelProfile: text("model_profile").$type<ModelProfile>().notNull(),
    segmentationProvider: text("segmentation_provider").$type<SegmentationProvider>().notNull(),
    requestedCutProfile: text("requested_cut_profile").$type<CutProfile>().notNull(),
    resolvedCutProfile: text("resolved_cut_profile").$type<CutProfile>().notNull(),
    maskSource: text("mask_source").notNull(),
    activeMaskKey: text("active_mask_key").notNull(),
    rawMaskKeys: jsonb("raw_mask_keys").$type<Record<string, string>>().notNull().default({}),
    telemetry: jsonb("telemetry").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true, precision: 3 }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, precision: 3 }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("photo_segmentations_canonical_idx").on(
      table.sourceSha256,
      table.modelProfile,
      table.segmentationProvider,
      table.requestedCutProfile,
    ),
  ],
);

export const photoMaskOverrides = pgTable(
  "photo_mask_overrides",
  {
    id: text("id").primaryKey(),
    creatorId: text("creator_id").notNull().references(() => creatorProfiles.id, { onDelete: "cascade" }),
    assetId: text("asset_id").notNull().references(() => contentAssets.id, { onDelete: "cascade" }),
    sourceSha256: text("source_sha256").notNull().references(() => contentBlobs.sha256, { onDelete: "cascade" }),
    maskKey: text("mask_key").notNull(),
    maskSha256: text("mask_sha256").notNull(),
    origin: text("origin").$type<"upload" | "prompts">().notNull(),
    prompts: jsonb("prompts").$type<PhotoSubjectPrompts | null>(),
    updatedByUserId: text("updated_by_user_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true, precision: 3 }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, precision: 3 }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("photo_mask_overrides_creator_asset_idx").on(table.creatorId, table.assetId),
    index("photo_mask_overrides_creator_idx").on(table.creatorId),
  ],
);

export const photoTreatmentJobs = pgTable(
  "photo_treatment_jobs",
  {
    id: text("id").primaryKey(),
    creatorId: text("creator_id").notNull().references(() => creatorProfiles.id, { onDelete: "cascade" }),
    assetId: text("asset_id").notNull().references(() => contentAssets.id, { onDelete: "cascade" }),
    sourceSha256: text("source_sha256").notNull().references(() => contentBlobs.sha256, { onDelete: "cascade" }),
    paletteId: text("palette_id").references(() => creatorBandPalettes.id, { onDelete: "set null" }),
    segmentationId: text("segmentation_id").references(() => photoSegmentations.id, { onDelete: "set null" }),
    maskOverrideId: text("mask_override_id").references(() => photoMaskOverrides.id, { onDelete: "set null" }),
    chainTreatJobId: text("chain_treat_job_id"),
    op: text("op").$type<"segment" | "treat">().notNull(),
    status: text("status").$type<"queued" | "running" | "completed" | "failed">().notNull().default("queued"),
    bossJobId: text("boss_job_id"),
    requestPayload: jsonb("request_payload").$type<Record<string, unknown>>().notNull(),
    resolvedCutProfile: text("resolved_cut_profile").$type<CutProfile>(),
    resolvedMaskSource: text("resolved_mask_source"),
    resolvedMediumEngine: text("resolved_medium_engine").$type<MediumEngine>(),
    candidates: jsonb("candidates").$type<PhotoSubjectCandidate[] | null>(),
    artifacts: jsonb("artifacts").$type<PhotoTreatmentStoredArtifact[]>().notNull().default([]),
    manifestKey: text("manifest_key"),
    errorCode: text("error_code"),
    errorMessage: text("error_message"),
    createdByUserId: text("created_by_user_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true, precision: 3 }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, precision: 3 }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true, precision: 3 }),
  },
  (table) => [
    index("photo_treatment_jobs_creator_created_idx").on(table.creatorId, table.createdAt),
    index("photo_treatment_jobs_creator_asset_idx").on(table.creatorId, table.assetId),
    index("photo_treatment_jobs_creator_status_idx").on(table.creatorId, table.status),
  ],
);
