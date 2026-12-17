import { createHash, randomUUID } from "node:crypto";

import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import type { Job, PgBoss } from "pg-boss";

import {
  AppError,
  BandPaletteSchema,
  LookRecipeSchema,
  NotFoundError,
  PhotoSubjectPromptsSchema,
  PhotoWorkingFrameSchema,
} from "@snc/shared";
import type {
  BandPalette,
  LookRecipe,
  PhotoTreatmentStoredArtifact,
  PhotoWorkingFrame,
} from "@snc/shared";
import { z } from "zod";

import { config } from "../../config.js";
import { db } from "../../db/connection.js";
import { contentAssets, contentBlobs } from "../../db/schema/library.schema.js";
import {
  photoMaskOverrides,
  photoSegmentations,
  photoTreatmentJobs,
} from "../../db/schema/photo-treatment.schema.js";
import { detectImage } from "../../lib/image-detect.js";
import { rootLogger } from "../../logging/logger.js";
import { storage } from "../../storage/index.js";
import {
  maxBusyReschedules,
  isTransientPhotoWorkerFailure,
  photoWorkerGate,
  runPhotoWorker,
} from "../../services/photo-treatment-bridge.js";
import type { PhotoBridgeArtifact, PhotoBridgeResult } from "../../services/photo-treatment-bridge.js";
import {
  BUSY_RESCHEDULE_DELAY_SECONDS,
} from "../../services/photo-treatment-bridge.js";
import {
  parsePhotoCandidates,
  photoMaskOverrideKey,
  sendPhotoJob,
} from "../../services/photo-treatment.js";
import type { PhotoQueuePayload } from "../../services/photo-treatment.js";
import { JOB_QUEUES } from "../queue-names.js";

const PayloadSchema = z.strictObject({
  photoJobId: z.string().uuid(),
  creatorId: z.string().min(1),
  chainTreatJobId: z.string().uuid().optional(),
  busyReschedules: z.number().int().nonnegative().default(0),
});

type JobRow = typeof photoTreatmentJobs.$inferSelect;
type PhotoJob = Job<PhotoQueuePayload>;

const CANONICAL_PALETTE: BandPalette = BandPaletteSchema.parse({
  schema: "snc.band-palette/v1",
  id: "canonical-segmentation",
  label: "Canonical segmentation",
  tokens: {
    ink: { primary: { $type: "color", $value: {
      colorSpace: "srgb", components: [0, 0, 0], hex: "#000000",
    } } },
    paper: {
      stock: { $type: "color", $value: { colorSpace: "srgb", components: [1, 1, 1], hex: "#FFFFFF" } },
      pulp: { $type: "color", $value: { colorSpace: "srgb", components: [1, 1, 1], hex: "#FFFFFF" } },
    },
  },
  swatches: [
    { id: "black", label: "Black", $type: "color", $value: { colorSpace: "srgb", components: [0, 0, 0], hex: "#000000" } },
    { id: "white", label: "White", $type: "color", $value: { colorSpace: "srgb", components: [1, 1, 1], hex: "#FFFFFF" } },
  ],
});

const streamBytes = (bytes: Uint8Array): ReadableStream<Uint8Array> => new ReadableStream({
  start(controller) {
    controller.enqueue(bytes);
    controller.close();
  },
});

const upload = async (key: string, bytes: Uint8Array, contentType: string): Promise<void> => {
  const result = await storage.upload(key, streamBytes(bytes), { contentType, contentLength: bytes.byteLength });
  if (!result.ok) throw result.error;
};

const download = async (key: string, maximum: number): Promise<Uint8Array> => {
  const result = await storage.download(key);
  if (!result.ok) throw result.error;
  if (result.value.size > maximum) {
    await result.value.stream.cancel();
    throw new AppError("IMAGE_TOO_LARGE", "Stored image exceeds its byte bound");
  }
  const reader = result.value.stream.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maximum) {
      await reader.cancel();
      throw new AppError("IMAGE_TOO_LARGE", "Stored image exceeds its byte bound");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
};

