---
id: "64y40abe-creator-studio-photo-treatment-workflow-interactive-subject-picker-and-composable-asset-export"
title: "Creator Studio photo-treatment workflow, interactive subject picker, and composable asset export"
created: "2026-12-16T23:00:29Z"
updated: "2026-12-16T23:00:52Z"
workflow: "dev"
tags: ["design-review"]
surfaces: ["ui","api","press"]
stage: "designing"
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

Child 3 (`8e7gpgvk`) already ships `/api/creators/:creatorId/photo-treatments/{palettes,segment,jobs}` and `/assets/:assetId/{candidates,prompts,mask}`. Three minimal, backwards-compatible additions close the remaining UI contract gaps without touching database schema or worker protocols:

1. **Composable raster layer kinds (`packages/shared/src/photo-treatment-api.ts`, `apps/api/src/jobs/handlers/photo-treatment.ts`):**
   - Extend `PhotoTreatmentStoredArtifactSchema.kind` and `PhotoTreatmentWorkerArtifactSchema.kind` with optional `"silhouette_halo"` and `"paper_box"`.
   - In `completeTreatment`, persist any `"silhouette_halo"` (`silhouette-halo.png`) or `"paper_box"` (`paper-box-<n>.png`) PNGs emitted by the worker under `creators/{creatorId}/press/treatments/{jobId}/` (matching `isOwnedPressKey(key, creatorId)`). Existing jobs emitting only `subject_cutout`, `active_mask`, `cutout_svg`, and `manifest` continue unchanged.
2. **Direct active mask download (`apps/api/src/routes/photo-treatment.routes.ts`, `apps/api/src/services/photo-treatment.ts`):**
   - Add `GET /api/creators/:creatorId/photo-treatments/assets/:assetId/mask/download` gated by `requireAuth` and `read(c)` (`viewPrivate` creator membership).
   - Resolves `getPhotoMaskState(actor, assetId)` and streams `override?.maskKey ?? segmentation?.activeMaskKey` from Garage S3 (`404` when neither exists).
   - Sets `Content-Type: image/png`, `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`, and `Content-Disposition: attachment; filename="active_mask.png"` by default; accepts `?inline=1` so the interactive cutout editor can render the mask as an `<img>` overlay without forcing a download.

### 2. Creator Manage Routing, Auth Gating & Entry Points (`apps/web/`)

- **New route:** `apps/web/src/routes/creators/$creatorId/manage/photos.tsx` (`/creators/$creatorId/manage/photos`), registered in `MANAGE_ITEMS` in `apps/web/src/routes/creators/$creatorId/manage.tsx` as `{ to: "/photos", label: "Photo studio", creatorPermission: "editProfile" }`.
- **Search params (`zod/mini`):** optional `assetId?: string` so creators can jump directly into Photo Studio for a specific image from Media Library or the Press Editor.
- **Auth & permission gating:** inherits `/manage` layout `beforeLoad` (requires login + creator membership or platform `admin`). Inside the route component, computes `canEdit = isAdmin || CREATOR_ROLE_PERMISSIONS[memberRole].editProfile` (`owner`, `editor`, `admin`); non-editing roles (`viewer`) receive a clear read-only permission notice with zero mutation controls rendered.
- **API client module:** `apps/web/src/lib/photo-treatment.ts` wrapping `apiGet`, `apiMutate`, and multipart `PUT .../mask` upload using typed `@snc/shared` responses plus URL builders for artifact previews/downloads and active mask download.

### 3. Component Architecture (Split by Structural Concern)

All UI lives under `apps/web/src/components/photo-treatment/` with dedicated `.module.css` files consuming only route-resolved semantic tokens (`color-leaks.test.ts` clean):

1. **`PhotoTreatmentStudio` (`photo-treatment-studio.tsx` + `.module.css`):**
   - Top-level three-region workspace (source & mask bar, recipe controls form, staged jobs & layer inspector).
   - Loads creator library images (`fetchContentLibraryImages`), saved band palettes (`fetchCreatorBandPalettes`), active mask state (`fetchPhotoMaskState`), and asset/creator jobs (`fetchPhotoTreatmentJobs`).
   - Polls active `queued` / `running` jobs every `3000ms` (with abort/unmount cleanup) and displays typed failure messages (`errorCode` / `errorMessage`, including graceful `503 PHOTO_TREATMENT_NOT_CONFIGURED` banner when the LXC worker is offline/unconfigured).
   - **Starter palette bootstrap:** when a creator has no saved palettes yet, offers a one-click **"Create starter palette"** button calling `POST .../palettes` with a valid neutral W3C DTCG `snc.band-palette/v1` preset (never hardcoding Animal Future constants in worker logic, and leaving full palette editing in `r2ka8s4k`).
   - Renders palette swatch indicators via a validated CSS custom property (`--palette-swatch` bound to `StrictHexColorSchema`-validated hex) with semantic border/fallback tokens so zero raw color literals appear in CSS or TSX.

