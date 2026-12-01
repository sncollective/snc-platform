import { CopyObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { Hono } from "hono";

import { AppError, UploadPurposeSchema } from "@snc/shared";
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
  verifyOwnership,
} from "../services/upload-completion.js";
import { s3Bucket, s3Client, storage } from "../storage/index.js";
import { rootLogger } from "../logging/logger.js";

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
 * Validate the tusd pre-create hook: authenticate the forwarded session,
 * verify the upload purpose is allowed via tus, and confirm resourceId
 * metadata is present. Ownership is deferred to post-finish.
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

  return {};
}

/**
 * Handle tusd post-finish hook: upload is committed to S3 under the opaque
 * `tus/<upload-id>` key. Rename it to the canonical `<prefix>/<resourceId>/
 * <field>/<filename>` path so downstream processing (probe, transcode, URL
 * resolution) can treat it like any direct-S3 upload, then run the shared
 * completion flow.
 *
 * Nothing in storage is copied or deleted until every refusal has been ruled
 * out: the purpose is one tus serves, the storage key is a tusd upload object
 * in the configured bucket, the forwarded session is valid, and the caller may
 * write to the target resource. The canonical key is derived from caller
 * metadata, so copying first would let one creator overwrite another's media.
 * A refusal is logged and answered 200 so tusd does not retry it.
 *
 * @throws When the ownership lookup fails for a reason other than a refusal
 *   (for example the database is unreachable), so tusd retries the hook.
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

  const purposeResult = UploadPurposeSchema.safeParse(rawPurpose);
  if (!purposeResult.success || !resourceId || !tusKey) {
    rootLogger.error(
      { rawPurpose, resourceId, tusKey, tusId: Upload.ID },
      "tusd post-finish: missing or invalid metadata",
    );
    return;
  }

  const purpose = purposeResult.data;
  if (!TUS_PURPOSES.has(purpose)) {
    rootLogger.error(
      { purpose, resourceId, tusId: Upload.ID },
      "tusd post-finish: purpose is not served by tus",
    );
    return;
  }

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

  const cookieHeader = headerValue(body.Event.HTTPRequest.Header, "Cookie");
  const authHeader = headerValue(body.Event.HTTPRequest.Header, "Authorization");

  const headers = new Headers();
  if (cookieHeader) headers.set("Cookie", cookieHeader);
  if (authHeader) headers.set("Authorization", authHeader);

  const session = await auth.api.getSession({ headers });
  if (!session) {
    rootLogger.error({ tusId: Upload.ID }, "tusd post-finish: invalid session");
    return;
  }

  const hydrated = await hydrateAuthContext(session);

  try {
    await verifyOwnership(purpose, resourceId, hydrated.user.id, hydrated.roles as string[]);
  } catch (e) {
    if (!(e instanceof AppError)) throw e;
    rootLogger.warn(
      { tusId: Upload.ID, purpose, resourceId, userId: hydrated.user.id, code: e.code },
      "tusd post-finish: caller may not write to the upload target",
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
  } catch (e) {
    rootLogger.error(
      { tusId: Upload.ID, tusKey, canonicalKey, error: e instanceof Error ? e.message : String(e) },
      "tusd post-finish: failed to copy tus object to canonical path",
    );
    return;
  }

  for (const key of [tusKey, `${tusKey}.info`]) {
    await s3Client.send(new DeleteObjectCommand({ Bucket: s3Bucket, Key: key }))
      .catch((e) => {
        rootLogger.warn(
          { tusId: Upload.ID, key, error: e instanceof Error ? e.message : String(e) },
          "tusd post-finish: failed to delete tus source or sidecar after copy",
        );
      });
  }

  await completeUploadFlow({
    body: { key: canonicalKey, purpose, resourceId },
    userId: hydrated.user.id,
    roles: hydrated.roles as string[],
    storage,
    logger: rootLogger,
  });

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
