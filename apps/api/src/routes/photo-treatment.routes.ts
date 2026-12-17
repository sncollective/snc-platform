import { Hono } from "hono";
import type { Context } from "hono";
import { describeRoute, resolver } from "hono-openapi";
import { z } from "zod";

import {
  AppError,
  CreateBandPaletteRequestSchema,
  CreatePhotoTreatmentJobRequestSchema,
  CreatorBandPaletteResponseSchema,
  NotFoundError,
  PhotoCandidateRequestSchema,
  PhotoMaskStateResponseSchema,
  PhotoPromptRequestSchema,
  PhotoPaletteListQuerySchema,
  PhotoSegmentRequestSchema,
  PhotoTreatmentJobResponseSchema,
  PhotoTreatmentListQuerySchema,
  ValidationError,
  isOwnedPressVectorKey,
} from "@snc/shared";

import { ERROR_400, ERROR_401, ERROR_403, ERROR_404 } from "../lib/openapi-errors.js";
import { findCreatorProfile } from "../lib/creator-helpers.js";
import { validator } from "../lib/validator.js";
import { getBoss } from "../jobs/boss.js";
import type { AuthEnv } from "../middleware/auth-env.js";
import { rateLimiter } from "../middleware/rate-limit.js";
import { requireAuth } from "../middleware/require-auth.js";
import {
  createCreatorBandPalette,
  createPhotoCandidateJob,
  createPhotoPromptJob,
  createPhotoSegmentJob,
  createPhotoTreatmentJob,
  deleteCreatorBandPalette,
  deletePhotoMaskOverride,
  getPhotoMaskState,
  getPhotoTreatmentArtifact,
  getPhotoTreatmentJob,
  listCreatorBandPalettes,
  listPhotoTreatmentJobs,
  putPhotoMaskOverride,
  updateCreatorBandPalette,
} from "../services/photo-treatment.js";
import { checkCreatorPermission, requireCreatorPermission } from "../services/creator-team.js";
import type { LibraryActor } from "../services/library.js";
import { storage } from "../storage/index.js";
import { CreatorIdParam } from "./route-params.js";

const AssetParams = CreatorIdParam.extend({ assetId: z.string().uuid() });
const PaletteParams = CreatorIdParam.extend({ paletteId: z.string().uuid() });
const JobParams = CreatorIdParam.extend({ jobId: z.string().uuid() });
const ArtifactParams = JobParams.extend({ artifactIndex: z.string().regex(/^\d+$/) });
const dispatchLimiter = rateLimiter({ windowMs: 60_000, max: 12 });

const rolesFor = (c: Context<AuthEnv>): string[] => c.get("roles") ?? [];

const actorFor = (c: Context<AuthEnv>, creatorId: string): LibraryActor => ({
  creatorId,
  isAdmin: rolesFor(c).includes("admin"),
});

const manage = async (c: Context<AuthEnv>) => {
  const profile = await findCreatorProfile(c.req.param("creatorId") ?? "");
  if (!profile) throw new NotFoundError("Creator not found");
  await requireCreatorPermission(c.get("user").id, profile.id, "editProfile", rolesFor(c));
  return { profile, actor: actorFor(c, profile.id) };
};

const read = async (c: Context<AuthEnv>) => {
  const profile = await findCreatorProfile(c.req.param("creatorId") ?? "");
  if (!profile) throw new NotFoundError("Creator not found");
  const allowed = await checkCreatorPermission(c.get("user").id, profile.id, "viewPrivate", rolesFor(c));
  if (!allowed) throw new NotFoundError("Creator not found");
  return { profile, actor: actorFor(c, profile.id) };
};

const boss = () => {
  const instance = getBoss();
  if (!instance) throw new AppError("PHOTO_TREATMENT_NOT_CONFIGURED", "Photo-treatment queue is unavailable", 503);
  return instance;
};

const docs = (description: string, response: z.ZodType = PhotoTreatmentJobResponseSchema) => describeRoute({
  description,
  tags: ["photo-treatment"],
  responses: {
    200: { description: "Successful response", content: { "application/json": { schema: resolver(response) } } },
    202: { description: "Job accepted", content: { "application/json": { schema: resolver(PhotoTreatmentJobResponseSchema) } } },
    400: ERROR_400,
    401: ERROR_401,
    403: ERROR_403,
    404: ERROR_404,
  },
});