const loadJob = async (payload: PhotoQueuePayload): Promise<JobRow | undefined> => {
  const [row] = await db.select().from(photoTreatmentJobs).where(and(
    eq(photoTreatmentJobs.id, payload.photoJobId),
    eq(photoTreatmentJobs.creatorId, payload.creatorId),
  )).limit(1);
  return row;
};

const markFailed = async (
  ids: readonly string[],
  code: string,
  message: string,
): Promise<void> => {
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return;
  await db.update(photoTreatmentJobs).set({
    status: "failed",
    errorCode: code,
    errorMessage: message.slice(0, 4096),
    completedAt: new Date(),
    updatedAt: new Date(),
  }).where(and(
    inArray(photoTreatmentJobs.id, unique),
    inArray(photoTreatmentJobs.status, ["queued", "running"]),
  ));
};

const rescheduleBusy = async (
  boss: PgBoss,
  queue: typeof JOB_QUEUES.PHOTO_SEGMENT | typeof JOB_QUEUES.PHOTO_TREAT,
  payload: PhotoQueuePayload,
): Promise<void> => {
  if (payload.busyReschedules >= maxBusyReschedules(config.PHOTO_WORKER_WALL_SECONDS)) {
    await markFailed(
      [payload.photoJobId, ...(payload.chainTreatJobId ? [payload.chainTreatJobId] : [])],
      "WORKER_MUTEX_BUSY",
      "Photo worker remained busy beyond the reschedule bound",
    );
    return;
  }
  const bossJobId = await sendPhotoJob(boss, queue, {
    ...payload,
    busyReschedules: payload.busyReschedules + 1,
  }, BUSY_RESCHEDULE_DELAY_SECONDS);
  await db.update(photoTreatmentJobs).set({ bossJobId, updatedAt: new Date() })
    .where(and(eq(photoTreatmentJobs.id, payload.photoJobId), inArray(photoTreatmentJobs.status, ["queued", "running"])));
};

const sourceFor = async (job: JobRow) => {
  const [row] = await db.select({ blob: contentBlobs }).from(contentAssets)
    .innerJoin(contentBlobs, eq(contentAssets.blobSha256, contentBlobs.sha256))
    .where(and(eq(contentAssets.id, job.assetId), isNull(contentAssets.deletedAt))).limit(1);
  if (!row || row.blob.sha256 !== job.sourceSha256) throw new NotFoundError("Photo source asset not found");
  return row.blob;
};

const loadTreatmentMasks = async (job: JobRow): Promise<{
  override?: Uint8Array;
  masks?: Record<string, Uint8Array>;
  active?: { bytes: Uint8Array; sha256: string };
}> => {
  if (job.maskOverrideId) {
    const [override] = await db.select().from(photoMaskOverrides).where(and(
      eq(photoMaskOverrides.id, job.maskOverrideId), eq(photoMaskOverrides.creatorId, job.creatorId),
    )).limit(1);
    if (!override) throw new AppError("MASK_MISSING", "Treatment mask override is unavailable");
    const bytes = await download(override.maskKey, 16 * 1024 * 1024);
    return { override: bytes, active: { bytes, sha256: override.maskSha256 } };
  }
  if (!job.segmentationId) return {};
  const [segmentation] = await db.select().from(photoSegmentations).where(eq(photoSegmentations.id, job.segmentationId));
  if (!segmentation) throw new AppError("MASK_MISSING", "Cached treatment segmentation is unavailable");
  const entries = [["active-mask", segmentation.activeMaskKey], ...Object.entries(segmentation.rawMaskKeys)] as const;
  const downloaded = await Promise.all(entries.map(async ([name, key]) => [name, await download(key, 16 * 1024 * 1024)] as const));
  const masks = Object.fromEntries(downloaded);
  const active = masks["active-mask"];
  if (!active) throw new AppError("MASK_MISSING", "Cached active mask is unavailable");
  return { masks, active: { bytes: active, sha256: createHash("sha256").update(active).digest("hex") } };
};

