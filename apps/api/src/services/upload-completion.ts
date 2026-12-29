import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";

import {
  UnauthorizedError,
  ValidationError,
  NotFoundError,
  ACCEPTED_MIME_TYPES,
  MAX_FILE_SIZES,
  isLibraryAssetKey,
  isValidWebVtt,
} from "@snc/shared";
import type { UploadPurpose, StorageProvider, CompleteUploadRequest } from "@snc/shared";

import { db } from "../db/connection.js";
import { content } from "../db/schema/content.schema.js";
import { playoutItems } from "../db/schema/playout.schema.js";
import { creatorProfiles } from "../db/schema/creator.schema.js";
import { getBoss } from "../jobs/boss.js";
import { JOB_QUEUES } from "../jobs/queue-names.js";
import { requireCreatorPermission } from "./creator-team.js";
import { uploadLibraryAsset } from "./library.js";
import { scanUploadedBuffer } from "./malware-scan.js";
import type { MalwareScanLogger } from "./malware-scan.js";

// ── Constants ──

export const PURPOSE_KEY_PREFIX: Record<UploadPurpose, string> = {
  "content-media": "content",
  "content-thumbnail": "content",
  "content-captions": "content",
  "creator-avatar": "creators",
  "creator-banner": "creators",
  "playout-media": "playout",
};

export const PURPOSE_FIELD: Record<UploadPurpose, string> = {
  "content-media": "media",
  "content-thumbnail": "thumbnail",
  "content-captions": "captions",
  "creator-avatar": "avatar",
  "creator-banner": "banner",
  "playout-media": "source",
};

// ── Helpers ──

const RECORD_UPLOAD_DISPATCH: Record<UploadPurpose, (resourceId: string, key: string) => Promise<void>> = {
  "content-media": async (resourceId, key) => {
    await db.update(content).set({ mediaKey: key, updatedAt: new Date() }).where(eq(content.id, resourceId));
  },
  "content-thumbnail": async (resourceId, key) => {
    await db.update(content).set({ thumbnailKey: key, updatedAt: new Date() }).where(eq(content.id, resourceId));
  },
  "content-captions": async (resourceId, key) => {
    const [existing] = await db
      .select({ captionsLanguage: content.captionsLanguage })
      .from(content)
      .where(eq(content.id, resourceId))
      .limit(1);
    await db.update(content).set({
      captionsKey: key,
      captionsLanguage: existing?.captionsLanguage ?? "en",
      updatedAt: new Date(),
    }).where(eq(content.id, resourceId));
  },
  "creator-avatar": async (resourceId, key) => {
    await db.update(creatorProfiles).set({ avatarKey: key, updatedAt: new Date() }).where(eq(creatorProfiles.id, resourceId));
  },
  "creator-banner": async (resourceId, key) => {
    await db.update(creatorProfiles).set({ bannerKey: key, updatedAt: new Date() }).where(eq(creatorProfiles.id, resourceId));
  },
  "playout-media": async (resourceId, key) => {
    await db.update(playoutItems).set({ sourceKey: key, updatedAt: new Date() }).where(eq(playoutItems.id, resourceId));
  },
};

const deleteRejectedUpload = async (
  storage: StorageProvider,
  key: string,
  logger: { warn: (obj: object, msg: string) => void },
): Promise<void> => {
  const deleteResult = await storage.delete(key);
  if (!deleteResult.ok) {
    logger.warn(
      { error: deleteResult.error.message, key },
      "Failed to delete rejected upload",
    );
  }
};

// ── Public Exports ──

/**
 * Validate an upload's declared or stored MIME type and byte size against its
 * purpose. Non-caption purposes require an exact allowlist match; `content-captions`
 * accepts `text/vtt` or `text/vtt; charset=utf-8` (ASCII space optional, case-insensitive
 * charset). Content media uses the verified content row's audio/video category, so the
 * actual MIME type and size must both satisfy that category.
 *
 * @throws {ValidationError} When the purpose, MIME type, or size is not allowed.
 */