const streamArtifact = async (
  c: Context<AuthEnv>,
  jobId: string,
  artifactIndex: number,
): Promise<Response> => {
  const { profile } = await read(c);
  const result = await getPhotoTreatmentArtifact(profile.id, jobId, artifactIndex);
  if (!result.ok) throw result.error;
  const { artifact } = result.value;
  const rasterPrefix = `creators/${profile.id}/press/treatments/${jobId}/`;
  const vector = isOwnedPressVectorKey(artifact.key, profile.id)
    && artifact.key.startsWith(`creators/${profile.id}/press/vectors/${jobId}/`);
  if (!vector && !artifact.key.startsWith(rasterPrefix)) throw new NotFoundError("Photo-treatment artifact not found");
  const downloaded = await storage.download(artifact.key);
  if (!downloaded.ok) throw new NotFoundError("Photo-treatment artifact not found");
  const fileName = artifact.fileName.replace(/[^A-Za-z0-9_.-]/g, "-");
  const headers: Record<string, string> = {
    "Content-Type": artifact.contentType,
    "Content-Length": String(downloaded.value.size),
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": vector ? "private, no-store" : "private, max-age=300",
  };
  if (vector) {
    headers["Content-Disposition"] = `attachment; filename="${fileName}"`;
    headers["Content-Security-Policy"] = "default-src 'none'; sandbox";
  }
  return c.body(downloaded.value.stream, 200, headers);
};

/** Creator photo-treatment palettes, masks, jobs, and attachment-safe artifacts. */
export const photoTreatmentRoutes = new Hono<AuthEnv>();

photoTreatmentRoutes.get(
  "/:creatorId/photo-treatments/palettes",
  requireAuth,
  docs("List creator band palettes", z.array(CreatorBandPaletteResponseSchema)),
  validator("param", CreatorIdParam),
  validator("query", PhotoPaletteListQuerySchema),
  async (c) => {
    const { profile } = await read(c);
    const result = await listCreatorBandPalettes(profile.id, c.req.valid("query"));
    if (!result.ok) throw result.error;
    return c.json(result.value);
  },
);

photoTreatmentRoutes.post(
  "/:creatorId/photo-treatments/palettes",
  requireAuth,
  docs("Create a creator band palette"),
  validator("param", CreatorIdParam),
  validator("json", CreateBandPaletteRequestSchema),
  async (c) => {
    const { profile } = await manage(c);
    const result = await createCreatorBandPalette(profile.id, c.req.valid("json"));
    if (!result.ok) throw result.error;
    return c.json(result.value, 201);
  },
);

photoTreatmentRoutes.put(
  "/:creatorId/photo-treatments/palettes/:paletteId",
  requireAuth,
  docs("Update a creator band palette"),
  validator("param", PaletteParams),
  validator("json", CreateBandPaletteRequestSchema),
  async (c) => {
    const { profile } = await manage(c);
    const result = await updateCreatorBandPalette(profile.id, c.req.valid("param").paletteId, c.req.valid("json"));
    if (!result.ok) throw result.error;
    return c.json(result.value);
  },
);

photoTreatmentRoutes.delete(
  "/:creatorId/photo-treatments/palettes/:paletteId",
  requireAuth,
  docs("Delete a creator band palette"),
  validator("param", PaletteParams),
  async (c) => {
    const { profile } = await manage(c);
    const result = await deleteCreatorBandPalette(profile.id, c.req.valid("param").paletteId);
    if (!result.ok) throw result.error;
    return c.body(null, 204);
  },
);

photoTreatmentRoutes.post(
  "/:creatorId/photo-treatments/segment",
  requireAuth,
  dispatchLimiter,
  docs("Dispatch canonical shared-cache segmentation"),
  validator("param", CreatorIdParam),
  validator("json", PhotoSegmentRequestSchema),
  async (c) => {
    const { profile, actor } = await manage(c);
    const result = await createPhotoSegmentJob(boss(), actor, c.get("user").id, c.req.valid("json"));
    if (!result.ok) throw result.error;
    return c.json(result.value, 202);
  },
);

photoTreatmentRoutes.post(
  "/:creatorId/photo-treatments/assets/:assetId/candidates",
  requireAuth,
  dispatchLimiter,
  docs("Dispatch opt-in subject candidate detection"),
  validator("param", AssetParams),
  validator("json", PhotoCandidateRequestSchema),
  async (c) => {
    const { actor } = await manage(c);
    const result = await createPhotoCandidateJob(
      boss(), actor, c.get("user").id, c.req.valid("param").assetId, c.req.valid("json").includeInstruments,
    );
    if (!result.ok) throw result.error;
    return c.json(result.value, 202);
  },
);

photoTreatmentRoutes.post(
  "/:creatorId/photo-treatments/assets/:assetId/prompts",
  requireAuth,
  dispatchLimiter,
  docs("Dispatch prompted subject segmentation"),
  validator("param", AssetParams),
  validator("json", PhotoPromptRequestSchema),
  async (c) => {
    const { actor } = await manage(c);
    const result = await createPhotoPromptJob(
      boss(), actor, c.get("user").id, c.req.valid("param").assetId, c.req.valid("json").prompts,
    );
    if (!result.ok) throw result.error;
    return c.json(result.value, 202);
  },
);

photoTreatmentRoutes.get(
  "/:creatorId/photo-treatments/assets/:assetId/mask",
  requireAuth,
  docs("Read active mask, cached segmentation, and subject candidates", PhotoMaskStateResponseSchema),
  validator("param", AssetParams),
  async (c) => {
    const { actor } = await read(c);
    const result = await getPhotoMaskState(actor, c.req.valid("param").assetId);
    if (!result.ok) throw result.error;
    return c.json(result.value);
  },
);