2. **`TreatmentRecipeForm` (`treatment-recipe-form.tsx` + `.module.css`):**
   - Controls for:
     - **Band Palette** select (`paletteId`), showing swatch preview strip.
     - **Surface Tier** (`print_vinyl_12in`, `print_promo_hero`, `print_spot_cutout`, `web_responsive`) displaying `SURFACE_TIER_SPECS[tier]` target px/DPI and bounding `max_px`.
     - **Print Medium** (`MEDIUM_IDS`), **Medium Color** (locked to `auto` for `FIXED_COLOR_MEDIUM_IDS`; `auto` + core tokens + selected palette swatch IDs for `TOKEN_PARAMETERIZED_MEDIUM_IDS`), **Cut Mode** (`CUT_MODES`), **Cut Profile** (`CUT_PROFILES`), **Model Profile** (`MODEL_PROFILES`, default `fast-union`), **Matte Mode** (`none` | `silhouette` | `scrap`), **Matte Color**, and **Emit Vector SVG** checkbox (automatically locks `svg_delivery: "attachment_only"` on `web_responsive`).
     - **Enforced `web_safe_fallback` guardrail:** dynamically evaluates `isMediumWebSafe(medium, dials)` from `@snc/shared`. Whenever `tier === "web_responsive"` and `!isMediumWebSafe(medium, dials)`, renders a required **"Web-safe fallback"** fieldset (`brand-photo`, `sunprint`, `xerox-flyer` + fallback `medium_color`, locking `auto` for `brand-photo`), validates with `zod/mini` before submit, and prevents dispatching an invalid recipe.
     - **Collapsible "Treatment Dials"** section exposing bounded `TreatmentDials` controls (`alpha_thresh`, `contrast`, `brightness`, `sat`, `period`, `angle`, `dither_algo`, `dither_strength`, `dot_mix`, `plate_drift`, `grow`, `snip`, `jitter`, `spread`, `matte_edge`, `matte_pad`, `matte_tilt`, `matte_scale`, `ra4_halation`) with exact `min`/`max`/`step` bounds from `TreatmentDialsSchema` plus **"Reset dials"**.
   - When an active human mask override exists (`maskState.override`), passes `maskOverrideId: maskState.override.id` and displays a confirmation note that Stage 1 segmentation will be skipped and the confirmed mask reused across mediums.

3. **`SubjectPickerDialog` (`subject-picker-dialog.tsx` + `.module.css`):**
   - Triggered via **"Adjust Cutout"** button (built on Ark UI `DialogRoot` / `DialogContent` per `ui.md`).
   - **Detect subjects:** **"Detect subjects"** button + **"Include instruments & props"** checkbox (`Guitar`, `Drums`, `Cymbal`, `Microphone`, etc.) calling `POST .../assets/:assetId/candidates` and polling until candidate boxes arrive.
   - **Interactive overlay + keyboard-accessible controls:**
     - Renders the source image (`contentLibraryRawUrl`) with overlaid clickable candidate rectangles (`bbox_xyxy` mapped to percentage coordinates) and point markers (`+` include / `-` exclude).
     - Clickable canvas mode switcher: `Select subjects`, `Add include (+) point`, `Add exclude (-) point` (converting pointer clicks into source-pixel coordinates `[x, y]`).
     - Companion keyboard-accessible candidate toggle list (showing label + confidence score, e.g., `Person 96%`, `Guitar 89%`, `Drums 84%`, `Cat 91%`) and point list with Undo / Clear / per-point remove buttons.
     - Toggleable semi-transparent **Mask preview** (`<img>` from `GET .../mask/download?inline=1`) — strictly raster `<img>`, never inline SVG.
     - **"Apply cutout"** dispatches `POST .../assets/:assetId/prompts` with `include_boxes`, `exclude_boxes`, `positive_points`, `negative_points`, polls completion, and updates `maskState.override`.
   - **Editable mask round-trip:**
     - **"Download `active_mask.png`"** (`<a href=".../mask/download" download="active_mask.png">`), enabled whenever an override or cached segmentation exists.
     - **"Upload edited mask (.png)"** (`<input type="file" accept="image/png">`, client 16 MiB cap) calling `PUT .../assets/:assetId/mask` via multipart `FormData`.
     - **"Reset override"** button calling `DELETE .../assets/:assetId/mask` when a tenant override is active.