export const validateUpload = (
  purpose: UploadPurpose,
  contentType: string,
  size: number,
  contentDbType?: string,
): void => {
  let acceptedTypes: readonly string[];
  let maxSize: number;

  if (purpose === "content-captions") {
    if (contentDbType !== "video") {
      throw new ValidationError("Captions can only be uploaded for video content");
    }
    acceptedTypes = ACCEPTED_MIME_TYPES.captions;
    maxSize = MAX_FILE_SIZES.captions;
  } else if (purpose === "content-media" && contentDbType) {
    const typeKey = contentDbType as keyof typeof ACCEPTED_MIME_TYPES;
    acceptedTypes = ACCEPTED_MIME_TYPES[typeKey] ?? [];
    maxSize = MAX_FILE_SIZES[typeKey as keyof typeof MAX_FILE_SIZES] ?? 0;
  } else if (
    purpose === "content-thumbnail" ||
    purpose === "creator-avatar" ||
    purpose === "creator-banner"
  ) {
    acceptedTypes = ACCEPTED_MIME_TYPES.image;
    maxSize = MAX_FILE_SIZES.image;
  } else if (purpose === "playout-media") {
    acceptedTypes = ACCEPTED_MIME_TYPES.video;
    maxSize = MAX_FILE_SIZES.video;
  } else {
    throw new ValidationError("Unknown upload purpose");
  }

  const mimeAccepted = acceptedTypes.includes(contentType)
    || (purpose === "content-captions" && /^text\/vtt; ?charset=utf-8$/i.test(contentType));
  if (!mimeAccepted) {
    throw new ValidationError(
      `Invalid MIME type '${contentType}'. Accepted: ${acceptedTypes.join(", ")}`,
    );
  }
  if (size > maxSize) {
    throw new ValidationError(
      `File size ${size} exceeds the ${maxSize} byte limit`,
    );
  }
};

/** Params accepted by `completeUploadFlow`. */
export interface CompleteUploadFlowParams {
  body: CompleteUploadRequest;
  userId: string;
  roles: string[];
  storage: StorageProvider;
  logger: MalwareScanLogger;
  /**
   * When true, bypass the `expectedPrefix` startsWith check.
   * Useful for internal callers that have already validated the key path
   * by other means (e.g., multipart completion where the key was server-generated).
   */
  skipKeyValidation?: boolean;
}

/**
 * Verify the caller owns or has permission over the upload target resource.
 *
 * @returns `{ contentType }` when the resource is a content row (used to gate MIME validation), or `{}` for other purposes.
 * @throws {UnauthorizedError} When the caller lacks the required role or ownership.
 * @throws {NotFoundError} When the referenced resource does not exist.
 * @throws {ValidationError} When the purpose is not recognized.
 */
export const verifyOwnership = async (
  purpose: UploadPurpose,
  resourceId: string,
  userId: string,
  roles?: string[],
): Promise<{ contentType?: string; creatorId?: string }> => {
  if (purpose === "playout-media") {
    if (!roles?.includes("admin")) {
      throw new UnauthorizedError("Admin role required for playout uploads");
    }
    return {};
  }

  if (purpose.startsWith("content-")) {
    const [row] = await db
      .select({ creatorId: content.creatorId, type: content.type })
      .from(content)
      .where(eq(content.id, resourceId))
      .limit(1);
    if (!row) throw new NotFoundError("Content not found");

    await requireCreatorPermission(userId, row.creatorId, "manageContent", roles);
    return { contentType: row.type, creatorId: row.creatorId };
  }

  if (purpose.startsWith("creator-")) {
    await requireCreatorPermission(userId, resourceId, "editProfile", roles);
    return {};
  }

  throw new ValidationError("Invalid purpose");
};

/**
 * Record a completed upload by writing the storage key to the appropriate DB column.
 *
 * @throws {Error} When the purpose has no registered dispatch handler (should not occur with valid UploadPurpose values).
 */
export const recordUpload = async (
  purpose: UploadPurpose,
  resourceId: string,
  key: string,
): Promise<void> => {
  await RECORD_UPLOAD_DISPATCH[purpose](resourceId, key);
};

/**
 * Execute the full post-upload flow: validate key, verify ownership, HEAD-check
 * MIME type and size, clean up old storage keys, record the upload in the DB,
 * and queue processing jobs.
 *
 * When `skipKeyValidation` is true the expected-prefix check is bypassed — use this
 * for internal callers that have already validated the key path by other means.
 *
 * @throws {ValidationError} When the key prefix is wrong, the file is missing, or it exceeds size limits.
 * @throws {UnauthorizedError} When the caller lacks the required role or ownership.
 */