photoTreatmentRoutes.get(
  "/:creatorId/photo-treatments/assets/:assetId/mask/download",
  requireAuth,
  describeRoute({
    description: "Download or preview the active PNG mask for a creator asset",
    tags: ["photo-treatment"],
    responses: {
      200: { description: "Active mask PNG bytes", content: { "image/png": { schema: { type: "string", format: "binary" } } } },
      401: ERROR_401,
      403: ERROR_403,
      404: ERROR_404,
    },
  }),
  validator("param", AssetParams),
  async (c) => {
    const { profile, actor } = await read(c);
    const result = await getPhotoMaskState(actor, c.req.valid("param").assetId);
    if (!result.ok) throw result.error;
    const key = result.value.override?.maskKey ?? result.value.segmentation?.activeMaskKey;
    const allowedPrefix = key !== undefined && (
      key.startsWith(`creators/${profile.id}/press/masks/`)
      || key.startsWith("photo-cache/masks/")
    );
    if (!key || !allowedPrefix) throw new NotFoundError("Active mask not found");
    const downloaded = await storage.download(key);
    if (!downloaded.ok) throw new NotFoundError("Active mask not found");
    return c.body(downloaded.value.stream, 200, {
      "Content-Type": "image/png",
      "Content-Length": String(downloaded.value.size),
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cache-Control": "private, no-store",
    });
  },
);

photoTreatmentRoutes.put(
  "/:creatorId/photo-treatments/assets/:assetId/mask",
  requireAuth,
  docs("Upload a PNG mask override"),
  validator("param", AssetParams),
  async (c) => {
    const contentLength = Number(c.req.header("content-length") ?? "0");
    if (contentLength > 16 * 1024 * 1024 + 1024 * 1024) throw new ValidationError("Mask upload is too large");
    const { actor } = await manage(c);
    const body = await c.req.parseBody();
    const file = body.file;
    if (!(file instanceof File)) throw new ValidationError("A PNG file is required");
    if (file.size > 16 * 1024 * 1024 || file.type !== "image/png") {
      throw new ValidationError("Mask override must be a PNG no larger than 16 MiB");
    }
    const result = await putPhotoMaskOverride(
      actor, c.get("user").id, c.req.valid("param").assetId, new Uint8Array(await file.arrayBuffer()),
    );
    if (!result.ok) throw result.error;
    return c.json(result.value);
  },
);

photoTreatmentRoutes.delete(
  "/:creatorId/photo-treatments/assets/:assetId/mask",
  requireAuth,
  docs("Delete a mask override and its stored object"),
  validator("param", AssetParams),
  async (c) => {
    const { actor } = await manage(c);
    const result = await deletePhotoMaskOverride(actor, c.req.valid("param").assetId);
    if (!result.ok) throw result.error;
    return c.body(null, 204);
  },
);

photoTreatmentRoutes.post(
  "/:creatorId/photo-treatments/jobs",
  requireAuth,
  dispatchLimiter,
  docs("Dispatch a photo treatment or cold segment-to-treat chain"),
  validator("param", CreatorIdParam),
  validator("json", CreatePhotoTreatmentJobRequestSchema),
  async (c) => {
    const { actor } = await manage(c);
    const result = await createPhotoTreatmentJob(boss(), actor, c.get("user").id, c.req.valid("json"));
    if (!result.ok) throw result.error;
    return c.json(result.value, 202);
  },
);

photoTreatmentRoutes.get(
  "/:creatorId/photo-treatments/jobs",
  requireAuth,
  docs("List creator photo-treatment jobs", z.array(PhotoTreatmentJobResponseSchema)),
  validator("param", CreatorIdParam),
  validator("query", PhotoTreatmentListQuerySchema),
  async (c) => {
    const { profile } = await read(c);
    const result = await listPhotoTreatmentJobs(profile.id, c.req.valid("query"));
    if (!result.ok) throw result.error;
    return c.json(result.value);
  },
);

photoTreatmentRoutes.get(
  "/:creatorId/photo-treatments/jobs/:jobId",
  requireAuth,
  docs("Read a creator photo-treatment job"),
  validator("param", JobParams),
  async (c) => {
    const { profile } = await read(c);
    const result = await getPhotoTreatmentJob(profile.id, c.req.valid("param").jobId);
    if (!result.ok) throw result.error;
    return c.json(result.value);
  },
);

photoTreatmentRoutes.get(
  "/:creatorId/photo-treatments/jobs/:jobId/artifacts/:artifactIndex",
  requireAuth,
  describeRoute({
    description: "Download a composable raster, manifest, or attachment-only SVG",
    tags: ["photo-treatment"],
    responses: {
      200: { description: "Artifact bytes", content: { "application/octet-stream": { schema: { type: "string", format: "binary" } } } },
      401: ERROR_401,
      403: ERROR_403,
      404: ERROR_404,
    },
  }),
  validator("param", ArtifactParams),
  async (c) => streamArtifact(
    c,
    c.req.valid("param").jobId,
    Number(c.req.valid("param").artifactIndex),
  ),
);