4. **`TreatmentOutputInspector` (`treatment-output-inspector.tsx` + `.module.css`):**
   - Lists completed/active/failed jobs for the selected asset (with status badges and failure diagnostics).
   - For the selected completed job:
     - **Composable raster layer gallery:** tabs/cards for every raster artifact (`subject_cutout`, `silhouette_halo`, `paper_box`, `active_mask`) rendered via `<img>` against `/api/creators/:creatorId/photo-treatments/jobs/:jobId/artifacts/:index`, with preview backdrop toggle (`Light`, `Elevated`, `Dark media`) using semantic tokens only, plus pixel dimensions, byte size, and PNG download link.
     - **`snc.look-recipe/v1` manifest viewer:** fetches the `manifest` JSON artifact and renders key metadata (`recipe_id`, `tier`, `medium`, `cut_mode`, `matte_mode`, `resolvedCutProfile`, `resolvedMaskSource`, `resolvedMediumEngine`, `trimBox`, `resolvedMatteColor`) plus a direct JSON download link.
     - **Attachment-only vector SVG downloads:** renders every `cutout_svg` artifact strictly as `<a href="/api/creators/:creatorId/photo-treatments/jobs/:jobId/artifacts/:index" download={artifact.fileName}>Download SVG</a>` with explicit `"Attachment download only"` note. Zero `<svg>` injection, zero `dangerouslySetInnerHTML`, zero `<img src="...svg">`, `<object>`, or `<iframe>`.
     - **Anti-clobber explicit Press attach:** for attachable raster layers (`isOwnedPressKey(artifact.key, creatorId)` — automatically allowing `subject_cutout`, `silhouette_halo`, `paper_box` while blocking `active_mask`, `manifest`, and `cutout_svg`), renders an explicit **"Attach to press kit…"** control letting the creator choose a target press slot (`banner`, `about`, `gallery`) and navigate to `/creators/$creatorId/manage/press?attachKey=<key>&attachSlot=<slot>`.

### 4. Press Editor & `PressImagePicker` Explicit Attach Integration

- **`PressImagePicker` (`apps/web/src/components/press/press-image-picker.tsx`):**
  - Adds a third source tab **"Treated"** (alongside `"Your library"` and `"Shared pool"`).
  - Lazily loads completed treatment jobs (`GET /api/creators/:creatorId/photo-treatments/jobs?status=completed&limit=50`), filters to attachable raster artifacts satisfying `isOwnedPressKey(artifact.key, creatorId)`, renders raster previews via `/api/creators/:creatorId/photo-treatments/jobs/:jobId/artifacts/:index`, and feeds the chosen `artifact.key` directly into the existing `PressCropEditor` → alt text / credit → `onApply(...)` draft callback.
  - Accepts optional `initialKey?: string` prop so a deep-linked staged treated asset opens straight into `PressCropEditor` (`step: "crop"`).
- **`ManagePressPage` (`press.tsx`) & `PressEditor` (`-press-editor.tsx`):**
  - Validates optional `attachKey` and `attachSlot` (`banner` | `about` | `gallery`) search params with `zod/mini`.
  - When `attachKey` satisfies `isOwnedPressKey(attachKey, creatorId)`, switches to the relevant press editor tab and opens `PressImagePicker` pre-loaded with `initialKey={attachKey}` on the draft state. Never mutates or publishes live press content automatically — the creator still crops, supplies required alt text, saves the draft, and explicitly publishes.

### 5. Verification Plan

- **API tests (`apps/api/tests/`):** unit/route tests for `GET .../assets/:assetId/mask/download` (override precedence, segmentation fallback, 404 when absent, foreign-creator refusal, attachment vs `?inline=1` headers) and `completeTreatment` persistence of optional `silhouette_halo` / `paper_box` layers.
- **Web unit & interaction tests (`apps/web/tests/unit/`):**
  - `photo-treatment-studio.test.tsx`: auth/permission gating (`viewer` denied mutation controls, `owner`/`editor` allowed), starter palette bootstrap, surface-tier `web_responsive` + 1-bit/halftone `web_safe_fallback` enforcement (blocks dispatch without fallback, succeeds once selected), job polling & error rendering (`503` unconfigured / failed job), and anti-clobber explicit attach (staged completion never calls `updatePressConfig`).
  - `subject-picker-dialog.test.tsx`: `detect-candidates` dispatch, toggling detected subject chips (`Person`, `Guitar`, `Drums`, `Cat`), adding/removing `+/-` points, dispatching `segment-from-prompts` with expected `include_boxes`/`exclude_boxes`/`positive_points`/`negative_points`, `active_mask.png` download href, PNG mask upload round-trip (`PUT .../mask`), and reusing `maskOverrideId` on subsequent treatment submission.
  - `treatment-output-inspector.test.tsx`: raster layer previews (`subject_cutout`, `silhouette_halo`, `paper_box`, `active_mask`), `snc.look-recipe/v1` manifest display, attachment-only SVG `<a download>` links with zero inline `<svg>` / `<img src="*.svg">` rendering, and explicit press-attach slot handoff only on `isOwnedPressKey` layers.
  - `press-image-picker.test.tsx`: verifies the new **"Treated"** tab loads attachable treated rasters (filtering out masks/SVGs/manifests) and routes selection through `PressCropEditor` into draft state.
- **Mechanical gates:** `color-leaks.test.ts`, `bun run typecheck`, `bun run test:unit`, `platform-lint`, and `doc-links` all pass with zero new violations.
