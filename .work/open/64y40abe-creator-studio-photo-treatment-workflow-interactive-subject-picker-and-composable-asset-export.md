---
id: "64y40abe-creator-studio-photo-treatment-workflow-interactive-subject-picker-and-composable-asset-export"
title: "Creator Studio photo-treatment workflow, interactive subject picker, and composable asset export"
created: "2026-12-16T23:00:29Z"
updated: "2026-12-17T23:16:01Z"
workflow: "dev"
tags: ["design-review"]
surfaces: ["ui","api","press"]
stage: "implementing"
parent: "hjd3trga-research-review-and-absorb-snc-records-rembg-and-printmaking-photo-treatment-pipeline"
kind: "feature"
domain: ["content","press","creators"]
depends_on: ["8e7gpgvk-photo-treatment-pg-boss-queues-lan-worker-bridge-garage-s3-layer-storage-and-api-routes"]
---
## Intent

Build the creator-facing photo-treatment workflow in `@snc/web` so authorized creator `owner`/`editor` users can run palette-driven printmaking treatments on their press photos, optionally open an interactive subject-inclusion picker (`detect-candidates` / `segment-from-prompts` / editable mask round-trip), inspect composable raster layers and download attachment-only vector SVGs, and explicitly choose whether to attach staged outputs to a press kit without clobbering human layout tools. Claims parent epic Acceptance **A5** (creator workflow).

## Boundaries

- Owns `apps/web/` creator manage UI routes/components/styles (`color-leaks.test.ts` clean) and Vitest UI/interaction tests, plus minimal `@snc/api` read/view-model adjustments only if strictly needed by the UI contract.
- Does NOT build the full multi-color band palette editor UI, wordmark slot, custom print PDF overrides, or designer ZIP asset-kit export (parked in `r2ka8s4k`).
- Never auto-publishes or overwrites live creator press kits — treated outputs remain staged creator assets until an authorized human explicitly selects and attaches them.
- Never renders user/worker SVG outputs inline in public or manage DOM (downloadable attachment links only; raster previews use PNG/WebP).

## Acceptance

- **A1 — Treatment trigger, palette/recipe controls & surface-tier guardrails:** Authorized creator `owner`/`editor` can trigger photo-treatment jobs from the creator press/media manage surface with band palette selection, medium/cut/matte controls, bounded `TreatmentDials`, surface tier selection (`print_vinyl_12in`, `print_promo_hero`, `print_spot_cutout`, `web_responsive`), and enforced continuous-tone `web_safe_fallback` selection when targeting `web_responsive` with a 1-bit/halftone medium.
- **A2 — Interactive subject-inclusion picker & editable mask round-trip:** Provides an optional **"Adjust Cutout"** flow calling Child 3's `detect-candidates` and `segment-from-prompts` endpoints so creators can toggle detected subjects (`Person`, `Guitar`, `Drums`, `Cymbal`, `Microphone`, `Cat`) or click `+/-` points, plus direct download/re-upload of `active_mask.png`, reusing the cached human-confirmed mask across downstream print mediums without re-running Stage 1.
- **A3 — Composable asset preview, attachment-only SVG download & anti-clobber explicit attach:** Displays async job status/errors, previews composable raster layers (`subject_cutout`, `silhouette_halo`, `paper_box`, `active_mask`) and `snc.look-recipe/v1` metadata, exposes vector SVGs strictly as attachment downloads (zero inline `<svg>` injection), and requires an explicit creator action to attach any staged asset to a press kit.
- **A4 — Semantic CSS token discipline & UI verification:** Uses route-resolved semantic CSS tokens in both modes (`color-leaks.test.ts` passing) and ships Vitest component/interaction tests covering auth gating, web-safe fallback enforcement, subject-picker toggles + mask upload round-trip, attachment-only SVG links, and anti-clobber staging.

## Design

### 1. Minimal `@snc/shared` and `@snc/api` Contract Additions

Child 3 (`8e7gpgvk`) already ships `/api/creators/:creatorId/photo-treatments/{palettes,segment,jobs}` and `/assets/:assetId/{candidates,prompts,mask}`. Five targeted, backwards-compatible additions close every UI contract gap without touching database migrations or the Python worker:

