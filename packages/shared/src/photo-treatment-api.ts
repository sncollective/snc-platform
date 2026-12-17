import { z } from "zod";

import {
  AsciiSlugSchema,
  BandPaletteSchema,
  CUT_PROFILES,
  LookRecipeSchema,
  MEDIUM_ENGINES,
  MODEL_PROFILES,
  SEGMENTATION_PROVIDERS,
} from "./photo-treatment.js";

const Sha256Schema = z.string().regex(/^[a-f0-9]{64}$/);
/** Pixel coordinate in the worker's post-EXIF working frame (`max_px = 1800` for segmentation). */
export const WorkingFramePixelSchema = z.number().finite().min(0);
const BoxSchema = z.tuple([
  WorkingFramePixelSchema,
  WorkingFramePixelSchema,
  WorkingFramePixelSchema,
  WorkingFramePixelSchema,
]).refine(([x0, y0, x1, y1]) => x1 > x0 && y1 > y0, {
  message: "Box coordinates must describe a non-empty rectangle",
});
const PointSchema = z.tuple([WorkingFramePixelSchema, WorkingFramePixelSchema]);

/** Dimensions of the worker's decoded post-EXIF working frame for candidate boxes and prompts. */
export const PhotoWorkingFrameSchema = z.strictObject({
  width: z.number().int().positive(),
  height: z.number().int().positive(),
});
export type PhotoWorkingFrame = z.infer<typeof PhotoWorkingFrameSchema>;

/** Detector-proposed subject or attached instrument, in working-frame pixels after EXIF transpose. */
export const PhotoSubjectCandidateSchema = z.strictObject({
  id: z.string().min(1).max(96),
  label: z.string().min(1).max(96),
  score: z.number().finite().min(0).max(1),
  bbox_xyxy: BoxSchema,
  default_selected: z.boolean(),
});
export type PhotoSubjectCandidate = z.infer<typeof PhotoSubjectCandidateSchema>;

/** Optional human selections forwarded to the prompted segmenter. */
export const PhotoSubjectPromptsSchema = z.strictObject({
  include_boxes: z.array(BoxSchema).max(32).default([]),
  exclude_boxes: z.array(BoxSchema).max(32).default([]),
  positive_points: z.array(PointSchema).max(64).default([]),
  negative_points: z.array(PointSchema).max(64).default([]),
});
export type PhotoSubjectPrompts = z.infer<typeof PhotoSubjectPromptsSchema>;

