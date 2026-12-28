---
id: "ga2qzxax-add-webvtt-captions-upload-serving-and-vidstack-track-rendering-for-video-content"
title: "Add WebVTT captions upload, serving, and Vidstack Track rendering for video content"
created: "2026-12-28T21:52:56Z"
updated: "2026-12-28T21:52:56Z"
workflow: "dev"
tags: ["review","integration"]
surfaces: ["api","ui","schema","docs"]
stage: "implementing"
parent: "p3j4bdr8-wave-2-gate-b-pre-public-upload-dmca-512-workflow-upload-malware-scan-and-captions"
kind: "story"
domain: ["content"]
---
## Intent

Implement WCAG 2.2 AA / CTL-PLT-21 prerecorded video captions support (`W2-B1`, child of Gate B): allow creators to attach an optional WebVTT (`.vtt`) caption track to video content, serve it under the same draft & subscriber access controls as the video itself, and render it via Vidstack `<Track>` in both `VideoPlayer` (inline/editor) and `GlobalPlayerInner` (public consumption).

## Acceptance

- A1. Schema & shared contracts: add nullable `captionsKey` (`captions_key`) and `captionsLanguage` (`captions_language`, BCP-47 tag e.g. `en`, `es`, `en-US`) columns on `content` in `apps/api/src/db/schema/content.schema.ts` with a Drizzle-generated migration (`drizzle-kit`); extend `packages/shared` (`UPLOAD_PURPOSES` with `"content-captions"`, `ACCEPTED_MIME_TYPES.captions = ["text/vtt"]`, `MAX_FILE_SIZES.captions` 2 MiB, `ContentResponseSchema` with `captionsUrl: z.string().nullable()` and `captionsLanguage: z.string().nullable()`, `UpdateContentSchema` with `clearCaptions?: boolean` and `captionsLanguage?: string`).
- A2. API upload, validation & gated serving:
  - Support `"content-captions"` in `upload-completion.ts` and `upload.routes.ts`, AND `field=captions` in `POST /api/content/:id/upload` (rejecting non-video content, enforcing `text/vtt` MIME + magic header validation starting with `WEBVTT` after optional UTF-8 BOM followed by EOF/whitespace so arbitrary HTML/JS cannot be served as captions, and enforcing size cap).
  - Add `GET /api/content/:id/captions` in `content-media.routes.ts` returning `Content-Type: text/vtt; charset=utf-8`, `X-Content-Type-Options: nosniff`, enforcing `requireDraftAccess` and `checkContentAccess` for `subscribers` visibility (same gate as `GET /:id/media`), and nullify `captionsUrl` alongside `mediaUrl` in `applyContentGate` when access is denied.
  - Wire `CONTENT_FEED_COLUMNS` and `resolveContentUrls` (`?v=<updatedAt>` cache-bust), support `clearCaptions` and `captionsLanguage` updates in `PATCH /api/content/:id`, and clean up stored caption keys on replace/clear/delete.
- A3. Web player & creator editor:
  - Extend `VideoPlayerProps` and `MediaMetadata` (`GlobalPlayerContext`) with optional `captionsUrl` & `captionsLanguage`; render Vidstack `<Track src={captionsUrl} kind="captions" label={...} lang={captionsLanguage} default={false} />` inside `<MediaProvider>` in both `VideoPlayer` and `GlobalPlayerInner` (preserving SSR safety and lazy loading). Pass `item.captionsUrl` & `item.captionsLanguage` from `VideoDetail` and `VideoDetailView`.
  - Add creator captions upload/replace/remove controls (`.vtt` file input, optional language selector/input) in `VideoDetail` (editing mode) & `useContentManagement`, using semantic CSS tokens only (`color-leaks.test.ts` green).
- A4. Verification & docs: unit tests (shared schemas, WEBVTT magic validation, upload/serving/gating, `VideoPlayer`, `GlobalPlayerInner`, `VideoDetail`), live-Postgres integration test covering captions upload, invalid non-WEBVTT rejection, gated serving (401/403 for unauthenticated/unsubscribed, 200 for subscriber/public), and `clearCaptions` cleanup; update `docs/content-and-media.md` (or relevant content/media doc) and `apps/web/src/routes/accessibility.tsx` if needed; `tests`, `integration`, `migrations`, `platform-lint`, and `doc-links` pass.