const canonicalCachePrefix = (job: JobRow): string => {
  const payload = job.requestPayload;
  return `photo-cache/masks/${job.sourceSha256.slice(0, 2)}/${job.sourceSha256}/${String(payload.modelProfile ?? "fast-union")}/${String(payload.segmentationProvider ?? "rembg")}/${String(payload.cutProfile ?? "auto")}`;
};

const parseJson = (artifact: PhotoBridgeArtifact | undefined): unknown => {
  if (!artifact) return null;
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(artifact.bytes));
  } catch {
    throw new AppError("WORKER_PROTOCOL_INVALID", "Worker JSON artifact is invalid");
  }
};

const findArtifact = (result: PhotoBridgeResult, kind: string): PhotoBridgeArtifact | undefined =>
  result.artifacts.find((artifact) => artifact.declaration.kind === kind);

const completeCanonicalSegment = async (job: JobRow, result: PhotoBridgeResult): Promise<string> => {
  const prefix = canonicalCachePrefix(job);
  const active = findArtifact(result, "active_mask");
  if (!active) throw new AppError("MASK_MISSING", "Canonical worker response has no active mask");
  const activeMaskKey = `${prefix}/active-mask.png`;
  await upload(activeMaskKey, active.bytes, "image/png");
  const rawMaskKeys: Record<string, string> = {};
  for (const artifact of result.artifacts.filter((candidate) => candidate.declaration.kind === "raw_mask")) {
    const name = artifact.declaration.rel_path.split("/").pop();
    if (!name || !/^raw-[A-Za-z0-9_-]+\.png$/.test(name)) throw new AppError("WORKER_PROTOCOL_INVALID", "Raw mask name is invalid");
    const key = `${prefix}/${name}`;
    await upload(key, artifact.bytes, "image/png");
    rawMaskKeys[name.replace(/^raw-|\.png$/g, "")] = key;
  }
  const telemetryValue = parseJson(findArtifact(result, "telemetry"));
  const telemetry = typeof telemetryValue === "object" && telemetryValue !== null && !Array.isArray(telemetryValue)
    ? telemetryValue as Record<string, unknown>
    : {};
  const payload = job.requestPayload;
  const identity = {
    sourceSha256: job.sourceSha256,
    modelProfile: z.enum(["fast-union", "union"]).parse(payload.modelProfile ?? "fast-union"),
    segmentationProvider: z.enum(["rembg", "detector-first"]).parse(payload.segmentationProvider ?? "rembg"),
    requestedCutProfile: z.enum(["auto", "stage", "promo", "pet", "frame"]).parse(payload.cutProfile ?? "auto"),
  };
  const [segmentation] = await db.insert(photoSegmentations).values({
    id: randomUUID(),
    ...identity,
    resolvedCutProfile: z.enum(["auto", "stage", "promo", "pet", "frame"]).parse(result.report.runtime.resolved_cut_profile),
    maskSource: result.report.runtime.resolved_mask_source,
    activeMaskKey,
    rawMaskKeys,
    telemetry,
  }).onConflictDoUpdate({
    target: [
      photoSegmentations.sourceSha256,
      photoSegmentations.modelProfile,
      photoSegmentations.segmentationProvider,
      photoSegmentations.requestedCutProfile,
    ],
    set: {
      resolvedCutProfile: result.report.runtime.resolved_cut_profile as "auto" | "stage" | "promo" | "pet" | "frame",
      maskSource: result.report.runtime.resolved_mask_source,
      activeMaskKey,
      rawMaskKeys,
      telemetry,
      updatedAt: new Date(),
    },
  }).returning();
  if (!segmentation) throw new AppError("WORKER_PROTOCOL_INVALID", "Segmentation cache could not be persisted");
  return segmentation.id;
};

/** Extract post-EXIF working-frame dimensions from a worker report's active mask or cutout artifact. */
export const extractWorkerWorkingFrame = (
  result: Pick<PhotoBridgeResult, "artifacts">,
): PhotoWorkingFrame | undefined => {
  const declaration =
    result.artifacts.find((item) => item.declaration.kind === "active_mask")?.declaration
    ?? result.artifacts.find((item) => item.declaration.kind === "subject_cutout")?.declaration;
  if (!declaration?.width || !declaration?.height) return undefined;
  const parsed = PhotoWorkingFrameSchema.safeParse({
    width: declaration.width,
    height: declaration.height,
  });
  return parsed.success ? parsed.data : undefined;
};