1. **Composable layer scope & forward-compatibility (`packages/shared/src/photo-treatment-api.ts`):**
   - Today's `Worker._treat` emits `subject_cutout`, `manifest`, and `cutout_svg`; `completeTreatment` stores `subject_cutout`, `active_mask`, `cutout_svg`, and `manifest` (silhouette matte is currently composited into `subject_cutout`, and `emit_paper_box` is CLI-only; worker changes are outside `64y40abe`'s stated boundaries).
   - Keep `PhotoTreatmentWorkerArtifactSchema` and `completeTreatment` unchanged so we never declare a dead worker producer. Extend `PhotoTreatmentStoredArtifactSchema.kind` additively with optional `"silhouette_halo"` and `"paper_box"` so `TreatmentOutputInspector` renders today's live layers (`subject_cutout`, `active_mask`) and automatically previews/attaches `silhouette_halo` and `paper_box` layers once a follow-up worker item emits them (parked separately to account for worker composition + 32-artifact/byte caps).
2. **Explicit subject-picker coordinate frame (`packages/shared/src/photo-treatment-api.ts`, `apps/api/src/jobs/handlers/photo-treatment.ts`, `apps/api/src/services/photo-treatment.ts`):**
   - Worker `segment` jobs (`detect_candidates` and `prompts`) decode source images with `max_px: 1800` after EXIF transpose, and emit `bbox_xyxy` + consume `include_boxes` / `positive_points` / `negative_points` in that decoded working frame `(width, height)`.
   - When a `detectCandidates` or `prompts` segment job completes in `apps/api/src/jobs/handlers/photo-treatment.ts`, capture `{ width, height }` from the worker's `active_mask` artifact declaration (falling back to `subject_cutout`) and persist `workingFrame: { width, height }` on the job's `requestPayload` JSONB (zero schema migration).
   - Expose an additive `workingFrame: { width: number; height: number } | null` on `PhotoMaskStateResponseSchema` (and `PhotoTreatmentJobResponseSchema` callers can read it from mask state): resolved from the latest candidate/prompt job's `requestPayload.workingFrame`, falling back when absent to the source asset's `(width, height)` scaled by `Math.min(1, 1800 / Math.max(width, height))` (or `null` when source dimensions are unknown).
   - UI coordinate mapping uses one pure tested helper (`workingBoxToPercentRect` and `clientPointerToWorkingFrame`) converting normalized pointer coordinates `[0..1]` on the displayed image into `[x * frame.width, y * frame.height]`, with a unit test verifying a `4000 × 3000` (`> 1800px` → `1800 × 1350`) asset.
3. **Single-source dial bounds & typed artifact manifest (`packages/shared/src/photo-treatment.ts`, `packages/shared/src/photo-treatment-api.ts`):**
   - Export `TREATMENT_DIAL_BOUNDS` (`min`, `max`, `step`, `integer`, `nullable`) in `packages/shared/src/photo-treatment.ts` and derive `TreatmentDialsSchema` directly from it so schema validation and UI inputs share one source of truth.
   - Export `PhotoTreatmentArtifactManifestSchema` matching `completeTreatment`'s `snc.photo-treatment-artifact/v1` structure (`schema`, `jobId`, `sourceSha256`, `recipe: LookRecipeSchema`, `resolvedCutProfile`, `resolvedMaskSource`, `resolvedMediumEngine`, `trimBox`, `resolvedMatteColor`, `artifacts`, `worker`).
4. **Job list `op` filter (`packages/shared/src/photo-treatment-api.ts`, `apps/api/src/services/photo-treatment.ts`):**
   - Add optional `op: z.enum(["segment", "treat"]).optional()` to `PhotoTreatmentListQuerySchema` and filter in `listPhotoTreatmentJobs` so the `PressImagePicker` `"Treated"` tab queries `status=completed&op=treat` with offset pagination ("Load more") instead of being crowded out by completed `segment` / candidate / prompt jobs.
