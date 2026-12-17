import { createHash, randomUUID } from "node:crypto";

import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { PgBoss } from "pg-boss";

import {
  AppError,
  ConflictError,
  LookRecipeSchema,
  NotFoundError,
  PhotoMaskStateResponseSchema,
  PhotoSubjectCandidateSchema,
  PhotoTreatmentJobResponseSchema,
  PhotoWorkingFrameSchema,
  ValidationError,
  err,
  ok,
} from "@snc/shared";
import type {
  AppError as AppErrorType,
  BandPalette,
  CreateBandPaletteRequestSchema,
  CreatorBandPaletteResponse,
  LookRecipe,
  PhotoSegmentRequestSchema,
  PhotoSubjectPrompts,
  PhotoTreatmentJobResponse,
  PhotoTreatmentListQuerySchema,
  PhotoWorkingFrame,
  Result,
} from "@snc/shared";
import { z } from "zod";

import { config } from "../config.js";
import { db } from "../db/connection.js";
import {
  creatorBandPalettes,
  photoMaskOverrides,
  photoSegmentations,
  photoTreatmentJobs,
} from "../db/schema/photo-treatment.schema.js";
import { contentAssets, contentBlobs } from "../db/schema/library.schema.js";
import { detectImage } from "../lib/image-detect.js";
import { toISO, toISOOrNull } from "../lib/response-helpers.js";
import { storage } from "../storage/index.js";
import { JOB_QUEUES } from "../jobs/queue-names.js";
import { canUseAsset } from "./library.js";
import type { LibraryActor } from "./library.js";

export const MAX_IN_FLIGHT_JOBS_PER_CREATOR = 3;
export const MAX_MASK_OVERRIDE_BYTES = 16 * 1024 * 1024;
const WORKER_SEGMENT_MAX_PX = 1800;

