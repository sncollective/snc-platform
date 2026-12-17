import type {
  BandPalette,
  CreatorBandPaletteResponse,
  LookRecipeInput,
  PhotoMaskStateResponse,
  PhotoSubjectPrompts,
  PhotoTreatmentArtifactManifest,
  PhotoTreatmentJobResponse,
  PhotoTreatmentJobStatus,
  PhotoTreatmentStoredArtifact,
  PhotoWorkingFrame,
} from "@snc/shared";
import {
  PhotoTreatmentArtifactManifestSchema,
  STARTER_BAND_PALETTE,
  isOwnedPressKey,
} from "@snc/shared";

import { ApiServerError } from "./errors.js";
import { apiGet, apiMutate, throwIfNotOk } from "./fetch-utils.js";

// ── Constants ──

/** Maximum pixel dimension used by worker Stage-1 segment/candidate jobs after EXIF transpose. */
export const WORKER_SEGMENT_MAX_PX = 1800;

/** Maximum PNG mask override size accepted by the API (16 MiB). */
export const MAX_MASK_UPLOAD_BYTES = 16 * 1024 * 1024;

export interface PercentRect {
  readonly leftPct: number;
  readonly topPct: number;
  readonly widthPct: number;
  readonly heightPct: number;
}

// ── Coordinate Helpers ──

/**
 * Derive the worker's post-EXIF working frame (`max_px = 1800`) from a browser-loaded
 * `<img>`'s already-EXIF-transposed natural dimensions when no candidate job frame exists yet.
 */
export function deriveBrowserWorkingFrame(
  naturalWidth: number,
  naturalHeight: number,
): PhotoWorkingFrame | null {
  if (!Number.isFinite(naturalWidth) || !Number.isFinite(naturalHeight) || naturalWidth <= 0 || naturalHeight <= 0) {
    return null;
  }
  const scale = Math.min(1, WORKER_SEGMENT_MAX_PX / Math.max(naturalWidth, naturalHeight));
  return {
    width: Math.max(1, Math.round(naturalWidth * scale)),
    height: Math.max(1, Math.round(naturalHeight * scale)),
  };
}

/** Map a working-frame `[x0, y0, x1, y1]` box to percentage offsets for overlay rendering. */
export function workingBoxToPercentRect(
  bbox: readonly [number, number, number, number],
  frame: PhotoWorkingFrame,
): PercentRect {
  const [x0, y0, x1, y1] = bbox;
  const clamp = (value: number): number => Math.max(0, Math.min(100, value));
  const leftPct = clamp((x0 / frame.width) * 100);
  const topPct = clamp((y0 / frame.height) * 100);
  const rightPct = clamp((x1 / frame.width) * 100);
  const bottomPct = clamp((y1 / frame.height) * 100);
  return {
    leftPct,
    topPct,
    widthPct: Math.max(0, rightPct - leftPct),
    heightPct: Math.max(0, bottomPct - topPct),
  };
}

/** Convert a pointer fraction `(relX, relY)` in `[0, 1]` into worker working-frame pixel coordinates. */
export function clientPointerToWorkingFrame(
  relX: number,
  relY: number,
  frame: PhotoWorkingFrame,
): readonly [number, number] {
  const clampedX = Math.max(0, Math.min(1, relX));
  const clampedY = Math.max(0, Math.min(1, relY));
  return [
    Math.round(clampedX * frame.width * 10) / 10,
    Math.round(clampedY * frame.height * 10) / 10,
  ];
}

// ── URL Builders ──

/** Build the authenticated artifact stream URL for a treatment job artifact. */
export function photoTreatmentArtifactUrl(
  creatorId: string,
  jobId: string,
  artifactIndex: number,
): string {
  return `/api/creators/${encodeURIComponent(creatorId)}/photo-treatments/jobs/${encodeURIComponent(jobId)}/artifacts/${artifactIndex}`;
}

/** Build the authenticated inline/downloadable active mask PNG URL for an asset. */
export function photoAssetMaskDownloadUrl(
  creatorId: string,
  assetId: string,
  cacheBuster?: string,
): string {
  const base = `/api/creators/${encodeURIComponent(creatorId)}/photo-treatments/assets/${encodeURIComponent(assetId)}/mask/download`;
  return cacheBuster ? `${base}?v=${encodeURIComponent(cacheBuster)}` : base;
}