5. **Hardened direct active mask download (`apps/api/src/routes/photo-treatment.routes.ts`, `apps/api/src/services/photo-treatment.ts`):**
   - Add `GET /api/creators/:creatorId/photo-treatments/assets/:assetId/mask/download` gated by `requireAuth` and `read(c)` (`viewPrivate`).
   - Resolves `getPhotoMaskState(actor, assetId)` and selects `override?.maskKey ?? segmentation?.activeMaskKey` (`404` when absent).
   - Verifies the resolved key strictly starts with `creators/${profile.id}/press/masks/` or `photo-cache/masks/` before calling `storage.download(key)`.
   - Responds inline with `Content-Type: image/png`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'; sandbox`, and `Cache-Control: private, no-store` — usable directly by `<img>` mask overlays and by `<a href="..." download="active_mask.png">` for human download/edit round-trips. When serving a cached canonical segmentation (no override), the UI displays the cached `modelProfile` + `resolvedCutProfile` badge so the creator knows which cached mask is shown.

### 2. Creator Manage Routing, Canonical Creator Identity & Auth Gating (`apps/web/`)

- **Canonical `creator.id` invariant (fixing handle-URL ownership checks):** Manage navigation constructs URLs from `creator.handle ?? creator.id`, whereas Garage S3 keys use `creators/${profile.id}/press/...`. Every Photo Studio view, `TreatmentOutputInspector`, `PressImagePicker` `"Treated"` tab, and `PressEditor` attach flow MUST use `parentRoute.useLoaderData().creator.id` (the canonical UUID, matching `library.tsx`) for all `isOwnedPressKey(key, creator.id)`, `contentLibraryRawUrl(key, creator.id)`, and `PressImagePicker`/`PressEditor` `creatorId` props. The route `$creatorId` slug is used strictly for TanStack Router navigation paths.
- **New route:** `apps/web/src/routes/creators/$creatorId/manage/photos.tsx` (`/creators/$creatorId/manage/photos`), registered in `MANAGE_ITEMS` in `apps/web/src/routes/creators/$creatorId/manage.tsx` as `{ to: "/photos", label: "Photo studio", creatorPermission: "editProfile" }`, reusing the existing Creator Manage `ContextShell` layout pattern.
- **Search params (`zod/mini`):** optional `assetId?: string` so Media Library or Press Editor can link directly to a specific asset.
- **Auth & permission gating:** inherits `/manage` `beforeLoad` (authenticated creator member or `admin`). Inside the route, computes `canEdit = isAdmin || CREATOR_ROLE_PERMISSIONS[memberRole].editProfile` (`owner`, `editor`, `admin`); non-editing roles (`viewer`) receive a read-only access notice with zero mutation controls rendered.
- **API client module:** `apps/web/src/lib/photo-treatment.ts` wrapping `apiGet`, `apiMutate`, multipart `PUT .../mask` upload, and URL builders using typed `@snc/shared` types.

### 3. Component Architecture (Split by Structural Concern)

All components live under `apps/web/src/components/photo-treatment/` with dedicated `.module.css` files consuming **strictly existing semantic CSS tokens** (`--color-bg`, `--color-bg-elevated`, `--color-surface`, `--color-border`, `--color-text`, `--color-text-muted`, `--color-accent`, `--color-on-accent`, `--color-focus`, `--color-error`, `--color-error-bg`, `--color-success`, `--color-success-bg`, `--color-media-bg`, `--color-on-media`) — **zero raw colors and zero inline hex custom-property injection** (palette swatches render as accessible semantic token chips showing swatch label + hex code, e.g. `Moss · #5E6840`, leaving visual color-picker editing in `r2ka8s4k`).