/** Resolve the worker post-EXIF working frame from persisted job payload or scaled source blob dimensions. */
export const resolvePhotoWorkingFrame = (
  persistedPayload: Record<string, unknown> | null | undefined,
  sourceDimensions: { readonly width: number | null; readonly height: number | null },
): PhotoWorkingFrame | null => {
  const parsed = PhotoWorkingFrameSchema.safeParse(persistedPayload?.workingFrame);
  if (parsed.success) return parsed.data;
  const { width, height } = sourceDimensions;
  if (!width || !height || width <= 0 || height <= 0) return null;
  const scale = Math.min(1, WORKER_SEGMENT_MAX_PX / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
};

export type PhotoQueuePayload = {
  readonly photoJobId: string;
  readonly creatorId: string;
  readonly chainTreatJobId?: string | undefined;
  readonly busyReschedules: number;
};

type SourceAsset = {
  readonly asset: typeof contentAssets.$inferSelect;
  readonly blob: typeof contentBlobs.$inferSelect;
};
type JobRow = typeof photoTreatmentJobs.$inferSelect;
type PaletteRow = typeof creatorBandPalettes.$inferSelect;
type PaletteInput = z.infer<typeof CreateBandPaletteRequestSchema>;
type SegmentInput = z.infer<typeof PhotoSegmentRequestSchema>;
type ListQuery = z.infer<typeof PhotoTreatmentListQuerySchema>;

const asError = (error: unknown): AppErrorType => {
  if (error instanceof AppError) return error;
  const candidate = error as { code?: unknown; cause?: { code?: unknown } } | null;
  if (candidate?.code === "23505" || candidate?.cause?.code === "23505") {
    return new ConflictError("Photo-treatment resource already exists");
  }
  return new AppError("PHOTO_TREATMENT_ERROR", "Photo treatment operation failed", 500);
};

/** Derive the pg-boss expiration and retry options from worker timing configuration. */
export const photoQueueOptions = (wallSeconds = config.PHOTO_WORKER_WALL_SECONDS) => ({
  expireInSeconds: Math.max(300, wallSeconds + 90),
  heartbeatSeconds: 30,
  retryLimit: 2,
  retryDelay: 15,
  retryBackoff: true,
  deadLetter: JOB_QUEUES.PHOTO_DEAD_LETTER,
});

/** Return the deterministic, tenant-scoped object key for an editable mask. */
export const photoMaskOverrideKey = (creatorId: string, assetId: string): string =>
  `creators/${creatorId}/press/masks/${assetId}.png`;

/** Assert that dispatch is configured without preventing API process startup. */
export const requirePhotoWorkerConfiguration = (): void => {
  if (!config.PHOTO_WORKER_URL || !config.PHOTO_WORKER_SECRET) {
    throw new AppError("PHOTO_TREATMENT_NOT_CONFIGURED", "Photo treatment is not configured", 503);
  }
};

const findSourceAsset = async (
  actor: LibraryActor,
  assetId: string,
): Promise<SourceAsset> => {
  const [row] = await db
    .select({ asset: contentAssets, blob: contentBlobs })
    .from(contentAssets)
    .innerJoin(contentBlobs, eq(contentAssets.blobSha256, contentBlobs.sha256))
    .where(and(eq(contentAssets.id, assetId), isNull(contentAssets.deletedAt)))
    .limit(1);
  if (!row || !await canUseAsset(actor, row.blob.storageKey)) {
    throw new NotFoundError("Source asset not found");
  }
  return row;
};

const validateSourceAsset = async (source: SourceAsset): Promise<void> => {
  if (source.blob.size > 32 * 1024 * 1024) throw new ValidationError("Source image exceeds the 32 MiB limit");
  const downloaded = await storage.download(source.blob.storageKey);
  if (!downloaded.ok) throw downloaded.error;
  if (downloaded.value.size > 32 * 1024 * 1024) {
    await downloaded.value.stream.cancel();
    throw new ValidationError("Source image exceeds the 32 MiB limit");
  }
  const reader = downloaded.value.stream.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 32 * 1024 * 1024) {
      await reader.cancel();
      throw new ValidationError("Source image exceeds the 32 MiB limit");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  if (!detectImage(bytes) || createHash("sha256").update(bytes).digest("hex") !== source.blob.sha256) {
    throw new ValidationError("Source asset bytes do not match a supported image identity");
  }
};

const serializePalette = (row: PaletteRow): CreatorBandPaletteResponse => ({
  id: row.id,
  creatorId: row.creatorId,
  slug: row.slug,
  label: row.label,
  palette: row.palette,
  isDefault: row.isDefault,
  createdAt: toISO(row.createdAt),
  updatedAt: toISO(row.updatedAt),
});

/** Convert a tenant-scoped database job into its public response without boss identifiers. */
export const serializePhotoJob = (row: JobRow): PhotoTreatmentJobResponse =>
  PhotoTreatmentJobResponseSchema.parse({
    id: row.id,
    creatorId: row.creatorId,
    assetId: row.assetId,
    sourceSha256: row.sourceSha256,
    paletteId: row.paletteId,
    segmentationId: row.segmentationId,
    maskOverrideId: row.maskOverrideId,
    op: row.op,
    status: row.status,
    requestPayload: row.requestPayload,
    resolvedCutProfile: row.resolvedCutProfile,
    resolvedMaskSource: row.resolvedMaskSource,
    resolvedMediumEngine: row.resolvedMediumEngine,
    candidates: row.candidates,
    artifacts: row.artifacts,
    errorCode: row.errorCode,
    errorMessage: row.errorMessage,
    createdAt: toISO(row.createdAt),
    updatedAt: toISO(row.updatedAt),
    completedAt: toISOOrNull(row.completedAt),
  });

/** List creator palettes with stable ordering and no cross-tenant data. */
export const listCreatorBandPalettes = async (
  creatorId: string,
  query: { limit: number; offset: number } = { limit: 50, offset: 0 },
): Promise<Result<CreatorBandPaletteResponse[]>> => {
  const rows = await db.select().from(creatorBandPalettes)
    .where(eq(creatorBandPalettes.creatorId, creatorId))
    .orderBy(desc(creatorBandPalettes.isDefault), desc(creatorBandPalettes.createdAt))
    .limit(query.limit).offset(query.offset);
  return ok(rows.map(serializePalette));
};

const writePalette = async (
  creatorId: string,
  input: PaletteInput,
  paletteId: string = randomUUID(),
  requireExisting = false,
): Promise<PaletteRow> => {
  return db.transaction(async (tx) => {
    if (input.isDefault) {
      await tx.update(creatorBandPalettes).set({ isDefault: false, updatedAt: new Date() })
        .where(eq(creatorBandPalettes.creatorId, creatorId));
    }
    const values = {
      creatorId,
      slug: input.slug,
      label: input.label,
      palette: input.palette,
      isDefault: input.isDefault,
      updatedAt: new Date(),
    };
    const [existing] = await tx.select({ id: creatorBandPalettes.id }).from(creatorBandPalettes)
      .where(and(eq(creatorBandPalettes.id, paletteId), eq(creatorBandPalettes.creatorId, creatorId)));
    if (!existing && requireExisting) throw new NotFoundError("Palette not found");
    if (existing) {
      const [updated] = await tx.update(creatorBandPalettes).set(values)
        .where(and(eq(creatorBandPalettes.id, paletteId), eq(creatorBandPalettes.creatorId, creatorId)))
        .returning();
      if (!updated) throw new NotFoundError("Palette not found");
      return updated;
    }
    const [inserted] = await tx.insert(creatorBandPalettes).values({ id: paletteId, ...values }).returning();
    if (!inserted) throw new ConflictError("Palette could not be saved");
    return inserted;
  });
};

/** Create a validated palette and atomically maintain the one-default invariant. */
export const createCreatorBandPalette = async (
  creatorId: string,
  input: PaletteInput,
): Promise<Result<CreatorBandPaletteResponse>> => {
  try {
    return ok(serializePalette(await writePalette(creatorId, input)));
  } catch (error) {
    return err(asError(error));
  }
};

/** Update only a palette owned by the calling creator. */
export const updateCreatorBandPalette = async (
  creatorId: string,
  paletteId: string,
  input: PaletteInput,
): Promise<Result<CreatorBandPaletteResponse>> => {
  try {
    return ok(serializePalette(await writePalette(creatorId, input, paletteId, true)));
  } catch (error) {
    return err(asError(error));
  }
};

/** Delete only a palette owned by the calling creator. */
export const deleteCreatorBandPalette = async (
  creatorId: string,
  paletteId: string,
): Promise<Result<void>> => {
  const deleted = await db.delete(creatorBandPalettes)
    .where(and(eq(creatorBandPalettes.id, paletteId), eq(creatorBandPalettes.creatorId, creatorId)))
    .returning({ id: creatorBandPalettes.id });
  return deleted.length ? ok(undefined) : err(new NotFoundError("Palette not found"));
};

const enforceAdmission = async (creatorId: string): Promise<void> => {
  const [row] = await db.select({ count: sql<number>`count(*)::int` }).from(photoTreatmentJobs)
    .where(and(
      eq(photoTreatmentJobs.creatorId, creatorId),
      inArray(photoTreatmentJobs.status, ["queued", "running"]),
      isNull(photoTreatmentJobs.chainTreatJobId),
    ));
  if ((row?.count ?? 0) >= MAX_IN_FLIGHT_JOBS_PER_CREATOR) {
    throw new AppError("PHOTO_TREATMENT_IN_FLIGHT_LIMIT", "Too many photo-treatment jobs are in flight", 429);
  }
};

/** Enqueue a queue payload with explicit timing and reject null dual writes. */
export const sendPhotoJob = async (
  boss: PgBoss,
  queue: typeof JOB_QUEUES.PHOTO_SEGMENT | typeof JOB_QUEUES.PHOTO_TREAT,
  payload: PhotoQueuePayload,
  startAfter?: number,
): Promise<string> => {
  const id = await boss.send(queue, payload, {
    ...photoQueueOptions(),
    ...(startAfter === undefined ? {} : { startAfter }),
  });
  if (!id) throw new AppError("ENQUEUE_FAILED", "Photo-treatment job could not be enqueued", 503);
  return id;
};

const failRows = async (ids: readonly string[], code: string, message: string): Promise<void> => {
  if (!ids.length) return;
  await db.update(photoTreatmentJobs).set({
    status: "failed",
    errorCode: code,
    errorMessage: message,
    completedAt: new Date(),
    updatedAt: new Date(),
  }).where(and(inArray(photoTreatmentJobs.id, [...ids]), inArray(photoTreatmentJobs.status, ["queued", "running"])));
};

const insertAndSend = async (
  boss: PgBoss,
  rows: Array<typeof photoTreatmentJobs.$inferInsert>,
  queue: typeof JOB_QUEUES.PHOTO_SEGMENT | typeof JOB_QUEUES.PHOTO_TREAT,
  root: JobRow | typeof photoTreatmentJobs.$inferInsert,
  chainTreatJobId?: string,
): Promise<JobRow> => {
  const inserted = await db.insert(photoTreatmentJobs).values(rows).returning();
  const rootId = root.id;
  if (!rootId) throw new AppError("ENQUEUE_FAILED", "Photo-treatment row has no identity", 503);
  const insertedRoot = inserted.find((row) => row.id === rootId);
  if (!insertedRoot) throw new AppError("ENQUEUE_FAILED", "Photo-treatment row could not be inserted", 503);
  try {
    const bossJobId = await sendPhotoJob(boss, queue, {
      photoJobId: rootId,
      creatorId: insertedRoot.creatorId,
      ...(chainTreatJobId ? { chainTreatJobId } : {}),
      busyReschedules: 0,
    });
    const [updated] = await db.update(photoTreatmentJobs).set({ bossJobId, updatedAt: new Date() })
      .where(eq(photoTreatmentJobs.id, rootId)).returning();
    return updated ?? insertedRoot;
  } catch (error) {
    await failRows(inserted.map((row) => row.id), "ENQUEUE_FAILED", "Photo-treatment job could not be enqueued");
    throw error instanceof AppError
      ? error
      : new AppError("ENQUEUE_FAILED", "Photo-treatment job could not be enqueued", 503);
  }
};

const dispatchSegment = async (
  boss: PgBoss,
  actor: LibraryActor,
  userId: string,
  assetId: string,
  requestPayload: Record<string, unknown>,
): Promise<JobRow> => {
  requirePhotoWorkerConfiguration();
  const source = await findSourceAsset(actor, assetId);
  await validateSourceAsset(source);
  await enforceAdmission(actor.creatorId);
  const row: typeof photoTreatmentJobs.$inferInsert = {
    id: randomUUID(),
    creatorId: actor.creatorId,
    assetId,
    sourceSha256: source.blob.sha256,
    op: "segment",
    status: "queued",
    requestPayload,
    createdByUserId: userId,
  };
  return insertAndSend(boss, [row], JOB_QUEUES.PHOTO_SEGMENT, row);
};

/** Dispatch canonical shared-cache segmentation with API-owned fixed inputs. */
export const createPhotoSegmentJob = async (
  boss: PgBoss,
  actor: LibraryActor,
  userId: string,
  input: SegmentInput,
): Promise<Result<PhotoTreatmentJobResponse>> => {
  try {
    const job = await dispatchSegment(boss, actor, userId, input.assetId, {
      assetId: input.assetId,
      modelProfile: input.modelProfile,
      segmentationProvider: input.segmentationProvider,
      cutProfile: input.cutProfile,
      canonical: true,
    });
    return ok(serializePhotoJob(job));
  } catch (error) {
    return err(asError(error));
  }
};

/** Dispatch detector candidates without writing the canonical shared cache. */
export const createPhotoCandidateJob = async (
  boss: PgBoss,
  actor: LibraryActor,
  userId: string,
  assetId: string,
  includeInstruments: boolean,
): Promise<Result<PhotoTreatmentJobResponse>> => {
  try {
    const job = await dispatchSegment(boss, actor, userId, assetId, {
      assetId, detectCandidates: true, includeInstruments,
    });
    return ok(serializePhotoJob(job));
  } catch (error) {
    return err(asError(error));
  }
};

/** Dispatch prompted segmentation that may conditionally update only a tenant override. */
export const createPhotoPromptJob = async (
  boss: PgBoss,
  actor: LibraryActor,
  userId: string,
  assetId: string,
  prompts: PhotoSubjectPrompts,
): Promise<Result<PhotoTreatmentJobResponse>> => {
  try {
    const job = await dispatchSegment(boss, actor, userId, assetId, { assetId, prompts });
    return ok(serializePhotoJob(job));
  } catch (error) {
    return err(asError(error));
  }
};

const resolvePalette = async (creatorId: string, paletteId?: string): Promise<PaletteRow> => {
  const conditions = [eq(creatorBandPalettes.creatorId, creatorId)];
  if (paletteId) conditions.push(eq(creatorBandPalettes.id, paletteId));
  else conditions.push(eq(creatorBandPalettes.isDefault, true));
  const [palette] = await db.select().from(creatorBandPalettes).where(and(...conditions)).limit(1);
  if (!palette) throw paletteId ? new NotFoundError("Palette not found") : new ValidationError("A default palette is required");
  return palette;
};

const resolveRecipe = (recipe: LookRecipe, palette: BandPalette, sourceSha256: string): LookRecipe => {
  try {
    return LookRecipeSchema.parse({
      ...recipe,
      palette,
      palette_ref: palette.id,
      seed_input: { ...recipe.seed_input, source_sha256: sourceSha256 },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      throw new ValidationError("Treatment recipe does not match the resolved creator palette", error.issues);
    }
    throw error;
  }
};

/** Dispatch treatment directly or through a canonical segment-to-treat chain. */
export const createPhotoTreatmentJob = async (
  boss: PgBoss,
  actor: LibraryActor,
  userId: string,
  input: { assetId: string; paletteId?: string | undefined; recipe: LookRecipe; maskOverrideId?: string | undefined },
): Promise<Result<PhotoTreatmentJobResponse>> => {
  try {
    requirePhotoWorkerConfiguration();
    const source = await findSourceAsset(actor, input.assetId);
    await validateSourceAsset(source);
    const palette = await resolvePalette(actor.creatorId, input.paletteId);
    const recipe = resolveRecipe(input.recipe, palette.palette, source.blob.sha256);
    const [[override], [segmentation]] = await Promise.all([
      db.select().from(photoMaskOverrides).where(and(
        eq(photoMaskOverrides.creatorId, actor.creatorId),
        eq(photoMaskOverrides.assetId, input.assetId),
        ...(input.maskOverrideId ? [eq(photoMaskOverrides.id, input.maskOverrideId)] : []),
      )).orderBy(desc(photoMaskOverrides.updatedAt)).limit(1),
      db.select().from(photoSegmentations).where(and(
        eq(photoSegmentations.sourceSha256, source.blob.sha256),
        eq(photoSegmentations.modelProfile, recipe.model_profile),
        eq(photoSegmentations.segmentationProvider, recipe.segmentation_provider),
        eq(photoSegmentations.requestedCutProfile, recipe.cut_profile),
      )).limit(1),
    ]);
    if (input.maskOverrideId && !override) throw new NotFoundError("Mask override not found");
    await enforceAdmission(actor.creatorId);
    const treatId = randomUUID();
    const chained = !segmentation && !override && recipe.cut_profile !== "frame";
    const treatRow: typeof photoTreatmentJobs.$inferInsert = {
      id: treatId,
      creatorId: actor.creatorId,
      assetId: input.assetId,
      sourceSha256: source.blob.sha256,
      paletteId: palette.id,
      segmentationId: segmentation?.id ?? null,
      maskOverrideId: override?.id ?? null,
      chainTreatJobId: null,
      op: "treat",
      status: "queued",
      requestPayload: { recipe },
      createdByUserId: userId,
    };
    if (!chained) {
      const job = await insertAndSend(boss, [treatRow], JOB_QUEUES.PHOTO_TREAT, treatRow);
      return ok(serializePhotoJob(job));
    }
    const segmentRow: typeof photoTreatmentJobs.$inferInsert = {
      id: randomUUID(),
      creatorId: actor.creatorId,
      assetId: input.assetId,
      sourceSha256: source.blob.sha256,
      paletteId: palette.id,
      chainTreatJobId: treatId,
      op: "segment",
      status: "queued",
      requestPayload: {
        assetId: input.assetId,
        modelProfile: recipe.model_profile,
        segmentationProvider: recipe.segmentation_provider,
        cutProfile: recipe.cut_profile,
        canonical: true,
        chainTreatJobId: treatId,
      },
      createdByUserId: userId,
    };
    const segment = await insertAndSend(
      boss, [segmentRow, treatRow], JOB_QUEUES.PHOTO_SEGMENT, segmentRow, treatId,
    );
    const [treat] = await db.select().from(photoTreatmentJobs).where(eq(photoTreatmentJobs.id, treatId));
    if (!treat) throw new AppError("ENQUEUE_FAILED", "Chained treatment row was not created", 503);
    void segment;
    return ok(serializePhotoJob(treat));
  } catch (error) {
    return err(asError(error));
  }
};

/** List bounded creator jobs using offset pagination and optional asset/status/op filters. */
export const listPhotoTreatmentJobs = async (
  creatorId: string,
  query: ListQuery,
): Promise<Result<PhotoTreatmentJobResponse[]>> => {
  const conditions = [eq(photoTreatmentJobs.creatorId, creatorId)];
  if (query.assetId) conditions.push(eq(photoTreatmentJobs.assetId, query.assetId));
  if (query.status) conditions.push(eq(photoTreatmentJobs.status, query.status));
  if (query.op) conditions.push(eq(photoTreatmentJobs.op, query.op));
  const rows = await db.select().from(photoTreatmentJobs).where(and(...conditions))
    .orderBy(desc(photoTreatmentJobs.createdAt)).limit(query.limit).offset(query.offset);
  return ok(rows.map(serializePhotoJob));
};

/** Read one creator job; foreign jobs are indistinguishable from missing jobs. */
export const getPhotoTreatmentJob = async (
  creatorId: string,
  jobId: string,
): Promise<Result<PhotoTreatmentJobResponse>> => {
  const [row] = await db.select().from(photoTreatmentJobs).where(and(
    eq(photoTreatmentJobs.id, jobId), eq(photoTreatmentJobs.creatorId, creatorId),
  )).limit(1);
  return row ? ok(serializePhotoJob(row)) : err(new NotFoundError("Photo-treatment job not found"));
};

/** Read one stored artifact declaration after applying the same tenant guard as job reads. */
export const getPhotoTreatmentArtifact = async (
  creatorId: string,
  jobId: string,
  artifactIndex: number,
): Promise<Result<{ job: JobRow; artifact: JobRow["artifacts"][number] }>> => {
  const [row] = await db.select().from(photoTreatmentJobs).where(and(
    eq(photoTreatmentJobs.id, jobId), eq(photoTreatmentJobs.creatorId, creatorId),
  )).limit(1);
  const artifact = row?.artifacts[artifactIndex];
  if (!row || !artifact) return err(new NotFoundError("Photo-treatment artifact not found"));
  return ok({ job: row, artifact });
};

/** Return the current tenant override, canonical cache metadata, latest candidates, and working frame. */
export const getPhotoMaskState = async (
  actor: LibraryActor,
  assetId: string,
): Promise<Result<z.infer<typeof PhotoMaskStateResponseSchema>>> => {
  try {
    const source = await findSourceAsset(actor, assetId);
    const [[override], [segmentation], [candidateJob], [frameJob]] = await Promise.all([
      db.select().from(photoMaskOverrides).where(and(
        eq(photoMaskOverrides.creatorId, actor.creatorId), eq(photoMaskOverrides.assetId, assetId),
      )).limit(1),
      db.select().from(photoSegmentations)
        .where(eq(photoSegmentations.sourceSha256, source.blob.sha256))
        .orderBy(desc(photoSegmentations.createdAt)).limit(1),
      db.select({
        candidates: photoTreatmentJobs.candidates,
        requestPayload: photoTreatmentJobs.requestPayload,
      }).from(photoTreatmentJobs).where(and(
        eq(photoTreatmentJobs.creatorId, actor.creatorId),
        eq(photoTreatmentJobs.assetId, assetId),
        sql`${photoTreatmentJobs.candidates} is not null`,
      )).orderBy(desc(photoTreatmentJobs.createdAt)).limit(1),
      db.select({
        requestPayload: photoTreatmentJobs.requestPayload,
      }).from(photoTreatmentJobs).where(and(
        eq(photoTreatmentJobs.creatorId, actor.creatorId),
        eq(photoTreatmentJobs.assetId, assetId),
        eq(photoTreatmentJobs.status, "completed"),
        sql`${photoTreatmentJobs.requestPayload} ? 'workingFrame'`,
      )).orderBy(desc(photoTreatmentJobs.createdAt)).limit(1),
    ]);
    const workingFrame = resolvePhotoWorkingFrame(
      frameJob?.requestPayload ?? candidateJob?.requestPayload,
      { width: source.blob.width, height: source.blob.height },
    );
    return ok(PhotoMaskStateResponseSchema.parse({
      override: override ? {
        id: override.id,
        maskKey: override.maskKey,
        maskSha256: override.maskSha256,
        origin: override.origin,
        prompts: override.prompts,
        updatedAt: toISO(override.updatedAt),
      } : null,
      segmentation: segmentation ? {
        id: segmentation.id,
        modelProfile: segmentation.modelProfile,
        segmentationProvider: segmentation.segmentationProvider,
        requestedCutProfile: segmentation.requestedCutProfile,
        resolvedCutProfile: segmentation.resolvedCutProfile,
        activeMaskKey: segmentation.activeMaskKey,
        createdAt: toISO(segmentation.createdAt),
      } : null,
      candidates: candidateJob?.candidates ?? [],
      workingFrame,
    }));
  } catch (error) {
    return err(asError(error));
  }
};

const streamBytes = (bytes: Uint8Array): ReadableStream<Uint8Array> => new ReadableStream({
  start(controller) {
    controller.enqueue(bytes);
    controller.close();
  },
});

/** Validate and persist a PNG mask override, then upsert its tenant-scoped metadata. */
export const putPhotoMaskOverride = async (
  actor: LibraryActor,
  userId: string,
  assetId: string,
  bytes: Uint8Array,
): Promise<Result<{ id: string; maskKey: string; maskSha256: string }>> => {
  try {
    const source = await findSourceAsset(actor, assetId);
    if (bytes.byteLength > MAX_MASK_OVERRIDE_BYTES || detectImage(bytes)?.type !== "png") {
      throw new ValidationError("Mask override must be a PNG no larger than 16 MiB");
    }
    const key = photoMaskOverrideKey(actor.creatorId, assetId);
    const maskSha256 = createHash("sha256").update(bytes).digest("hex");
    const row = await db.transaction(async (tx) => {
      // Human uploads and prompted completions share this per-asset lock so a
      // late worker response cannot overwrite a newer human mask object.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${actor.creatorId}), hashtext(${assetId}))`);
      const uploaded = await storage.upload(key, streamBytes(bytes), {
        contentType: "image/png", contentLength: bytes.byteLength,
      });
      if (!uploaded.ok) throw uploaded.error;
      const [saved] = await tx.insert(photoMaskOverrides).values({
        id: randomUUID(),
        creatorId: actor.creatorId,
        assetId,
        sourceSha256: source.blob.sha256,
        maskKey: key,
        maskSha256,
        origin: "upload",
        prompts: null,
        updatedByUserId: userId,
      }).onConflictDoUpdate({
        target: [photoMaskOverrides.creatorId, photoMaskOverrides.assetId],
        set: { maskKey: key, maskSha256, origin: "upload", prompts: null, updatedByUserId: userId, updatedAt: new Date() },
      }).returning();
      if (!saved) throw new AppError("PHOTO_TREATMENT_ERROR", "Mask override could not be saved", 500);
      return saved;
    });
    return ok({ id: row.id, maskKey: row.maskKey, maskSha256: row.maskSha256 });
  } catch (error) {
    return err(asError(error));
  }
};

/** Delete a tenant mask override and its object; missing rows remain a 404. */
export const deletePhotoMaskOverride = async (
  actor: LibraryActor,
  assetId: string,
): Promise<Result<void>> => {
  try {
    await findSourceAsset(actor, assetId);
    await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${actor.creatorId}), hashtext(${assetId}))`);
      const [row] = await tx.delete(photoMaskOverrides).where(and(
        eq(photoMaskOverrides.creatorId, actor.creatorId), eq(photoMaskOverrides.assetId, assetId),
      )).returning({ maskKey: photoMaskOverrides.maskKey });
      if (!row) throw new NotFoundError("Mask override not found");
      const deleted = await storage.delete(row.maskKey);
      if (!deleted.ok) throw deleted.error;
    });
    return ok(undefined);
  } catch (error) {
    return err(asError(error));
  }
};

/** Validate a candidates artifact before storing it on a tenant job row. */
export const parsePhotoCandidates = (value: unknown) => z.array(PhotoSubjectCandidateSchema).max(128).parse(value);