/** Return whether an artifact is a raster layer eligible to preview as an `<img>` (never SVG/JSON). */
export function isPreviewableRasterArtifact(artifact: PhotoTreatmentStoredArtifact): boolean {
  return artifact.contentType === "image/png" && artifact.kind !== "cutout_svg" && artifact.kind !== "manifest";
}

/** Return whether an artifact is an attachable creator-owned press raster layer. */
export function isAttachablePressArtifact(
  artifact: PhotoTreatmentStoredArtifact,
  canonicalCreatorId: string,
): boolean {
  return (
    artifact.contentType === "image/png"
    && artifact.kind !== "active_mask"
    && artifact.kind !== "cutout_svg"
    && artifact.kind !== "manifest"
    && isOwnedPressKey(artifact.key, canonicalCreatorId)
  );
}

// ── Error Formatting ──

/** Map known photo-treatment API and worker error codes to actionable creator-facing guidance. */
export function formatPhotoTreatmentError(error: unknown): {
  readonly code: string | null;
  readonly status: number | null;
  readonly message: string;
} {
  if (error instanceof ApiServerError) {
    const code = error.code ?? null;
    if (error.statusCode === 503 || code === "PHOTO_TREATMENT_NOT_CONFIGURED") {
      return {
        code,
        status: error.statusCode,
        message: "Photo treatment worker is not configured or temporarily unavailable. Try again once the worker service is online.",
      };
    }
    if (error.statusCode === 429 || code === "PHOTO_TREATMENT_IN_FLIGHT_LIMIT") {
      return {
        code,
        status: error.statusCode,
        message: "Too many photo-treatment jobs are running or queued right now (maximum 3 in flight). Wait for an active job to finish and retry.",
      };
    }
    if (error.statusCode === 404 && error.message.toLowerCase().includes("mask override")) {
      return {
        code: "STALE_MASK_OVERRIDE",
        status: 404,
        message: "Your saved cutout mask was updated or cleared elsewhere. Mask state has been refreshed — submit again to use the current mask.",
      };
    }
    return {
      code,
      status: error.statusCode,
      message: mapWorkerCodeMessage(code, error.message),
    };
  }
  if (error instanceof Error) {
    return { code: null, status: null, message: error.message };
  }
  return { code: null, status: null, message: "Photo treatment request failed" };
}

/** Map worker failure codes on failed jobs into specific guidance. */
export function mapWorkerCodeMessage(code: string | null, fallback: string | null): string {
  switch (code) {
    case "MASK_MISSING":
      return "No subject mask could be produced for this photo. Try Detect subjects or upload an edited PNG mask.";
    case "PROFILE_MODEL_UNAVAILABLE":
      return "The selected segmentation model or interactive detector is unavailable on the current worker profile.";
    case "WORKER_MUTEX_BUSY":
      return "The photo worker was busy for too long while processing other jobs. Try submitting again.";
    case "MASK_NEAR_EMPTY":
      return "The resulting cutout selected less than 1% of the image. Adjust the cutout or choose the full-frame cut profile.";
    case "PHOTO_TREATMENT_NOT_CONFIGURED":
      return "Photo treatment worker is not configured on this environment.";
    default:
      return fallback || "Photo treatment job failed.";
  }
}

// ── API Calls ──

export async function fetchCreatorBandPalettes(
  creatorId: string,
  signal?: AbortSignal,
): Promise<CreatorBandPaletteResponse[]> {
  return apiGet<CreatorBandPaletteResponse[]>(
    `/api/creators/${encodeURIComponent(creatorId)}/photo-treatments/palettes`,
    { limit: 50 },
    signal,
  );
}

export async function createStarterBandPalette(
  creatorId: string,
  palette: BandPalette = STARTER_BAND_PALETTE,
): Promise<CreatorBandPaletteResponse> {
  return apiMutate<CreatorBandPaletteResponse>(
    `/api/creators/${encodeURIComponent(creatorId)}/photo-treatments/palettes`,
    {
      method: "POST",
      body: {
        slug: palette.id,
        label: palette.label,
        palette,
        isDefault: true,
      },
    },
  );
}