1. **`PhotoTreatmentStudio` (`photo-treatment-studio.tsx` + `.module.css`):**
   - Reuses existing Creator Manage card/panel conventions (source asset selector + mask status bar, treatment recipe form, staged jobs & output inspector).
   - Loads creator library images (`fetchContentLibraryImages`), saved band palettes (`fetchCreatorBandPalettes`), active mask state (`fetchPhotoMaskState`), and jobs (`fetchPhotoTreatmentJobs`).
   - **Single-list polling & error handling:** polls ONE `GET .../jobs?assetId=...&limit=20` request every `4000ms` **only** while at least one listed job is `queued` or `running` (stopping immediately when idle or unmounted). Surfaces specific actionable notices for `503 PHOTO_TREATMENT_NOT_CONFIGURED`, `429 PHOTO_TREATMENT_IN_FLIGHT_LIMIT` / rate-limit throttling, `MASK_MISSING`, `PROFILE_MODEL_UNAVAILABLE`, `WORKER_MUTEX_BUSY`, and stale `maskOverrideId` `404` (automatically refetching `fetchPhotoMaskState` when an override is missing).
   - **Starter palette bootstrap:** when a creator has zero saved palettes, offers a one-click **"Create starter palette"** button calling `POST .../palettes` with a valid neutral W3C DTCG `snc.band-palette/v1` preset and `isDefault: true` so `resolvePalette` always succeeds.

2. **`TreatmentRecipeForm` (`treatment-recipe-form.tsx` + `.module.css`):**
   - Controls for:
     - **Band Palette** select (`paletteId`), displaying the palette's ordered swatch labels and hex codes as semantic chips.
     - **Surface Tier** (`print_vinyl_12in`, `print_promo_hero`, `print_spot_cutout`, `web_responsive`) displaying `SURFACE_TIER_SPECS[tier]` target px/DPI and clamping `max_px` (`256..maxDimensionPx`).
     - **Print Medium** (`MEDIUM_IDS`), **Medium Color** (`auto` locked for `FIXED_COLOR_MEDIUM_IDS`; `auto` + core tokens + declared palette swatch IDs for `TOKEN_PARAMETERIZED_MEDIUM_IDS`), **Cut Mode** (`CUT_MODES`), **Cut Profile** (`CUT_PROFILES`), **Model Profile** (`MODEL_PROFILES`, default `fast-union`), **Matte Mode** (`none` | `silhouette` | `scrap`), **Matte Color**, **User Seed** (integer `0..2147483647`, default `1`), and **Emit Vector SVG** checkbox (automatically sets `svg_delivery: "attachment_only"` when `tier === "web_responsive"`).
     - **Enforced `web_safe_fallback` guardrail:** evaluates `isMediumWebSafe(medium, dials)` from `@snc/shared`. When `tier === "web_responsive"` and `!isMediumWebSafe(medium, dials)`, renders a required **"Web-safe fallback"** fieldset (`brand-photo`, `sunprint`, `xerox-flyer` + fallback `medium_color`, locking `auto` for `brand-photo`) and blocks submit unless a valid fallback is chosen.
     - **Collapsible "Treatment Dials"** panel driven directly from `TREATMENT_DIAL_BOUNDS` in `@snc/shared` (`alpha_thresh`, `contrast`, `brightness`, `sat`, `period`, `angle`, `dither_algo`, `dither_strength`, `dot_mix`, `plate_drift`, `grow`, `snip`, `jitter`, `spread`, `matte_edge`, `matte_pad`, `matte_tilt`, `matte_scale`, `ra4_halation`) plus **"Reset dials"**.
   - **Deterministic `LookRecipe` assembly:** builds `recipe_id` and `canonical_variant_key` as lowercase ASCII slugs from `<medium>-<cut_mode>-<tier>`, sets `palette_ref` to the selected palette's DTCG `palette.id`, populates `seed_input.source_sha256` from `asset.blobSha256` (validated 64-hex, with server `resolveRecipe` still authoritative), and attaches `maskOverrideId: maskState.override.id` whenever a human-confirmed override is active (displaying confirmation that Stage 1 segmentation will be skipped and the confirmed mask reused across mediums). Client-side form guards use `zod/mini` + shared helpers; server-side `LookRecipeSchema` remains the canonical validator.

