import { CopyObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { Hono } from "hono";

import { AppError, NotFoundError, UploadPurposeSchema, ValidationError } from "@snc/shared";
import type {
  TusdHookRequest,
  TusdHookResponse,
  TusdStorageS3,
  UploadPurpose,
} from "@snc/shared";

import type { AuthEnv } from "../middleware/auth-env.js";
import { auth } from "../auth/auth.js";
import { sanitizeFilename } from "../lib/file-utils.js";
import { hydrateAuthContext } from "../middleware/auth-helpers.js";
import { verifyTusdHook } from "../middleware/verify-tusd-hook.js";
import {
  PURPOSE_FIELD,
  PURPOSE_KEY_PREFIX,
  completeUploadFlow,
  validateUpload,
  verifyOwnership,
} from "../services/upload-completion.js";
import { s3Bucket, s3Client, storage } from "../storage/index.js";
import { rootLogger } from "../logging/logger.js";
import { isTransientMalwareScanError } from "../services/malware-scan.js";

// ── Private Constants ──

/** Upload purposes routed through tus (large media files). */
const TUS_PURPOSES: ReadonlySet<UploadPurpose> = new Set<UploadPurpose>([
  "content-media",
  "playout-media",
]);

/** Object prefix tusd writes uploads under; must match its `-s3-object-prefix`. */
const TUS_OBJECT_PREFIX = "tus/";

/** A tusd object id: one path segment of RFC 3986 unreserved characters. */
const TUS_OBJECT_ID = /^[A-Za-z0-9._~-]+$/;

// ── Private Helpers ──

/**
 * Whether `key` names an object tusd itself wrote: directly under the tus
 * prefix, one segment deep, and not a dot segment. Anything else is a key the
 * hook must never copy from or delete.
 */
function isTusObjectKey(key: string): boolean {
  if (!key.startsWith(TUS_OBJECT_PREFIX)) return false;
  const id = key.slice(TUS_OBJECT_PREFIX.length);
  return TUS_OBJECT_ID.test(id) && !/^\.+$/.test(id);
}

function headerValue(
  headers: Record<string, readonly string[]>,
  name: string,
): string | undefined {
  return headers[name]?.[0] ?? headers[name.toLowerCase()]?.[0];
}

function rejectUpload(statusCode: number, message: string): TusdHookResponse {
  return {
    RejectUpload: true,
    HTTPResponse: {
      StatusCode: statusCode,
      Body: JSON.stringify({ error: { code: "UPLOAD_REJECTED", message } }),
      Header: { "Content-Type": "application/json" },
    },
  };
}

/**
 * Validate the tusd pre-create hook before any storage is allocated: authenticate
 * the forwarded session, authorize the target resource, and enforce the MIME
 * type and declared-size limits shared with the direct upload flow.
 */
async function handlePreCreate(
  body: TusdHookRequest,
): Promise<TusdHookResponse> {
  const cookieHeader = headerValue(body.Event.HTTPRequest.Header, "Cookie");
  const authHeader = headerValue(body.Event.HTTPRequest.Header, "Authorization");

  if (!cookieHeader && !authHeader) {
    return rejectUpload(401, "Missing authentication");
  }

  const headers = new Headers();
  if (cookieHeader) headers.set("Cookie", cookieHeader);
  if (authHeader) headers.set("Authorization", authHeader);

  const session = await auth.api.getSession({ headers });
  if (!session) {
    return rejectUpload(401, "Invalid session");
  }

  const rawPurpose = body.Event.Upload.MetaData["purpose"];
  const purposeResult = UploadPurposeSchema.safeParse(rawPurpose);
  if (!purposeResult.success) {
    return rejectUpload(400, `Invalid upload purpose: ${rawPurpose ?? "missing"}`);
  }

  const purpose = purposeResult.data;
  if (!TUS_PURPOSES.has(purpose)) {
    return rejectUpload(400, `Purpose '${purpose}' is not allowed via tus`);
  }

  const resourceId = body.Event.Upload.MetaData["resourceId"];
  if (!resourceId) {
    return rejectUpload(400, "Missing resourceId metadata");
  }

  const hydrated = await hydrateAuthContext(session);
  let contentType: string | undefined;
  try {
    const ownership = await verifyOwnership(
      purpose,
      resourceId,
      hydrated.user.id,
      hydrated.roles as string[],
    );
    contentType = ownership.contentType;
  } catch (error) {
    if (!(error instanceof AppError)) throw error;
    return rejectUpload(error.statusCode === 404 ? 404 : 403, error.message);
  }

  const { Upload } = body.Event;
  if (
    !Upload.SizeIsDeferred
    && (!Number.isSafeInteger(Upload.Size) || Upload.Size <= 0)
  ) {
    return rejectUpload(400, "Invalid declared upload size");
  }

  try {
    validateUpload(
      purpose,
      Upload.MetaData["filetype"] ?? "",
      Upload.SizeIsDeferred ? 0 : Upload.Size,
      contentType,
    );
  } catch (error) {
    if (!(error instanceof AppError)) throw error;
    return rejectUpload(error.statusCode, error.message);
  }

  return {};
}

/** Best-effort removal of validated tus objects, logging each failure. */
async function deleteTusObjects(keys: readonly string[], tusId: string): Promise<void> {
  const client = s3Client;
  const bucket = s3Bucket;
  if (!client || !bucket) return;

  await Promise.all(keys.map(async (key) => {
    try {
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    } catch (error) {
      rootLogger.warn(
        { tusId, key, error: error instanceof Error ? error.message : String(error) },
        "tusd post-finish: failed to delete tus source or sidecar",
      );
    }
  }));
}

/** Best-effort removal of a validated tus upload and its metadata sidecar. */
async function deleteTusUpload(tusKey: string, tusId: string): Promise<void> {
  await deleteTusObjects([tusKey, `${tusKey}.info`], tusId);
}

/** Best-effort removal of a copied canonical object before a terminal or retryable refusal. */
async function deleteCanonicalUpload(canonicalKey: string, tusId: string): Promise<void> {
  const result = await storage.delete(canonicalKey);
  if (!result.ok) {
    rootLogger.warn(
      { tusId, canonicalKey, error: result.error.message },
      "tusd post-finish: failed to delete rejected canonical upload",
    );
  }
}

/**
 * Handle tusd post-finish hook: upload is committed to S3 under the opaque
 * `tus/<upload-id>` key. Rename it to the canonical `<prefix>/<resourceId>/
 * <field>/<filename>` path so downstream processing (probe, transcode, URL
 * resolution) can treat it like any direct-S3 upload, then run the shared
 * completion flow.
 *
 * Nothing is copied until the purpose is one tus serves, the storage key is a
 * tusd upload object in the configured bucket, the forwarded session is valid,
 * and the caller may write to the target resource. The canonical key is derived
 * from caller metadata, so the tus source is HEAD-checked and validated before
 * copying; an invalid source can never overwrite existing canonical media. Once
 * the key and bucket are validated, an authorization, validation, or completion
 * refusal also removes the rejected tus source and sidecar; unsafe keys and
 * foreign buckets are never deleted. Unexpected infrastructure failures retain
 * the source so a later hook delivery can retry the completion.
 *
 * @throws When ownership or completion fails unexpectedly (for example the
 *   database is unreachable), leaving the tus source available for retry.
 */
async function handlePostFinish(body: TusdHookRequest): Promise<void> {
  const { Upload } = body.Event;
  const s3Storage = Upload.Storage as TusdStorageS3;

  if (s3Storage.Type !== "s3store") {
    rootLogger.error(
      { storageType: s3Storage.Type },
      "tusd post-finish: unexpected storage type",
    );
    return;
  }

  const rawPurpose = Upload.MetaData["purpose"];
  const resourceId = Upload.MetaData["resourceId"];
  const tusKey = s3Storage.Key;
  const filename = Upload.MetaData["filename"] ?? `${Upload.ID}.bin`;

  if (!s3Client || !s3Bucket) {
    rootLogger.error(
      { tusId: Upload.ID },
      "tusd post-finish: S3 client not configured; cannot rename to canonical path",
    );
    return;
  }

  if (s3Storage.Bucket !== s3Bucket || !isTusObjectKey(tusKey)) {
    rootLogger.error(
      { tusId: Upload.ID, tusKey, bucket: s3Storage.Bucket },
      "tusd post-finish: storage key is not a tusd upload object",
    );
    return;
  }

  const purposeResult = UploadPurposeSchema.safeParse(rawPurpose);
  if (!purposeResult.success || !resourceId) {
    await deleteTusUpload(tusKey, Upload.ID);
    rootLogger.error(
      { rawPurpose, resourceId, tusKey, tusId: Upload.ID },
      "tusd post-finish: missing or invalid metadata",
    );
    return;
  }

  const purpose = purposeResult.data;
  if (!TUS_PURPOSES.has(purpose)) {
    await deleteTusUpload(tusKey, Upload.ID);
    rootLogger.error(
      { purpose, resourceId, tusId: Upload.ID },
      "tusd post-finish: purpose is not served by tus",
    );
    return;
  }

  const cookieHeader = headerValue(body.Event.HTTPRequest.Header, "Cookie");
  const authHeader = headerValue(body.Event.HTTPRequest.Header, "Authorization");

  const headers = new Headers();
  if (cookieHeader) headers.set("Cookie", cookieHeader);
  if (authHeader) headers.set("Authorization", authHeader);

  const session = await auth.api.getSession({ headers });
  if (!session) {
    await deleteTusUpload(tusKey, Upload.ID);
    rootLogger.error({ tusId: Upload.ID }, "tusd post-finish: invalid session");
    return;
  }

  const hydrated = await hydrateAuthContext(session);

  let ownership: Awaited<ReturnType<typeof verifyOwnership>>;
  try {
    ownership = await verifyOwnership(
      purpose,
      resourceId,
      hydrated.user.id,
      hydrated.roles as string[],
    );
  } catch (error) {
    if (!(error instanceof AppError)) throw error;
    await deleteTusUpload(tusKey, Upload.ID);
    rootLogger.warn(
      { tusId: Upload.ID, purpose, resourceId, userId: hydrated.user.id, code: error.code },
      "tusd post-finish: caller may not write to the upload target",
    );
    return;
  }

  const headResult = await storage.head(tusKey);
  if (!headResult.ok) {
    if (headResult.error instanceof NotFoundError) {
      await deleteTusObjects([`${tusKey}.info`], Upload.ID);
      rootLogger.info(
        { tusId: Upload.ID, tusKey },
        "tusd post-finish: tus source is absent; removed its sidecar",
      );
      return;
    }
    rootLogger.error(
      { tusId: Upload.ID, tusKey, code: headResult.error.code },
      "tusd post-finish: failed to inspect tus source; retained for retry",
    );
    return;
  }

  try {
    validateUpload(
      purpose,
      headResult.value.contentType,
      headResult.value.size,
      ownership.contentType,
    );
  } catch (error) {
    if (!(error instanceof AppError)) throw error;
    await deleteTusUpload(tusKey, Upload.ID);
    rootLogger.warn(
      { tusId: Upload.ID, purpose, resourceId, userId: hydrated.user.id, code: error.code },
      "tusd post-finish: stored upload rejected",
    );
    return;
  }

  const canonicalKey = `${PURPOSE_KEY_PREFIX[purpose]}/${resourceId}/${PURPOSE_FIELD[purpose]}/${sanitizeFilename(filename)}`;

  try {
    await s3Client.send(new CopyObjectCommand({
      Bucket: s3Bucket,
      CopySource: `${s3Bucket}/${tusKey}`,
      Key: canonicalKey,
    }));
  } catch (error) {
    rootLogger.error(
      { tusId: Upload.ID, tusKey, canonicalKey, error: error instanceof Error ? error.message : String(error) },
      "tusd post-finish: failed to copy tus object to canonical path",
    );
    return;
  }

  try {
    await completeUploadFlow({
      body: { key: canonicalKey, purpose, resourceId },
      userId: hydrated.user.id,
      roles: hydrated.roles as string[],
      storage,
      logger: rootLogger,
    });
  } catch (error) {
    if (!(error instanceof AppError)) throw error;

    if (isTransientMalwareScanError(error)) {
      // The canonical copy must not be orphaned, while the original tus object
      // and sidecar remain available for hook retry or operator re-drive.
      await deleteCanonicalUpload(canonicalKey, Upload.ID);
      rootLogger.error(
        {
          event: "upload_malware_scan_unavailable",
          tusId: Upload.ID,
          purpose,
          resourceId,
          code: error.code,
        },
        "tusd post-finish: malware scan unavailable; retained tus source for retry",
      );
      throw error;
    }

    if (error instanceof ValidationError) {
      await deleteCanonicalUpload(canonicalKey, Upload.ID);
      await deleteTusUpload(tusKey, Upload.ID);
      rootLogger.warn(
        { tusId: Upload.ID, purpose, resourceId, userId: hydrated.user.id, code: error.code },
        "tusd post-finish: upload completion rejected",
      );
      return;
    }

    await deleteTusUpload(tusKey, Upload.ID);
    rootLogger.warn(
      { tusId: Upload.ID, purpose, resourceId, userId: hydrated.user.id, code: error.code },
      "tusd post-finish: upload completion rejected",
    );
    return;
  }

  await deleteTusUpload(tusKey, Upload.ID);

  rootLogger.info(
    { tusId: Upload.ID, tusKey, canonicalKey, purpose, resourceId },
    "tusd post-finish: upload recorded",
  );
}

function handlePostTerminate(body: TusdHookRequest): void {
  rootLogger.info(
    { tusId: body.Event.Upload.ID },
    "tusd post-terminate: upload terminated",
  );
}

// ── Public Routes ──

/**
 * tusd HTTP hook endpoint. Dispatches incoming webhook calls from the tusd
 * sidecar by hook type (pre-create, post-finish, post-terminate).
 *
 * Two identities are checked, and neither substitutes for the other:
 * `verifyTusdHook` proves the caller is tusd (shared secret on the hook URL),
 * and each hook then authenticates the uploading user from the
 * Authorization/Cookie headers tusd forwards inside the body — which is why
 * this route does not use requireAuth middleware.
 */
export const tusdHookRoutes = new Hono<AuthEnv>();

tusdHookRoutes.post("/hooks", verifyTusdHook, async (c) => {
  const body = await c.req.json<TusdHookRequest>();
  const logger = c.var?.logger ?? rootLogger;

  switch (body.Type) {
    case "pre-create":
      return c.json(await handlePreCreate(body));
    case "post-finish":
      await handlePostFinish(body);
      return c.json({});
    case "post-terminate":
      handlePostTerminate(body);
      return c.json({});
    default:
      logger.warn({ hookType: body.Type }, "Unhandled tusd hook type");
      return c.json({});
  }
});