export async function fetchPhotoMaskState(
  creatorId: string,
  assetId: string,
  signal?: AbortSignal,
): Promise<PhotoMaskStateResponse> {
  return apiGet<PhotoMaskStateResponse>(
    `/api/creators/${encodeURIComponent(creatorId)}/photo-treatments/assets/${encodeURIComponent(assetId)}/mask`,
    undefined,
    signal,
  );
}

export async function dispatchPhotoCandidates(
  creatorId: string,
  assetId: string,
  includeInstruments: boolean,
): Promise<PhotoTreatmentJobResponse> {
  return apiMutate<PhotoTreatmentJobResponse>(
    `/api/creators/${encodeURIComponent(creatorId)}/photo-treatments/assets/${encodeURIComponent(assetId)}/candidates`,
    {
      method: "POST",
      body: { includeInstruments },
    },
  );
}

export async function dispatchPhotoPrompts(
  creatorId: string,
  assetId: string,
  prompts: PhotoSubjectPrompts,
): Promise<PhotoTreatmentJobResponse> {
  return apiMutate<PhotoTreatmentJobResponse>(
    `/api/creators/${encodeURIComponent(creatorId)}/photo-treatments/assets/${encodeURIComponent(assetId)}/prompts`,
    {
      method: "POST",
      body: { prompts },
    },
  );
}

export async function uploadPhotoMaskOverride(
  creatorId: string,
  assetId: string,
  file: File,
): Promise<{ id: string; maskKey: string; maskSha256: string }> {
  const form = new FormData();
  form.append("file", file);
  const response = await fetch(
    `/api/creators/${encodeURIComponent(creatorId)}/photo-treatments/assets/${encodeURIComponent(assetId)}/mask`,
    {
      method: "PUT",
      credentials: "include",
      body: form,
    },
  );
  await throwIfNotOk(response);
  return (await response.json()) as { id: string; maskKey: string; maskSha256: string };
}

export async function deletePhotoMaskOverride(
  creatorId: string,
  assetId: string,
): Promise<void> {
  const response = await fetch(
    `/api/creators/${encodeURIComponent(creatorId)}/photo-treatments/assets/${encodeURIComponent(assetId)}/mask`,
    {
      method: "DELETE",
      credentials: "include",
    },
  );
  await throwIfNotOk(response);
}

export async function dispatchPhotoTreatmentJob(
  creatorId: string,
  input: {
    readonly assetId: string;
    readonly paletteId: string;
    readonly recipe: LookRecipeInput;
    readonly maskOverrideId?: string | undefined;
  },
): Promise<PhotoTreatmentJobResponse> {
  return apiMutate<PhotoTreatmentJobResponse>(
    `/api/creators/${encodeURIComponent(creatorId)}/photo-treatments/jobs`,
    {
      method: "POST",
      body: {
        assetId: input.assetId,
        paletteId: input.paletteId,
        recipe: input.recipe,
        ...(input.maskOverrideId ? { maskOverrideId: input.maskOverrideId } : {}),
      },
    },
  );
}

export async function fetchPhotoTreatmentJobs(
  creatorId: string,
  query: {
    readonly assetId?: string;
    readonly status?: PhotoTreatmentJobStatus;
    readonly op?: "segment" | "treat";
    readonly limit?: number;
    readonly offset?: number;
  } = {},
  signal?: AbortSignal,
): Promise<PhotoTreatmentJobResponse[]> {
  return apiGet<PhotoTreatmentJobResponse[]>(
    `/api/creators/${encodeURIComponent(creatorId)}/photo-treatments/jobs`,
    {
      limit: query.limit,
      offset: query.offset,
      assetId: query.assetId,
      status: query.status,
      op: query.op,
    },
    signal,
  );
}

export async function fetchPhotoTreatmentManifest(
  creatorId: string,
  jobId: string,
  artifactIndex: number,
  signal?: AbortSignal,
): Promise<PhotoTreatmentArtifactManifest> {
  const raw = await apiGet<unknown>(
    photoTreatmentArtifactUrl(creatorId, jobId, artifactIndex),
    undefined,
    signal,
  );
  return PhotoTreatmentArtifactManifestSchema.parse(raw);
}