3. **`SubjectPickerDialog` (`subject-picker-dialog.tsx` + `.module.css`):**
   - Triggered via **"Adjust Cutout"** button (built on Ark UI `DialogRoot` / `DialogContent`).
   - **Detect subjects:** **"Detect subjects"** button + **"Include instruments & props"** checkbox (`Guitar`, `Drums`, `Cymbal`, `Microphone`, etc.) calling `POST .../assets/:assetId/candidates`, polling via single-list refresh until completion, and distinguishing `"Detecting subjects…"` from `"No subjects detected in this photo"`.
   - **Interactive overlay + keyboard-accessible controls (aligned with real SAM prompt semantics):**
     - Displays the source image (`contentLibraryRawUrl(asset.storageKey, creatorId)`) overlaid with detected candidate boxes positioned via `workingBoxToPercentRect(candidate.bbox_xyxy, workingFrame)` and point markers (`+` include / `-` exclude).
     - Pointer mode switcher: `Select subjects`, `Add include (+) point`, `Add exclude (-) point` (converting pointer clicks via `clientPointerToWorkingFrame` into the worker's working frame; point placement disabled when `workingFrame` is unavailable).
     - Candidate checkboxes are explicitly labeled **"Included subjects"** (matching the real SAM worker, which consumes `include_boxes` + `positive_points` + `negative_points` and ignores `exclude_boxes`). **"Apply cutout"** requires at least one included subject box OR at least one positive point (`include_boxes.length > 0 || positive_points.length > 0`) so deselecting all subjects never silently falls back to defaults.
     - Toggleable semi-transparent **Active mask preview** (`<img>` pointing at `GET .../mask/download`, cache-busted by `override?.maskSha256 ?? segmentation?.id`).
     - After a prompted job completes, refetches `fetchPhotoMaskState`: if `job.maskOverrideId === null` (a newer human upload won the race in `completePromptedSegment`), informs the creator that the newer uploaded mask was kept.
   - **Editable mask round-trip:**
     - **"Download `active_mask.png`"** (`<a href=".../mask/download" download="active_mask.png">`), enabled whenever `override || segmentation` exists.
     - **"Upload edited mask (.png)"** (`<input type="file" accept="image/png">`, client 16 MiB validation) calling `PUT .../assets/:assetId/mask` via multipart `FormData`.
     - **"Reset override"** calling `DELETE .../assets/:assetId/mask` when `override !== null`.

4. **`TreatmentOutputInspector` (`treatment-output-inspector.tsx` + `.module.css`):**
   - Displays staged job list (`Queued`, `Running`, `Completed`, `Failed` badges + typed failure diagnostics).
   - For the selected completed job:
     - **Composable raster layer gallery:** renders all raster artifacts present on `job.artifacts` (`subject_cutout`, `active_mask`, plus forward-compatible `silhouette_halo` and `paper_box`) via `<img>` against `/api/creators/:creatorId/photo-treatments/jobs/:jobId/artifacts/:index`, with semantic backdrop toggle (`Default`, `Elevated`, `Dark media`), pixel dimensions, byte size, and PNG download link.
     - **Recipe & resolution metadata:** renders primary recipe/resolution details immediately from `PhotoTreatmentJobResponse` (`requestPayload.recipe`, `resolvedCutProfile`, `resolvedMaskSource`, `resolvedMediumEngine`) with zero extra fetch, plus an optional **"Inspect manifest JSON"** action that fetches and validates the `manifest` artifact through `PhotoTreatmentArtifactManifestSchema` (showing `trimBox`, `resolvedMatteColor`, and a JSON download link).
     - **Attachment-only vector SVG downloads:** every `cutout_svg` artifact renders strictly as `<a href="/api/creators/:creatorId/photo-treatments/jobs/:jobId/artifacts/:index" download={artifact.fileName}>Download SVG</a>` with `"Attachment download only"` label — zero inline `<svg>`, zero `dangerouslySetInnerHTML`, zero `<img src="*.svg">`, `<object>`, or `<iframe>`.
     - **Anti-clobber explicit Press attach:** for attachable raster layers (`isOwnedPressKey(artifact.key, canonicalCreatorId)` — allowing `subject_cutout`, `silhouette_halo`, `paper_box` and rejecting `active_mask`, `manifest`, `cutout_svg`), provides an explicit **"Attach to press kit…"** slot selector (`Banner`, `About`, `Gallery`) navigating to `/creators/$creatorSlug/manage/press?attachKey=<key>&attachSlot=<slot>`.

### 4. Press Editor & `PressImagePicker` Explicit Attach Integration

- **`PressImagePicker` (`apps/web/src/components/press/press-image-picker.tsx`):**
  - Accepts canonical `creatorId` (UUID), optional `initialKey?: string` (opening straight to `step: "crop"` for a deep-linked staged asset), and adds a third source tab **"Treated"**.
  - The **"Treated"** tab loads `GET /api/creators/:creatorId/photo-treatments/jobs?status=completed&op=treat&limit=24&offset=...` with offset pagination ("Load more"), filters artifacts to `isOwnedPressKey(artifact.key, creatorId)`, renders raster previews via `/artifacts/:index`, and sends the selected `artifact.key` through the standard `PressCropEditor` → alt text / credit → draft `onApply` workflow.
- **`ManagePressPage` (`press.tsx`) & `PressEditor` (`-press-editor.tsx`):**
  - `press.tsx` passes canonical `parentRoute.useLoaderData().creator.id` to `PressEditor` (fixing handle-URL key resolution) and validates optional `attachKey` + `attachSlot` (`banner` | `about` | `gallery`) search params with `zod/mini`.
  - When `attachKey` satisfies `isOwnedPressKey(attachKey, canonicalCreatorId)`, `PressEditor` switches to the matching editor tab and opens `PressImagePicker` at `step: "crop"` with `initialKey={attachKey}`. Never auto-saves or auto-publishes live press pages.

### 5. Verification Plan

- **Shared & API tests (`packages/shared/tests/`, `apps/api/tests/`):**
  - `TREATMENT_DIAL_BOUNDS` parity with `TreatmentDialsSchema`, `PhotoTreatmentArtifactManifestSchema`, and `PhotoMaskStateResponseSchema` (`workingFrame`).
  - `GET .../assets/:assetId/mask/download` route/service tests (override precedence, segmentation fallback, prefix assertion, CSP `default-src 'none'; sandbox` + `nosniff`, 404 when absent, foreign-creator refusal) + `GET .../jobs?op=treat` filter + candidate job `workingFrame` capture.
- **Web unit & interaction tests (`apps/web/tests/unit/`):**
  - `photo-treatment-studio.test.tsx`: auth gating (`viewer` denied vs `owner`/`editor` allowed), handle-URL vs canonical `creator.id` ownership checks, starter palette bootstrap (`isDefault: true`), `web_responsive` + 1-bit/halftone `web_safe_fallback` enforcement, single-list polling, `503`/`429`/stale-override error handling, and anti-clobber staging (never calls `updatePressConfig`).
  - `subject-picker-dialog.test.tsx`: `detect-candidates` flow (including empty-candidates vs running state), working-frame coordinate mapping on a `4000 × 3000` (`> 1800px`) asset, included-subject toggles + `+/-` point placement, requiring `>= 1` include box or positive point before enabling Apply, `segment-from-prompts` dispatch + superseded-override notice, `active_mask.png` download href, PNG mask upload (`PUT .../mask`) + override reset, and reusing `maskOverrideId` on treatment submit.
  - `treatment-output-inspector.test.tsx`: composable raster previews (`subject_cutout`, `active_mask`, plus forward-compatible `silhouette_halo` and `paper_box`), job metadata + `PhotoTreatmentArtifactManifestSchema` inspection, strictly attachment-only SVG links (zero inline `<svg>` / `<img src="*.svg">`), and explicit press-attach slot handoff only on `isOwnedPressKey` layers.
  - `press-image-picker.test.tsx`: verifies **"Treated"** tab queries `op=treat&status=completed`, filters out masks/SVGs/manifests using canonical `creator.id`, supports pagination, and routes selection into `PressCropEditor`.
- **Mechanical gates:** `color-leaks.test.ts`, `bun run typecheck`, `bun run test:unit`, `platform-lint`, and `doc-links` all pass cleanly.