/** One validated object persisted from a worker report (`silhouette_halo` and `paper_box` are forward-compatible). */
export const PhotoTreatmentStoredArtifactSchema = z.strictObject({
  kind: z.enum(["subject_cutout", "silhouette_halo", "paper_box", "active_mask", "cutout_svg", "manifest"]),
  key: z.string().min(1),
  fileName: z.string().min(1).max(160),
  contentType: z.enum(["image/png", "image/svg+xml", "application/json"]),
  sha256: Sha256Schema,
  bytes: z.number().int().nonnegative(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
});
export type PhotoTreatmentStoredArtifact = z.infer<typeof PhotoTreatmentStoredArtifactSchema>;

/** Typed manifest persisted alongside a completed treatment job (`manifest.json`). */
export const PhotoTreatmentArtifactManifestSchema = z.strictObject({
  schema: z.literal("snc.photo-treatment-artifact/v1"),
  jobId: z.string().uuid(),
  sourceSha256: Sha256Schema,
  recipe: LookRecipeSchema,
  resolvedCutProfile: z.enum(CUT_PROFILES),
  resolvedMaskSource: z.string().min(1),
  resolvedMediumEngine: z.enum(MEDIUM_ENGINES).nullable(),
  trimBox: z.tuple([
    z.number().int().nonnegative(),
    z.number().int().nonnegative(),
    z.number().int().nonnegative(),
    z.number().int().nonnegative(),
  ]).nullable(),
  resolvedMatteColor: z.string().nullable(),
  artifacts: z.array(PhotoTreatmentStoredArtifactSchema),
  worker: z.record(z.string(), z.unknown()).optional(),
});
export type PhotoTreatmentArtifactManifest = z.infer<typeof PhotoTreatmentArtifactManifestSchema>;

/** Worker artifact declaration matched against the framed response bytes. */
export const PhotoTreatmentWorkerArtifactSchema = z.strictObject({
  kind: z.enum([
    "active_mask",
    "raw_mask",
    "telemetry",
    "subject_cutout",
    "candidates",
    "manifest",
    "cutout_svg",
  ]),
  rel_path: z.string().min(1).max(512),
  sha256: Sha256Schema,
  bytes: z.number().int().nonnegative(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  trim_box: z.tuple([
    z.number().int().nonnegative(),
    z.number().int().nonnegative(),
    z.number().int().nonnegative(),
    z.number().int().nonnegative(),
  ]).optional(),
  resolved_matte_color: z.string().optional(),
});

const WorkerRuntimeSchema = z.strictObject({
  python_version: z.string().min(1),
  resolved_cut_profile: z.string().min(1),
  resolved_mask_source: z.string().min(1),
  resolved_medium_engine: z.string().nullable(),
  vmhwm_mib: z.number().finite().nonnegative(),
  duration_ms: z.number().int().nonnegative(),
});

/** Bounded worker report carried by the authenticated bridge response. */
export const PhotoTreatmentWorkerReportSchema = z.strictObject({
  status: z.enum(["ok", "failure"]),
  job_id: z.string().min(1).max(96),
  op: z.enum(["segment", "treat"]),
  worker_version: z.string().min(1),
  source_sha256: Sha256Schema,
  runtime: WorkerRuntimeSchema,
  artifacts: z.array(PhotoTreatmentWorkerArtifactSchema).max(32),
  failure: z.strictObject({
    code: z.string().min(1).max(128),
    message: z.string().max(4096),
    details: z.record(z.string(), z.unknown()).default({}),
  }).nullable(),
}).superRefine((report, context) => {
  if (report.status === "ok" && report.failure !== null) {
    context.addIssue({ code: "custom", message: "Successful reports cannot contain a failure" });
  }
  if (report.status === "failure" && (report.failure === null || report.artifacts.length > 0)) {
    context.addIssue({ code: "custom", message: "Failure reports require a failure and no artifacts" });
  }
  if (report.status === "ok" && !z.enum(CUT_PROFILES).safeParse(report.runtime.resolved_cut_profile).success) {
    context.addIssue({
      code: "custom",
      path: ["runtime", "resolved_cut_profile"],
      message: "Successful reports require a supported resolved cut profile",
    });
  }
  if (report.status === "ok" && report.runtime.resolved_medium_engine !== null
    && !z.enum(MEDIUM_ENGINES).safeParse(report.runtime.resolved_medium_engine).success) {
    context.addIssue({
      code: "custom",
      path: ["runtime", "resolved_medium_engine"],
      message: "Successful reports require a supported resolved medium engine",
    });
  }
});
export type PhotoTreatmentWorkerReport = z.infer<typeof PhotoTreatmentWorkerReportSchema>;
export type PhotoTreatmentWorkerArtifact = z.infer<typeof PhotoTreatmentWorkerArtifactSchema>;

export const PhotoTreatmentJobStatusSchema = z.enum(["queued", "running", "completed", "failed"]);
export type PhotoTreatmentJobStatus = z.infer<typeof PhotoTreatmentJobStatusSchema>;

/** Public creator-scoped job representation, including staged artifact keys for the Studio UI. */
export const PhotoTreatmentJobResponseSchema = z.strictObject({
  id: z.string().uuid(),
  creatorId: z.string(),
  assetId: z.string(),
  sourceSha256: Sha256Schema,
  paletteId: z.string().uuid().nullable(),
  segmentationId: z.string().uuid().nullable(),
  maskOverrideId: z.string().uuid().nullable(),
  op: z.enum(["segment", "treat"]),
  status: PhotoTreatmentJobStatusSchema,
  requestPayload: z.record(z.string(), z.unknown()),
  resolvedCutProfile: z.enum(CUT_PROFILES).nullable(),
  resolvedMaskSource: z.string().nullable(),
  resolvedMediumEngine: z.enum(MEDIUM_ENGINES).nullable(),
  candidates: z.array(PhotoSubjectCandidateSchema).nullable(),
  artifacts: z.array(PhotoTreatmentStoredArtifactSchema),
  errorCode: z.string().nullable(),
  errorMessage: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  completedAt: z.string().nullable(),
});
export type PhotoTreatmentJobResponse = z.infer<typeof PhotoTreatmentJobResponseSchema>;

/** Creator-owned DTCG band palette representation. */
export const CreatorBandPaletteResponseSchema = z.strictObject({
  id: z.string().uuid(),
  creatorId: z.string(),
  slug: AsciiSlugSchema,
  label: z.string(),
  palette: BandPaletteSchema,
  isDefault: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type CreatorBandPaletteResponse = z.infer<typeof CreatorBandPaletteResponseSchema>;

export const CreateBandPaletteRequestSchema = z.strictObject({
  slug: AsciiSlugSchema,
  label: z.string().min(1).max(160),
  palette: BandPaletteSchema,
  isDefault: z.boolean().default(false),
});
export const UpdateBandPaletteRequestSchema = CreateBandPaletteRequestSchema;

export const PhotoSegmentRequestSchema = z.strictObject({
  assetId: z.string().uuid(),
  modelProfile: z.enum(MODEL_PROFILES).default("fast-union"),
  segmentationProvider: z.enum(SEGMENTATION_PROVIDERS).default("rembg"),
  cutProfile: z.enum(CUT_PROFILES).default("auto"),
});

export const PhotoCandidateRequestSchema = z.strictObject({
  includeInstruments: z.boolean().default(false),
});

export const PhotoPromptRequestSchema = z.strictObject({
  prompts: PhotoSubjectPromptsSchema,
});

export const CreatePhotoTreatmentJobRequestSchema = z.strictObject({
  assetId: z.string().uuid(),
  paletteId: z.string().uuid().optional(),
  recipe: LookRecipeSchema,
  maskOverrideId: z.string().uuid().optional(),
});

export const PhotoPaletteListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export const PhotoTreatmentListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
  assetId: z.string().uuid().optional(),
  status: PhotoTreatmentJobStatusSchema.optional(),
  op: z.enum(["segment", "treat"]).optional(),
});

export const PhotoMaskStateResponseSchema = z.strictObject({
  override: z.strictObject({
    id: z.string().uuid(),
    maskKey: z.string(),
    maskSha256: Sha256Schema,
    origin: z.enum(["upload", "prompts"]),
    prompts: PhotoSubjectPromptsSchema.nullable(),
    updatedAt: z.string(),
  }).nullable(),
  segmentation: z.strictObject({
    id: z.string().uuid(),
    modelProfile: z.enum(MODEL_PROFILES),
    segmentationProvider: z.enum(SEGMENTATION_PROVIDERS),
    requestedCutProfile: z.enum(CUT_PROFILES),
    resolvedCutProfile: z.enum(CUT_PROFILES),
    activeMaskKey: z.string(),
    createdAt: z.string(),
  }).nullable(),
  candidates: z.array(PhotoSubjectCandidateSchema),
  workingFrame: PhotoWorkingFrameSchema.nullable(),
});
export type PhotoMaskStateResponse = z.infer<typeof PhotoMaskStateResponseSchema>;
