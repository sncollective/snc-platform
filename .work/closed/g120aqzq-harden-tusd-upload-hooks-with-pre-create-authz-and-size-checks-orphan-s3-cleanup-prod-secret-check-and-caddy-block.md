---
id: "g120aqzq-harden-tusd-upload-hooks-with-pre-create-authz-and-size-checks-orphan-s3-cleanup-prod-secret-check-and-caddy-block"
title: "Harden tusd upload hooks with pre-create authz and size checks, orphan S3 cleanup, prod secret check, and Caddy block"
created: "2026-12-26T13:40:24Z"
updated: "2026-12-26T15:35:39Z"
tags: ["security","bug","integration"]
surfaces: ["api","code"]
stage: "done"
release: "0.5.0"
kind: "story"
domain: ["content","ops"]
---
## Intent

Close three related upload-abuse and storage-safety bugs in the tusd upload pipeline:
1. `pre-create` only verifies a valid session and defers ownership, size, and MIME validation to `post-finish`, allowing any signed-in user to stream up to 20 GiB into Garage S3 before rejection; on rejection, `post-finish` returns `200 {}` without deleting the orphaned `tus/<id>` object.
2. `PURPOSE_CATEGORY["content-media"]` maps to `"media"`, which has no entry in `MAX_FILE_SIZES` (`packages/shared/src/storage.ts`), silently disabling post-upload size enforcement for `content-media`.
3. `TUSD_HOOK_SECRET` is omitted from `apps/api/src/config.ts` production startup checks, and `deploy/Caddyfile.prod.example` proxies `/api/*` without blocking `/api/tusd/*`.

## Acceptance

- A1. `handlePreCreate` in `apps/api/src/routes/tusd-hooks.routes.ts` hydrates auth context and verifies `verifyOwnership(...)` (returning `rejectUpload(403, ...)` or `404` on denial), validates `filetype` / MIME against the purpose's allowed types, and rejects uploads whose declared `Event.Upload.Size` exceeds the maximum allowed size for that purpose/category (or is missing/invalid when size is not deferred).
- A2. Fix `MAX_FILE_SIZES` / `upload-completion.ts` for `"content-media"` so size limits are genuinely enforced (either derive `"video"` vs `"audio"` from MIME type or define explicit `"media"` limit aligned with `MAX_FILE_SIZES.video` / `audio`, enforced in both `pre-create` and `completeUploadFlow`).
- A3. In `handlePostFinish`, whenever ownership, validation, or completion fails on a validated `tus/<id>` object, best-effort delete the orphaned `tus/<id>` object (and its `.info` sidecar if present) from S3 before returning (logging any cleanup failure without leaking secrets).
- A4. Add `TUSD_HOOK_SECRET` to the `NODE_ENV === "production"` required-secrets check in `apps/api/src/config.ts`.
- A5. Update `deploy/Caddyfile.prod.example` to block `/api/tusd/*` with `respond 404` in every site block that proxies `/api/*`.
- A6. Unit and integration tests cover `pre-create` ownership denial, size-limit enforcement for `content-media`, orphan `tus/<id>` deletion on rejected `post-finish`, and `parseConfig` rejecting missing `TUSD_HOOK_SECRET` in `production`.

## Boundaries

- Do not touch live production Caddy configs directly (the live operator host check remains tracked by its existing operator task).
- Preserve all existing passing `tusd-hook-authorization` and multipart upload tests.