export async function completeUploadFlow(params: CompleteUploadFlowParams): Promise<{ key: string }> {
  const { body, userId, roles, storage: storageProvider, logger, skipKeyValidation } = params;

  if (!skipKeyValidation) {
    const expectedPrefix = `${PURPOSE_KEY_PREFIX[body.purpose]}/${body.resourceId}/${PURPOSE_FIELD[body.purpose]}/`;
    if (!body.key.startsWith(expectedPrefix)) {
      throw new ValidationError("Key does not match the expected upload path");
    }
  }

  const ownership = await verifyOwnership(body.purpose, body.resourceId, userId, roles);

  const headResult = await storageProvider.head(body.key);
  if (!headResult.ok) {
    throw new ValidationError("File not found in storage — upload may have failed");
  }

  try {
    validateUpload(
      body.purpose,
      headResult.value.contentType,
      headResult.value.size,
      ownership.contentType,
    );
  } catch (error) {
    await deleteRejectedUpload(storageProvider, body.key, logger);
    throw error;
  }

  let resolvedKey = body.key;
  const isInlineImage = body.purpose === "content-thumbnail"
    || body.purpose === "creator-avatar"
    || body.purpose === "creator-banner";

  if (body.purpose === "content-captions" || isInlineImage) {
    const downloadResult = await storageProvider.download(body.key);
    if (!downloadResult.ok) throw downloadResult.error;
    const bytes = new Uint8Array(
      await new Response(downloadResult.value.stream).arrayBuffer(),
    );

    if (body.purpose === "content-captions") {
      try {
        // The object can change between HEAD and download; enforce the caption
        // limit on the bytes actually consumed, not only the earlier metadata.
        if (bytes.byteLength > MAX_FILE_SIZES.captions) {
          throw new ValidationError(
            `File size ${bytes.byteLength} exceeds the ${MAX_FILE_SIZES.captions} byte limit`,
          );
        }
        if (!isValidWebVtt(bytes)) {
          throw new ValidationError("Captions must be a valid WebVTT file beginning with WEBVTT");
        }
        const scanResult = await scanUploadedBuffer(bytes, {
          purpose: body.purpose,
          resourceId: body.resourceId,
          resourceIdField: "contentId",
        }, logger);
        if (!scanResult.ok) throw scanResult.error;

        const verifiedKey = `content/${body.resourceId}/captions/verified-${randomUUID()}.vtt`;
        const uploadResult = await storageProvider.upload(
          verifiedKey,
          new ReadableStream<Uint8Array>({
            start(controller) {
              controller.enqueue(bytes);
              controller.close();
            },
          }),
          { contentType: "text/vtt; charset=utf-8", contentLength: bytes.byteLength },
        );
        if (!uploadResult.ok) throw uploadResult.error;
        resolvedKey = verifiedKey;
      } catch (error) {
        if (error instanceof ValidationError) {
          await deleteRejectedUpload(storageProvider, body.key, logger);
        }
        throw error;
      }
    } else {
      const ownerCreatorId = body.purpose === "content-thumbnail"
        ? ownership.creatorId
        : body.resourceId;
      if (!ownerCreatorId) throw new ValidationError("Content creator is unavailable");

      try {
        const libraryResult = await uploadLibraryAsset(ownerCreatorId, {
          name: body.key.split("/").at(-1) ?? PURPOSE_FIELD[body.purpose],
          declaredType: headResult.value.contentType,
          size: bytes.byteLength,
          bytes,
        });
        if (!libraryResult.ok) throw libraryResult.error;
        resolvedKey = libraryResult.value.asset.storageKey;
      } catch (error) {
        if (error instanceof ValidationError) {
          await deleteRejectedUpload(storageProvider, body.key, logger);
        }
        throw error;
      }
    }

    const temporaryDelete = await storageProvider.delete(body.key);
    if (!temporaryDelete.ok) {
      logger.warn(
        { error: temporaryDelete.error.message, key: body.key },
        "Failed to delete temporary inline upload",
      );
    }
  }

  if (body.purpose.startsWith("content-")) {
    const [existing] = await db
      .select({
        mediaKey: content.mediaKey,
        thumbnailKey: content.thumbnailKey,
        captionsKey: content.captionsKey,
      })
      .from(content)
      .where(eq(content.id, body.resourceId))
      .limit(1);
    const oldKey =
      body.purpose === "content-media"
        ? (existing?.mediaKey ?? null)
        : body.purpose === "content-thumbnail"
          ? (existing?.thumbnailKey ?? null)
          : (existing?.captionsKey ?? null);
    const isTemporaryThumbnailKey =
      body.purpose === "content-thumbnail" && oldKey === body.key;
    if (
      oldKey
      && oldKey !== resolvedKey
      && !isTemporaryThumbnailKey
      && !isLibraryAssetKey(oldKey)
    ) {
      const deleteResult = await storageProvider.delete(oldKey);
      if (!deleteResult.ok) {
        logger.warn({ error: deleteResult.error.message, key: oldKey }, "Failed to delete old file");
      }
    }
  }

  await recordUpload(body.purpose, body.resourceId, resolvedKey);

  if (body.purpose === "content-media") {
    await db
      .update(content)
      .set({ processingStatus: "processing", updatedAt: new Date() })
      .where(eq(content.id, body.resourceId));

    const boss = getBoss();
    if (boss) {
      await boss.send(JOB_QUEUES.PROBE_CODEC, { contentId: body.resourceId });
    }
  }

  if (body.purpose === "playout-media") {
    await db
      .update(playoutItems)
      .set({ processingStatus: "uploading", updatedAt: new Date() })
      .where(eq(playoutItems.id, body.resourceId));

    const boss = getBoss();
    if (boss) {
      await boss.send(JOB_QUEUES.PLAYOUT_INGEST, { playoutItemId: body.resourceId });
    }
  }

  return { key: resolvedKey };
}
