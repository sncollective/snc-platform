# Content Management

Content is the core publishing domain: creators produce audio, video, and written items that flow through a draft-to-published lifecycle with visibility gating. The system supports two storage backends (local filesystem for development, Garage S3-compatible for production) and two upload paths (legacy multipart-form for local, presigned-URL/multipart-chunked for S3). Content access is controlled by a 5-priority rule system that determines whether a user can view gated content based on authentication state, creator team membership, platform roles, and subscription status.

## How It Works

### Content Types

Three content types defined in `packages/shared/src/content.ts` as `CONTENT_TYPES`:

- **video** -- requires a media file (`mediaKey`) before publishing; served via streaming endpoint, with an optional WebVTT caption track
- **audio** -- requires a media file (`mediaKey`) before publishing; served via streaming endpoint
- **written** -- body text only; no media file required or supported for upload

### Lifecycle

1. **Draft** -- created via `POST /api/content` with `publishedAt: null`. All content types (video, audio, and written) start as drafts and can be created without media or body text.
2. **Upload** -- media, thumbnails, and optional video captions attached via upload endpoints (see [Upload Paths](#upload-paths) below). Storage keys recorded in `mediaKey`, `thumbnailKey`, and `captionsKey` columns; `captionsLanguage` stores the track's BCP-47 language tag.
3. **Publish** -- `POST /api/content/:id/publish` sets `publishedAt` to the current timestamp. Video and audio content cannot be published without a `mediaKey`; written content cannot be published without a non-empty `body`.
4. **Unpublish** -- `POST /api/content/:id/unpublish` reverts to draft by nullifying `publishedAt`.
5. **Soft-delete** -- `DELETE /api/content/:id` sets `deletedAt` timestamp and deletes associated storage files (media, thumbnail, and captions). Soft-deleted content is excluded from all queries.

### DMCA disablement and restoration

An executed DMCA takedown sets both `deletedAt` and `dmcaDisabledAt` and clears `publishedAt`, but
does not delete media, thumbnails, captions, or other stored bytes. The existing soft-delete filters
therefore hide the item from public, draft, media, thumbnail, caption, and creator-mutation paths,
including creator re-publish attempts. Its `channel_content` playout-pool rows are removed in the
same transaction. The notice preserves the previous publication timestamp so restoration can put
back either a published item or a draft. If a creator already soft-deleted the item before the
takedown, the notice records `alreadyRemovedByCreator`; a later resolution retracts the strike but
does not resurrect that creator-deleted item.

Restoration clears both disablement timestamps only when no other active or permanently closed
post-takedown notice covers the same content. Shared library assets are not removed or disabled on
sibling rows: the takedown response names active siblings in `sharedAssetContentIds` for separate
admin review. If the content row has been hard-deleted or no content is linked, notice and strike
transitions still complete and the response reports that no content could be restored.

### Visibility and Content Access

Content visibility is either `"public"` or `"subscribers"` (defined in `packages/shared/src/content.ts` as `VISIBILITY`).

The `checkContentAccess` function in `apps/api/src/services/content-access.ts` enforces 5 priority rules evaluated in order. The first matching rule wins:

| Priority | Rule | Result |
|----------|------|--------|
| 1 | Content visibility is `"public"` | Allowed |
| 2 | No authenticated user (guest) | Denied -- `AUTHENTICATION_REQUIRED` |
| 3 | User holds the `stakeholder` role, or is a member of any creator team | Allowed (free perk -- `hasPlatformSubscription: true` in batch context) |
| 4 | User has an active subscription covering this creator (platform-wide plan or creator-specific plan) | Allowed |
| 5 | None of the above | Denied -- `SUBSCRIPTION_REQUIRED` |

"Active subscription" means `status = "active"`, or `status = "canceled"` with `currentPeriodEnd` still in the future.

**Two access patterns exist:**

- **Batch (feed):** `buildContentAccessContext()` pre-fetches memberships and subscriptions once per request, then `hasContentAccess()` runs synchronously per item. Denied items have `mediaUrl`, `captionsUrl`, and `body` nullified but remain in the feed.
- **Per-item (detail/media):** `checkContentAccess()` delegates to the batch path internally, returning a `ContentGateResult` discriminated union (`{ allowed: true } | { allowed: false; reason; creatorId }`).

**Draft access** is separate: unpublished content is only visible to admins and creator team members (any team role: owner, editor, viewer). Stakeholders must be on the creator's team to see drafts -- there is no blanket stakeholder access for unpublished content. Enforced by `requireDraftAccess()`. Unauthorized users receive a 404 (not 403) to avoid leaking draft existence.

See [auth.md](auth.md) for role definitions and session middleware.

### Slugs

Content items receive auto-generated URL slugs scoped per creator via `generateUniqueSlug()`. Slugs are re-generated when the title changes. The `content_creator_slug_idx` unique index enforces uniqueness within a creator. Content can be resolved by either slug or UUID via the `by-creator` endpoint.

### Upload Paths

The system selects between three upload paths based on upload purpose and S3 availability. The client-side `UploadProvider` (`apps/web/src/contexts/upload-context.tsx`) maintains two Uppy instances — a tus-backed instance for large media and an S3-presign-backed instance for everything else — and routes each file to the appropriate one. Uppy is loaded and the instances built inside the first `startUpload` (a dynamic import of `@uppy/core`, `@uppy/tus` and `@uppy/aws-s3`), so neither the root bundle nor a server render carries any Uppy code or instance. The provider's root-loaded imports are zero-zod (`@snc/shared/upload-constants`), the legacy path's API client modules load only when that path runs, and an upload re-checks after every `await` that the provider is still mounted and the upload was not cancelled (`cancelAll` bumps a generation) before it builds an instance, registers a file or dispatches.

**Opt-in ClamAV scanning:** Setting `CLAMAV_HOST` enables zero-dependency `zINSTREAM` scans through `CLAMAV_PORT`, with `CLAMAV_TIMEOUT_MS` bounding the whole exchange. A configured but unreachable daemon, timeout, malformed response, or `StreamMaxLength` mismatch fails closed with `503`; infected inline uploads return `400` and are deleted. When `CLAMAV_HOST` is unset, scanning is a complete no-op. `CLAMAV_MAX_SCAN_BYTES` defaults to 25 MiB (`26_214_400`) and must not exceed the daemon's `StreamMaxLength`. Files larger than that limit—including most full-length raw video—are deliberately skipped by ClamAV and rely on the subsequent `ffprobe`/`ffmpeg` transcoding boundary. Structured events distinguish detection, size skips, daemon outages, and limit misconfiguration without filenames or other PII.

**tus path (large media — `content-media` + `playout-media`):** Client uploads through the `@uppy/tus` v5 plugin to the `snc-tusd` sidecar (a [tusd](https://tus.io/) tus-protocol server), which writes to Garage under the `tus/` prefix. Before tusd creates an upload, its `pre-create` hook proves the caller is tusd (the `TUSD_HOOK_SECRET` shared secret carried on the hook URL), validates the uploading user's session from the forwarded `Authorization`/`Cookie` headers, authorizes the target resource, and rejects an invalid MIME type or a declared size above the content category's limit. On successful upload, the `post-finish` webhook to `POST /api/tusd/hooks` repeats the session and ownership checks, confirms the storage key is a tusd upload object under `tus/` in the configured bucket, and only then S3-copies the object into the canonical `<prefix>/<resourceId>/<field>/<filename>` path and runs the standard completion flow via `completeUploadFlow`, which checks the stored MIME type and actual size. The tus source and its `.info` sidecar are deleted after success and on authorization, validation, or completion refusal; an unsafe key or foreign bucket is never deleted. Large media is scanned from the downloaded temporary copy in the probe/playout workers before `ffprobe` or `ffmpeg` runs; infected objects are deleted and their rows fail closed, scanner outages retry, and the final attempt marks the row failed rather than leaving it processing. A transient completion-hook scan error deletes any canonical copy but retains the tus source and sidecar for retry. Cross-session resume is automatic via tus-js-client's localStorage fingerprinting — re-dropping the same file picks up from the last offset.

**S3 presign path (small files — thumbnails, captions, avatars, banners):** Client obtains a presigned PUT URL from `POST /api/uploads/presign`, uploads directly to storage, then calls `POST /api/uploads/complete` to record the result. The complete endpoint verifies the file exists via `HEAD`, enforces size limits, downloads the small object once, and validates/scans those exact bytes. Thumbnails, avatars, and banners are persisted through the shared image library at content-addressed `library/<sha256>.<ext>` keys; captions are written to `content/<id>/captions/verified-<uuid>.vtt`. Both destinations are server-controlled rather than caller-writable, and the temporary presigned key is deleted after success or infection, closing the overwrite-after-validation race. Invalid or infected objects are rejected; a transient scanner `503` retains the temporary key so completion can be retried. Caption validation requires the exact `WEBVTT` magic header after an optional UTF-8 BOM—the browser-normalized `text/vtt` MIME alone is never sufficient.

**S3 presign multipart path (S3 only, files above `MULTIPART_THRESHOLD` = 50 MB that are not routed through tus):** The original chunked path, still wired but largely superseded by the tus path for media. Retained for callers that don't go through the Uppy tus instance:

1. `POST /api/uploads/s3/multipart` — create upload, get `uploadId` + `key`
2. `GET /api/uploads/s3/multipart/:uploadId/:partNumber?key=...` — sign each part
3. Upload each chunk (50 MB per `MULTIPART_CHUNK_SIZE`) directly to the presigned URL
4. `POST /api/uploads/s3/multipart/:uploadId/complete` — finalize with parts manifest
5. `POST /api/uploads/complete` — record in database

Aborted multipart uploads can be cleaned up via `DELETE /api/uploads/s3/multipart/:uploadId?key=...`. In-progress parts can be listed via `GET /api/uploads/s3/multipart/:uploadId?key=...` for resumption.

**Multipart session ownership:** initiation binds the S3-issued `uploadId` to the initiating user and the server-generated key in a bounded, process-local store (`apps/api/src/services/multipart-upload-ownership.ts`). Each follow-up — signing a part, listing parts, completing, aborting — must present that exact `uploadId` as that exact user with that exact key, and anything else (unknown, expired, another user, another key) gets the same non-leaking `404 NOT_FOUND` before any S3 call is made. There is no admin or creator-manager override on follow-ups: only the initiating user can finish or cancel an upload. A successful complete or abort consumes the binding; a failed S3 call keeps it so the initiator can retry. Bindings expire 24 hours after initiation regardless of activity and are capped at 10,000 entries, evicting the oldest. Because the store is process-local, an API restart or a different instance treats earlier sessions as unknown and never falls back to authorizing by key alone; the orphan cleanup below removes the abandoned bucket state.

**Legacy direct-upload path (local development only):** Client sends the file as multipart form data to `POST /api/content/:id/upload?field=media|thumbnail|captions`. Small images and captions are buffered and scanned before storage; media streams are scanned within the configured byte limit before the API streams them to local disk. Caption upload is video-only and validates the same WebVTT magic before scanning and storage. Browsers' empty or `application/octet-stream` MIME declarations are accepted only for a `.vtt` filename whose bytes pass validation; stored captions always use `text/vtt; charset=utf-8`. This path is only reachable when S3 is unavailable.

**Orphan cleanup:** a daily pg-boss cron job (`storage/cleanup-incomplete-uploads`, 3 AM) aborts incomplete multipart uploads ≥24h old, preferring the Garage Admin API and falling back to S3 `ListMultipartUploads` + `AbortMultipartUpload`.

### Media Streaming

Media, thumbnails, and captions use access-checked API endpoints. With `MEDIA_ORIGIN_URL` unset they stream directly from the storage backend as before. When it is set (and `STORAGE_TYPE=s3`), each endpoint first completes its existing authentication, draft, and subscription checks, verifies the object with `HEAD`, then returns `302 Found` to a short-lived presigned GET signed against that isolated origin. Signed GETs carry explicit MIME and sanitized inline-disposition overrides. Private redirects use `Cache-Control: no-store` and `Vary: Cookie`; public redirects use `private, max-age=60` (or half the TTL when shorter). Production serves the isolated origin through the `storage.s-nc.org` Caddy block with `default-src 'none'; sandbox`, `nosniff`, cross-origin CORP, and single-owner CORS for `https://s-nc.org` and `https://s-nc.tv`; host-only Better Auth cookies are never sent there. Players use anonymous CORS (`crossOrigin=""`), never `use-credentials`.

The endpoints are:

- `GET /api/content/:id/media` -- streams the main media file. Gated content requires access check (returns 401 for guests, 403 for users without a subscription). Cache: `private, max-age=3600`.
- `GET /api/content/:id/thumbnail` -- streams the thumbnail image. No access check (always public). Cache: `public, max-age=86400`.
- `GET /api/content/:id/captions` -- streams WebVTT as `text/vtt; charset=utf-8` with `X-Content-Type-Options: nosniff`. It enforces draft access and the same subscriber 401/403 gate as media. Cache: `private, max-age=3600` for drafts and subscriber content; `public, max-age=3600` for public published content.

The `streamFile` helper in `apps/api/src/lib/file-utils.ts` performs the optional redirect or downloads from storage, infers MIME type from the file extension, and sets `Content-Type`, `Content-Length`, `Content-Disposition`, and `Cache-Control` headers for direct responses. Caption redirects explicitly use `text/vtt; charset=utf-8`.

Content responses never expose raw storage keys. The `resolveContentUrls` helper in `apps/api/src/lib/content-helpers.ts` maps `mediaKey` to `/api/content/{id}/media`, `thumbnailKey` to `/api/content/{id}/thumbnail`, and `captionsKey` to `/api/content/{id}/captions`. Each URL carries an `updatedAt` cache-bust token. `captionsLanguage` defaults to `en` in responses when a track exists without an explicit language.

## Routes

All content routes are mounted under `/api/content`. Upload routes are mounted under `/api/uploads`.

### Content CRUD (`apps/api/src/routes/content.routes.ts`)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `GET` | `/api/content` | Optional | Published content feed with cursor pagination. Filters: `type`, `creatorId`. Excludes video/audio without `mediaKey`. |
| `POST` | `/api/content` | Required | Create content draft. Requires `manageContent` permission on the target creator. |
| `GET` | `/api/content/drafts` | Required | List unpublished drafts for a creator. Requires `manageContent` permission. |
| `GET` | `/api/content/by-creator/:creatorIdentifier/:contentIdentifier` | Optional | Resolve content by creator handle/ID + content slug/ID. Draft access enforced. |
| `GET` | `/api/content/:id` | Optional | Get content by ID. Draft access enforced. Gated content has `mediaUrl`/`captionsUrl`/`body` nullified. |
| `PATCH` | `/api/content/:id` | Required | Update content metadata. Can `clearThumbnail`/`clearMedia`/`clearCaptions` to delete files and `captionsLanguage` to set a video track's language. Slug regenerated on title change. |
| `DELETE` | `/api/content/:id` | Required | Soft-delete content and remove storage files. |
| `POST` | `/api/content/:id/publish` | Required | Publish a draft. Rejects if already published, if video/audio lacks media, or if written content lacks body text. |
| `POST` | `/api/content/:id/unpublish` | Required | Revert to draft. Rejects if already a draft. |

### Content Media (`apps/api/src/routes/content-media.routes.ts`)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `POST` | `/api/content/:id/upload?field=media\|thumbnail\|captions` | Required | Legacy file upload (local storage). Validates MIME type, file size, and WebVTT bytes for captions. Captions are video-only. |
| `GET` | `/api/content/:id/media` | Optional | Stream media file. Access-gated for `"subscribers"` visibility. |
| `GET` | `/api/content/:id/thumbnail` | None | Stream thumbnail image. Always public. |
| `GET` | `/api/content/:id/captions` | Optional | Stream WebVTT. Enforces draft and subscriber access. |

### Uploads (`apps/api/src/routes/upload.routes.ts`)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `POST` | `/api/uploads/presign` | Required | Get presigned PUT URL for direct-to-S3 upload. 503 if S3 not configured. |
| `POST` | `/api/uploads/s3/multipart` | Required | Create S3 multipart upload. Binds the upload to the initiating user. |
| `GET` | `/api/uploads/s3/multipart/:uploadId/:partNumber?key=...` | Required, initiating user | Sign a multipart part. |
| `POST` | `/api/uploads/s3/multipart/:uploadId/complete` | Required, initiating user | Complete multipart upload (parts manifest). |
| `DELETE` | `/api/uploads/s3/multipart/:uploadId?key=...` | Required, initiating user | Abort multipart upload. |
| `GET` | `/api/uploads/s3/multipart/:uploadId?key=...` | Required, initiating user | List uploaded parts (for resumption). |
| `POST` | `/api/uploads/complete` | Required | Record upload in DB after direct-to-storage upload. Verifies file via HEAD, enforces size limits, deletes old file if replacing. |

### tus hooks (`apps/api/src/routes/tusd-hooks.routes.ts`)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `POST` | `/api/tusd/hooks?secret=…` | `TUSD_HOOK_SECRET` shared secret, then forwarded session headers | Internal tusd webhook dispatch; production Caddy returns 404 for public requests to `/api/tusd/*`. The shared secret authenticates tusd as the caller (compared in constant time; required at API startup in production). `pre-create` authorizes the target and validates purpose, MIME type, and declared size before upload creation; `post-finish` rechecks the user and `tus/<id>` object before copying to the canonical key, runs `completeUploadFlow` to enforce stored MIME type and actual size, and deletes the tus source and `.info` sidecar after success or a validated refusal; `post-terminate` logs the event. |

Upload routes handle both content files and creator profile images. The `purpose` field (`content-media`, `content-thumbnail`, `content-captions`, `creator-avatar`, `creator-banner`, `playout-media`) determines the selected upload path and DB update target. See [creators.md](creators.md) for creator-specific upload context.

## Schema

### `content` table (`apps/api/src/db/schema/content.schema.ts`)

| Column | Type | Notes |
|--------|------|-------|
| `id` | `text` PK | UUID, generated at creation |
| `creator_id` | `text` FK | References `creator_profiles.id`, CASCADE delete |
| `type` | `text` | `"video"`, `"audio"`, or `"written"` |
| `title` | `text` NOT NULL | Max 200 characters |
| `slug` | `text` | Auto-generated, unique per creator |
| `body` | `text` | Written content body. Max 50,000 characters (nullable) |
| `description` | `text` | Max 2000 characters (nullable) |
| `visibility` | `text` | `"public"` (default) or `"subscribers"` |
| `source_type` | `text` | `"upload"` (default) or `"stream-recording"` |
| `thumbnail_key` | `text` | Storage key for thumbnail image (nullable) |
| `media_key` | `text` | Storage key for media file (nullable) |
| `captions_key` | `text` | Storage key for a video's WebVTT caption track (nullable) |
| `captions_language` | `text` | Caption track's short BCP-47 language tag (nullable) |
| `published_at` | `timestamptz` | Null = draft, set = published |
| `deleted_at` | `timestamptz` | Soft-delete timestamp (nullable) |
| `dmca_disabled_at` | `timestamptz` | DMCA-specific disablement timestamp (nullable); paired with `deleted_at` during a hold |
| `created_at` | `timestamptz` | Auto-set |
| `updated_at` | `timestamptz` | Updated on every mutation |

**Indexes:**

- `content_creator_active_idx` on `(creator_id, deleted_at)` -- active content per creator
- `content_type_active_idx` on `(type, deleted_at)` -- filter by type
- `content_feed_idx` on `(visibility, deleted_at, published_at)` -- feed queries
- `content_creator_slug_idx` UNIQUE on `(creator_id, slug)` -- slug uniqueness per creator

### Shared types (`packages/shared/src/content.ts`)

- `ContentType`: `"video" | "audio" | "written"`
- `Visibility`: `"public" | "subscribers"`
- `ContentStatus`: `"draft" | "published"` (derived via `getContentStatus()`)
- `SourceType`: `"upload" | "stream-recording"` (from `packages/shared/src/uploads.ts`)
- `CreateContentSchema` / `UpdateContentSchema` -- Zod validation schemas
- `ContentResponseSchema` / `FeedItemSchema` / `FeedResponseSchema` -- API response schemas with cursor pagination
- `MAX_TITLE_LENGTH`: 200, `MAX_DESCRIPTION_LENGTH`: 2000, `MAX_BODY_LENGTH`: 50,000 (UTF-16 code units, the unit a textarea's `maxLength` counts)
- `CaptionsLanguageSchema` / `CAPTIONS_LANGUAGE_REGEX`: short BCP-47 tags such as `en`, `es`, and `en-US`, capped at 16 characters
- `isValidWebVtt`: validates exact `WEBVTT` magic after an optional UTF-8 BOM, followed by EOF, space, tab, CR, or LF

## Configuration

### Storage provider (`apps/api/src/config.ts`, `apps/api/src/storage/index.ts`)

| Env var | Default | Description |
|---------|---------|-------------|
| `STORAGE_TYPE` | `"local"` | `"local"` or `"s3"` |
| `STORAGE_LOCAL_DIR` | `"./uploads"` | Local filesystem base directory |
| `S3_ENDPOINT` | -- | S3-compatible endpoint URL (required when `STORAGE_TYPE=s3`) |
| `S3_REGION` | `"garage"` | S3 region (defaults to `"garage"` for Garage S3-compatible storage) |
| `S3_BUCKET` | -- | Bucket name (required when `STORAGE_TYPE=s3`) |
| `S3_ACCESS_KEY_ID` | -- | Access key (required when `STORAGE_TYPE=s3`) |
| `S3_SECRET_ACCESS_KEY` | -- | Secret key (required when `STORAGE_TYPE=s3`) |
| `MEDIA_ORIGIN_URL` | unset | Optional isolated HTTP(S) origin for presigned raw-media redirects; requires S3, an origin-only URL distinct from `BETTER_AUTH_URL`, and non-loopback HTTPS in production |
| `MEDIA_ORIGIN_SIGNED_TTL_SECONDS` | `300` | Presigned GET lifetime, bounded to 30–3600 seconds |
| `CLAMAV_HOST` | unset | Optional ClamAV daemon hostname/IP; unset disables scanning entirely |
| `CLAMAV_PORT` | `3310` | ClamAV TCP port |
| `CLAMAV_TIMEOUT_MS` | `30000` | Whole-connection scan timeout |
| `CLAMAV_MAX_SCAN_BYTES` | `26214400` | 25 MiB scan ceiling; must be `<= clamd.conf StreamMaxLength` |

The S3 client uses `forcePathStyle: true` for Garage compatibility. A single `S3Client` instance is shared between the `StorageProvider` and `S3MultipartService` singletons; an optional dedicated signing-only client is bound to `MEDIA_ORIGIN_URL` for reads.

### File validation (`packages/shared/src/storage.ts`)

**ACCEPTED_MIME_TYPES:**

| Category | Types |
|----------|-------|
| video | `video/mp4`, `video/webm`, `video/quicktime` |
| audio | `audio/mpeg`, `audio/wav`, `audio/flac`, `audio/ogg`, `audio/aac` |
| image | `image/jpeg`, `image/png`, `image/webp` |
| captions | `text/vtt` |

**MAX_FILE_SIZES:**

| Category | Limit |
|----------|-------|
| video | 20 GB |
| audio | 500 MB |
| image | 10 MB |
| captions | 2 MiB |

Thumbnails always use image constraints regardless of content type. Captions are accepted only for video content.

### Multipart upload thresholds (`packages/shared/src/uploads.ts`)

| Constant | Value | Description |
|----------|-------|-------------|
| `MULTIPART_THRESHOLD` | 50 MB | Files above this size use multipart upload |
| `MULTIPART_CHUNK_SIZE` | 50 MB | Size of each part in a multipart upload |

Media presigned URLs expire after 3600 seconds (1 hour). Captions and other small-file presigned URLs expire after 300 seconds (5 minutes), configured in `upload.routes.ts` as `PRESIGN_EXPIRY_SECONDS`.

## Key Decisions

- **Storage keys, not URLs, in the database.** The `mediaKey`, `thumbnailKey`, and `captionsKey` columns store storage-provider-agnostic keys (e.g., `content/{id}/media/filename.mp4`). The `resolveContentUrls` helper maps these to serving URLs at response time, decoupling storage layout from the API contract.

- **Authorization on the primary origin, optional isolated-origin reads.** Every raw-media request passes the existing API access checks before direct streaming or a short-lived presigned redirect. Configuring `MEDIA_ORIGIN_URL` keeps raw user bytes off the application cookie origin without moving authorization decisions to Garage.

- **Direct-to-S3 for writes, verified server-owned keys for inline reads.** Uploads bypass the API server by using presigned URLs, avoiding memory pressure from large files. Inline image/caption completion downloads and validates/scans once, then persists to a server-controlled key; large media is scanned from the worker's existing download before media processing.

- **Dual upload paths with automatic detection.** The `UploadProvider` probes S3 availability and falls back to legacy multipart form upload transparently. This lets the same client code work in both local development and production.

- **Soft-delete for content, hard-delete for files.** Content rows are soft-deleted via `deletedAt` to allow potential recovery. Storage files (media, thumbnail, and captions) are hard-deleted immediately to reclaim space. Caption replacement, `clearCaptions`, and video media removal also delete the prior caption object.

- **Creator team permission model.** Content ownership is checked via `requireCreatorPermission(userId, creatorId, "manageContent")` rather than a direct user-content FK. A creator is an entity with team members, not a single user. See [creators.md](creators.md) for the creator team model.

- **Feed excludes incomplete media content.** The feed query has a belt-and-suspenders filter: `type = "written" OR mediaKey IS NOT NULL`. This prevents video/audio items without uploaded media from appearing in the feed even if somehow published.

## Gotchas

- **Local storage does not support presigned uploads.** `getPresignedUploadUrl` returns a 501 error on the local provider. The client detects this and falls back to legacy upload. Direct-to-storage upload routes (`/api/uploads/presign`, `/api/uploads/s3/*`) return 503 when S3 is not configured.

- **The `complete` endpoint does double-duty.** `POST /api/uploads/complete` handles both content uploads and creator profile image uploads. The `purpose` field drives which DB table gets updated. Key prefix validation ensures the key matches the expected path for the purpose.

- **Written content cannot have media uploads, and only video can have captions.** Calling the legacy upload endpoint with `field=media` on written content or `field=captions` on audio/written content throws a `ValidationError`. The presign path enforces the same caption restriction.

- **Draft content returns 404, not 403.** `requireDraftAccess` throws `NotFoundError` for unauthorized users to avoid revealing that a draft exists. Only admins and the creator's team members (any role) can see drafts.

- **Slug collisions are handled silently.** `generateUniqueSlug` appends a numeric suffix when a slug already exists for the same creator. Renaming content re-generates the slug, which could change the public URL.

- **The upload context probes S3 once per session.** The `s3AvailableRef` in `UploadProvider` caches the result of the first presign attempt. If S3 becomes available mid-session (unlikely but possible during development), the client continues using the legacy path until page reload.

- **Multipart completion has retry logic.** The `completeUpload` call after S3 upload success retries up to 3 times with exponential backoff (1s, 2s, 4s). This guards against transient network errors between the client and API when recording the upload.

- **Storage file deletion is best-effort.** Failed storage deletions (during content update, delete, or file replacement) are logged as warnings but do not fail the request. Orphaned files may accumulate.

- **Direct-S3 multipart presign TTL remains a residual race.** For direct-S3 multipart `content-media`/`playout-media` uploads where the worker scans a downloaded copy, the client's presigned PUT remains valid until expiry, so keep presign TTLs bounded; tus uploads avoid this residual because tusd writes under `tus/` and the server copies to the canonical key.