const completePromptedSegment = async (job: JobRow, result: PhotoBridgeResult): Promise<void> => {
  const active = findArtifact(result, "active_mask");
  if (!active) throw new AppError("MASK_MISSING", "Prompted worker response has no active mask");
  const key = photoMaskOverrideKey(job.creatorId, job.assetId);
  const prompts = PhotoSubjectPromptsSchema.nullable().parse(job.requestPayload.prompts ?? null);
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${job.creatorId}), hashtext(${job.assetId}))`);
    const [existing] = await tx.select().from(photoMaskOverrides).where(and(
      eq(photoMaskOverrides.creatorId, job.creatorId), eq(photoMaskOverrides.assetId, job.assetId),
    )).limit(1);
    if (existing && existing.updatedAt > job.createdAt) return;
    await upload(key, active.bytes, "image/png");
    const [saved] = await tx.insert(photoMaskOverrides).values({
      id: randomUUID(),
      creatorId: job.creatorId,
      assetId: job.assetId,
      sourceSha256: job.sourceSha256,
      maskKey: key,
      maskSha256: active.declaration.sha256,
      origin: "prompts",
      prompts,
    }).onConflictDoUpdate({
      target: [photoMaskOverrides.creatorId, photoMaskOverrides.assetId],
      set: {
        maskKey: key,
        maskSha256: active.declaration.sha256,
        origin: "prompts",
        prompts,
        updatedAt: new Date(),
      },
      setWhere: sql`${photoMaskOverrides.updatedAt} <= ${job.createdAt.toISOString()}`,
    }).returning({ id: photoMaskOverrides.id });
    if (saved) {
      await tx.update(photoTreatmentJobs).set({ maskOverrideId: saved.id, updatedAt: new Date() })
        .where(eq(photoTreatmentJobs.id, job.id));
    }
  });
};

const safeSvgName = (relative: string): string => {
  const name = relative.split("/").pop() ?? "cutpath.svg";
  const safe = name.replace(/[^A-Za-z0-9_.-]/g, "-").slice(0, 120);
  if (!safe.toLowerCase().endsWith(".svg")) throw new AppError("WORKER_PROTOCOL_INVALID", "SVG artifact name is invalid");
  return safe;
};

const completeTreatment = async (job: JobRow, result: PhotoBridgeResult, activeMask?: Uint8Array): Promise<void> => {
  const recipe = LookRecipeSchema.parse(job.requestPayload.recipe);
  const stored: PhotoTreatmentStoredArtifact[] = [];
  const cutout = findArtifact(result, "subject_cutout");
  if (!cutout) throw new AppError("WORKER_PROTOCOL_INVALID", "Treatment response has no subject cutout");
  const cutoutKey = `creators/${job.creatorId}/press/treatments/${job.id}/subject-cutout.png`;
  await upload(cutoutKey, cutout.bytes, "image/png");
  stored.push({
    kind: "subject_cutout", key: cutoutKey, fileName: "subject-cutout.png", contentType: "image/png",
    sha256: cutout.declaration.sha256, bytes: cutout.bytes.byteLength,
    ...(cutout.declaration.width ? { width: cutout.declaration.width } : {}),
    ...(cutout.declaration.height ? { height: cutout.declaration.height } : {}),
  });
  if (activeMask) {
    const key = `creators/${job.creatorId}/press/treatments/${job.id}/active-mask.png`;
    await upload(key, activeMask, "image/png");
    stored.push({
      kind: "active_mask", key, fileName: "active-mask.png", contentType: "image/png",
      sha256: createHash("sha256").update(activeMask).digest("hex"), bytes: activeMask.byteLength,
    });
  }
  for (const artifact of result.artifacts.filter((candidate) => candidate.declaration.kind === "cutout_svg")) {
    const fileName = safeSvgName(artifact.declaration.rel_path);
    const key = `creators/${job.creatorId}/press/vectors/${job.id}/${fileName}`;
    await upload(key, artifact.bytes, "image/svg+xml");
    stored.push({
      kind: "cutout_svg", key, fileName, contentType: "image/svg+xml",
      sha256: artifact.declaration.sha256, bytes: artifact.bytes.byteLength,
    });
  }
  const manifestArtifact = findArtifact(result, "manifest");
  if (!manifestArtifact) throw new AppError("WORKER_PROTOCOL_INVALID", "Treatment response has no manifest");
  const workerManifest = parseJson(manifestArtifact);
  const manifest = {
    schema: "snc.photo-treatment-artifact/v1",
    jobId: job.id,
    sourceSha256: job.sourceSha256,
    recipe,
    resolvedCutProfile: result.report.runtime.resolved_cut_profile,
    resolvedMaskSource: result.report.runtime.resolved_mask_source,
    resolvedMediumEngine: result.report.runtime.resolved_medium_engine,
    trimBox: cutout.declaration.trim_box ?? null,
    resolvedMatteColor: cutout.declaration.resolved_matte_color ?? null,
    artifacts: stored,
    worker: workerManifest,
  };
  const manifestBytes = new TextEncoder().encode(JSON.stringify(manifest));
  const manifestKey = `creators/${job.creatorId}/press/treatments/${job.id}/manifest.json`;
  await upload(manifestKey, manifestBytes, "application/json");
  stored.push({
    kind: "manifest", key: manifestKey, fileName: "manifest.json", contentType: "application/json",
    sha256: createHash("sha256").update(manifestBytes).digest("hex"), bytes: manifestBytes.byteLength,
  });
  await db.update(photoTreatmentJobs).set({
    status: "completed",
    artifacts: stored,
    manifestKey,
    resolvedCutProfile: result.report.runtime.resolved_cut_profile as JobRow["resolvedCutProfile"],
    resolvedMaskSource: result.report.runtime.resolved_mask_source,
    resolvedMediumEngine: result.report.runtime.resolved_medium_engine as JobRow["resolvedMediumEngine"],
    completedAt: new Date(),
    updatedAt: new Date(),
  }).where(and(eq(photoTreatmentJobs.id, job.id), inArray(photoTreatmentJobs.status, ["queued", "running"])));
};

const execute = async (boss: PgBoss, job: JobRow, payload: PhotoQueuePayload, signal: AbortSignal): Promise<void> => {
  if (signal.aborted) throw new AppError("BRIDGE_NETWORK_ERROR", "Photo job attempt was aborted");
  const source = await sourceFor(job);
  const sourceBytes = await download(source.storageKey, 32 * 1024 * 1024);
  const detected = detectImage(sourceBytes);
  if (!detected) throw new AppError("INPUT_INVALID", "Source image is not a supported still image");
  const extension = detected.type === "jpg" ? "jpg" : detected.type;
  const sourceSha256 = createHash("sha256").update(sourceBytes).digest("hex");
  if (sourceSha256 !== job.sourceSha256) throw new AppError("BRIDGE_HASH_MISMATCH", "Source bytes no longer match their content identity");
  let bridgeResult: PhotoBridgeResult;
  let activeMask: Uint8Array | undefined;
  if (job.op === "segment") {
    const request = job.requestPayload;
    const prompted = request.prompts !== undefined && request.prompts !== null;
    const candidates = request.detectCandidates === true;
    const result = await runPhotoWorker({
      job: {
        schema: "snc.photo-job/v1",
        job_id: job.id,
        op: "segment",
        source_rel_path: `source.${extension}`,
        strict_native_engines: true,
        palette: CANONICAL_PALETTE,
        cut_profile: request.cutProfile ?? "auto",
        model_profile: prompted || candidates ? "union" : request.modelProfile ?? "fast-union",
        segmentation_provider: prompted || candidates ? "detector-first" : request.segmentationProvider ?? "rembg",
        alpha_thresh: 56,
        max_px: 1800,
        ...(candidates ? { detect_candidates: true, include_instruments: request.includeInstruments === true } : {}),
        ...(prompted ? { prompts: request.prompts } : {}),
      },
      source: sourceBytes,
      sourceExtension: `.${extension}`,
      signal,
    }, config);
    bridgeResult = result;
    if (result.report.status === "failure") {
      const code = result.report.failure?.code ?? "WORKER_FAILED";
      throw new AppError(code, result.report.failure?.message ?? "Photo worker failed");
    }
    if (result.report.source_sha256 !== sourceSha256) throw new AppError("BRIDGE_HASH_MISMATCH", "Worker source identity mismatch");
    if (signal.aborted) throw new AppError("BRIDGE_NETWORK_ERROR", "Photo job attempt was aborted");
    if (candidates) {
      let candidatesValue: ReturnType<typeof parsePhotoCandidates>;
      try {
        candidatesValue = parsePhotoCandidates(parseJson(findArtifact(result, "candidates")) ?? []);
      } catch (error) {
        if (error instanceof AppError) throw error;
        throw new AppError("WORKER_PROTOCOL_INVALID", "Worker candidates artifact is invalid");
      }
      const workingFrame = extractWorkerWorkingFrame(result);
      await db.update(photoTreatmentJobs).set({
        candidates: candidatesValue,
        ...(workingFrame ? { requestPayload: { ...job.requestPayload, workingFrame } } : {}),
      }).where(eq(photoTreatmentJobs.id, job.id));
    } else if (prompted) {
      const workingFrame = extractWorkerWorkingFrame(result);
      await completePromptedSegment(job, result);
      if (workingFrame) {
        await db.update(photoTreatmentJobs).set({
          requestPayload: { ...job.requestPayload, workingFrame },
        }).where(eq(photoTreatmentJobs.id, job.id));
      }
    } else {
      const workingFrame = extractWorkerWorkingFrame(result);
      const segmentationId = await completeCanonicalSegment(job, result);
      await db.update(photoTreatmentJobs).set({
        segmentationId,
        ...(workingFrame ? { requestPayload: { ...job.requestPayload, workingFrame } } : {}),
      }).where(eq(photoTreatmentJobs.id, job.id));
      if (payload.chainTreatJobId) {
        await db.update(photoTreatmentJobs).set({ segmentationId, updatedAt: new Date() })
          .where(and(eq(photoTreatmentJobs.id, payload.chainTreatJobId), inArray(photoTreatmentJobs.status, ["queued", "running"])));
        try {
          const bossJobId = await sendPhotoJob(boss, JOB_QUEUES.PHOTO_TREAT, {
            photoJobId: payload.chainTreatJobId,
            creatorId: job.creatorId,
            busyReschedules: 0,
          });
          await db.update(photoTreatmentJobs).set({ bossJobId }).where(eq(photoTreatmentJobs.id, payload.chainTreatJobId));
        } catch (error) {
          await markFailed([job.id, payload.chainTreatJobId], "ENQUEUE_FAILED", "Chained treatment could not be enqueued");
          throw error;
        }
      }
    }
  } else {
    const masks = await loadTreatmentMasks(job);
    activeMask = masks.active?.bytes;
    const recipe = LookRecipeSchema.parse(job.requestPayload.recipe);
    bridgeResult = await runPhotoWorker({
      job: {
        schema: "snc.photo-job/v1",
        job_id: job.id,
        op: "treat",
        source_rel_path: `source.${extension}`,
        strict_native_engines: true,
        recipe,
        ...(masks.masks ? { masks_rel_dir: "masks" } : {}),
        ...(masks.override ? { mask_override_rel_path: "mask-override.png" } : {}),
      },
      source: sourceBytes,
      sourceExtension: `.${extension}`,
      ...(masks.override ? { maskOverride: masks.override } : {}),
      ...(masks.masks ? { masks: masks.masks } : {}),
      signal,
    }, config);
    if (bridgeResult.report.status === "failure") {
      const code = bridgeResult.report.failure?.code ?? "WORKER_FAILED";
      throw new AppError(code, bridgeResult.report.failure?.message ?? "Photo worker failed");
    }
    if (bridgeResult.report.source_sha256 !== sourceSha256) throw new AppError("BRIDGE_HASH_MISMATCH", "Worker source identity mismatch");
    if (signal.aborted) throw new AppError("BRIDGE_NETWORK_ERROR", "Photo job attempt was aborted");
  }
  if (signal.aborted) throw new AppError("BRIDGE_NETWORK_ERROR", "Photo job attempt was aborted");
  if (job.op === "treat") {
    await completeTreatment(job, bridgeResult, activeMask);
    return;
  }
  await db.update(photoTreatmentJobs).set({
    status: "completed",
    resolvedCutProfile: bridgeResult.report.runtime.resolved_cut_profile as JobRow["resolvedCutProfile"],
    resolvedMaskSource: bridgeResult.report.runtime.resolved_mask_source,
    completedAt: new Date(),
    updatedAt: new Date(),
  }).where(and(eq(photoTreatmentJobs.id, job.id), inArray(photoTreatmentJobs.status, ["queued", "running"])));
};

const handle = async (
  boss: PgBoss,
  queue: typeof JOB_QUEUES.PHOTO_SEGMENT | typeof JOB_QUEUES.PHOTO_TREAT,
  queueJob: PhotoJob,
): Promise<void> => {
  const payload = PayloadSchema.parse(queueJob.data);
  const row = await loadJob(payload);
  if (!row || row.status === "completed" || row.status === "failed") return;
  if (!photoWorkerGate.tryAcquire()) {
    await rescheduleBusy(boss, queue, payload);
    return;
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), (config.PHOTO_WORKER_WALL_SECONDS + 30) * 1000);
  try {
    await db.update(photoTreatmentJobs).set({ status: "running", errorCode: null, errorMessage: null, updatedAt: new Date() })
      .where(and(eq(photoTreatmentJobs.id, row.id), inArray(photoTreatmentJobs.status, ["queued", "running"])));
    const attemptSignal = queueJob.signal
      ? AbortSignal.any([controller.signal, queueJob.signal])
      : controller.signal;
    await execute(boss, row, payload, attemptSignal);
  } catch (error) {
    const code = error instanceof AppError ? error.code : "WORKER_FAILED";
    if (code === "WORKER_MUTEX_BUSY") {
      await rescheduleBusy(boss, queue, payload);
      return;
    }
    if (isTransientPhotoWorkerFailure(code)) {
      rootLogger.error(
        {
          photoJobId: row.id,
          queue,
          error: error instanceof Error ? error.message : String(error),
          cause: error instanceof Error && error.cause instanceof Error ? error.cause.message : undefined,
        },
        "Photo-treatment attempt will be retried",
      );
      throw error;
    }
    await markFailed(
      [row.id, ...(payload.chainTreatJobId ? [payload.chainTreatJobId] : [])],
      code,
      error instanceof Error ? error.message : String(error),
    );
  } finally {
    clearTimeout(timeout);
    photoWorkerGate.release();
  }
};

/** Execute one canonical, candidate, or prompted segmentation queue job. */
export const handlePhotoSegment = async ([job]: [PhotoJob], boss: PgBoss): Promise<void> => {
  await handle(boss, JOB_QUEUES.PHOTO_SEGMENT, job);
};

/** Execute one treatment queue job and persist its composable artifact bundle. */
export const handlePhotoTreat = async ([job]: [PhotoJob], boss: PgBoss): Promise<void> => {
  await handle(boss, JOB_QUEUES.PHOTO_TREAT, job);
};

/** Recover terminal database state after pg-boss retries or expiration are exhausted. */
export const handlePhotoDeadLetter = async ([job]: [PhotoJob]): Promise<void> => {
  const parsed = PayloadSchema.safeParse(job.data);
  if (!parsed.success) {
    rootLogger.error({ bossJobId: job.id }, "Photo dead-letter payload is invalid");
    return;
  }
  await markFailed(
    [parsed.data.photoJobId, ...(parsed.data.chainTreatJobId ? [parsed.data.chainTreatJobId] : [])],
    "JOB_EXPIRED_OR_EXHAUSTED",
    "Photo-treatment job expired or exhausted its retries",
  );
};
