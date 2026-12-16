---
id: "hjd3trga-research-review-and-absorb-snc-records-rembg-and-printmaking-photo-treatment-pipeline"
title: "Research, review, and absorb SNC Records rembg and printmaking photo-treatment pipeline"
created: "2026-12-16T16:11:59Z"
updated: "2026-12-16T17:36:37Z"
workflow: "dev"
stage: "coordinating"
domain: ["content","press"]
tags: ["architecture"]
surfaces: ["code","api","press"]
kind: "epic"
---
Spark parked per operator direction to review, polish, and eventually absorb the Python `rembg` union + procedural zero-AI printmaking photo-treatment pipeline built for Animal Future in SNC Records.

### Operator Context
SNC Records built a working Python photo-treatment CLI (`rembg` multi-model unions + zero-AI procedural printmaking/cutout/paper-box algorithms) backed by deep org research. Before absorbing it into `snc-platform`, run a focused research, code-review, and polish pass on the existing scripts and design the platform integration boundary (parameterizing band palettes, async `pg-boss` + Garage S3 worker execution, composable layer outputs, and SaaS licensing/RAM guardrails).

### Existing Code & Research (Sibling SNC Repo on Host)
- **Python pipeline & experiments:**
  - `/home/agent/projects/SNC/records/animal-future/deliverables/output/af-photo-cli/af_asset_cli.py`
  - `/home/agent/projects/SNC/records/animal-future/deliverables/output/af-photo-cli/af_asset_cli_v2.py` (4-stage physical causal pipeline: mask cache + telemetry → subject-only auto-tone & physical print mediums → scissor/ripped/torn-rect/face-snip cut → optional palette matting + paper-box elements)
  - `/home/agent/projects/SNC/records/animal-future/deliverables/output/af-photo-cli/README.md`
  - `/home/agent/projects/SNC/records/animal-future/deliverables/output/animalfuture-jagged-cutout-comparison/scissor_cut.py`
  - `/home/agent/projects/SNC/records/animal-future/deliverables/output/animalfuture-analog-filter-spread/PLAYGROUND-GUIDE.md`
- **Backing SNC research campaigns:**
  - `/home/agent/projects/SNC/.research/studies/org/procedural-zero-ai-vfx-and-look-recipes.md`
  - `/home/agent/projects/SNC/.research/studies/org/vfx-print-and-collage-emulation.md`
  - `/home/agent/projects/SNC/.research/studies/org/vfx-dithering-stippling-and-npr.md`
  - `/home/agent/projects/SNC/.research/studies/org/vfx-foss-stack-licensing-and-look-recipes.md`
  - `/home/agent/projects/SNC/.research/sources/vfx-stack-rembg-weights-license.md`
- **Sibling SNC tracking items:**
  - `/home/agent/projects/SNC/.work/backlog/2919nm2w-connect-local-rembg-photo-treatment-lxc-worker-to-snc-platform-via-pg-boss-and-garage-s3.md`
  - `/home/agent/projects/SNC/.work/open/17n153rd-spin-up-local-rembg-zero-ai-zine-treatment-lxc-and-process-animal-future-photo-back-catalogue.md`

### Key Technical Constraints Already Measured in SNC Research
- **Composable outputs + manifests:** Emit immutable Garage S3 layers (`subject_cutout`, `active_mask`, optional `silhouette_halo`, reusable palette-dyed `paper_box` scraps/strips/blocks) + declarative `snc.look-recipe/v1` manifests rather than only flat pre-matted PNGs.
- **Palette generalization:** Replace hardcoded Animal Future `PALETTE_RGB` constants with artist W3C DTCG `2025.10` band palette tokens (pairs directly with the band color palettes / designer asset-kit spark).
- **Surface tiers & browser scaling:** Keep print `brand-photo` continuous-tone (moiré-safe) and enforce `web_safe_fallback` or pixel-locked variants for responsive web slots (browsers darken 50% 1-bit dithers under sRGB downsampling).
- **Worker sizing & SaaS licensing:** Private LAN/VLAN worker via `pg-boss` (`concurrency: 1`, explicit ONNX teardown). `--model fast-union` (`u2net` + `u2net_human_seg`, 100% Apache-2.0 weights, zero `DIS5K` lineage) peaks at `1.14 GiB` RSS (`4 GB` LXC); full 3-model `--model union` (`+ birefnet-general-lite`, `DIS5K` lineage) spikes to `7.43 GiB` RSS (`10–12 GB` LXC). Hard exclusions: `bria-rmbg`, `Mixbox`, `isnet-general-use`, `@imgly/background-removal-node`; keep GPL CLI tools (`didder`, `gimp-console`, `ntsc-rs-cli`, `ffmpeg`) strictly isolated in the internal worker lane.

## Intent

Absorb and harden the SNC Records `rembg` background-segmentation and zero-AI procedural printmaking photo-treatment pipeline (`af_asset_cli_v2.py`) into `snc-platform` as a reusable, multi-artist capability behind an isolated private LXC worker, `pg-boss`, and Garage S3.

Keep the visual craft that already works for Animal Future (4-stage physical causal pipeline, composable layers, editable masks, paper-box elements, deterministic look recipes) while removing hardcoded Animal Future assumptions, auditing code quality/algorithms/licensing, and establishing clean contracts so any creator's band palette can drive print-safe and web-safe photo treatments without clobbering human layout tools.

## Boundaries

- Wave 1 settles evidence, architecture, and the isolated, palette-agnostic, tested worker engine + schema contracts; `pg-boss` API wiring, Garage S3 lifecycle, and creator UI belong to subsequent children sequenced by the architecture.
- Keep GPL/CeCILL external CLI tools (`didder`, `gimp-console`, `gmic`) and ONNX segmentation strictly inside the isolated internal Lane B worker; never bundle GPL code or non-commercial weights (`bria-rmbg`, `Mixbox`, `isnet-general-use`, `@imgly/background-removal-node`) into platform app bundles or commercial endpoints.
- Define a shared W3C DTCG `2025.10`-aligned band-palette input contract in Wave 1 (with Animal Future as a test fixture), while keeping creator palette-editor UI, wordmark slots, custom print PDF overrides, and designer asset-kit ZIP export in the sibling press-kit spark (`r2ka8s4k`).
- Never re-run full research already completed in `/home/agent/projects/SNC/.research/`; port relevant platform-scoped source cards into `snc-platform/.research/` and focus fresh verification on `v2` additions, raw upstream license verification, and unresolved platform-specific gaps.

## Acceptance

- **A1 — Evidence & license baseline:** Platform `.research/` carries a reviewed, span-cited study porting the relevant SNC VFX/licensing findings and verifying `af_asset_cli_v2.py` additions (multi-face crop, tear-pulp tinting, SVG path/halftone emission) plus raw upstream license boundaries (`fast-union` Apache-2.0 vs `birefnet-general-lite` `DIS5K`, Lane B GPL CLI isolation).
- **A2 — Architecture & code audit:** `## Architecture` passes cross-family `review:architecture`, settling the direct audit of `af_asset_cli_v2.py`, worker runtime/language decision, private LXC resource sizing (`fast-union` vs `union`), composable Garage S3 layer contract (`subject_cutout`, `active_mask`, `silhouette_halo`, `paper_box`, `snc.look-recipe/v1`), W3C DTCG `2025.10` band-palette input schema, and Wave 1 / Wave 2 child decomposition.
- **A3 — Modular palette-agnostic worker package (Wave 1):** The photo-treatment engine is extracted into a modular, tested worker package with zero hardcoded Animal Future palette constants, deterministic recipe execution, license/lane guardrails, and verified visual/structural unit tests.
- **A4 — Platform job, storage, and API integration (Wave 2):** `snc-platform` dispatches asynchronous photo-treatment jobs via `pg-boss` (`concurrency: 1`) to the isolated worker, persists immutable composable layer outputs + `snc.look-recipe/v1` manifests in Garage S3 under tenant-isolated creator namespaces, and enforces print/web surface-tier rules (`web_safe_fallback`).
- **A5 — Creator workflow & operational readiness (Wave 2+):** Authorized creators/operators can trigger treatments, inspect/download composable assets and editable masks, and deploy/verify the private Debian LXC worker with documented sizing and health checks.

## Architecture

### Architectural Evidence Base

Grounded in two inputs:
- Research baseline: `.research/studies/photo-treatment-pipeline-platform-absorption.md` (raw upstream GitHub `LICENSE`/`COPYING` checks, display-scaling/gamma and offset-RIP moiré invariants, Chrome Lighthouse DOM thresholds, `scikit-image` Douglas-Peucker bounds, and ONNX runtime host comparison).
- Direct full-file code audit of `/home/agent/projects/SNC/records/animal-future/deliverables/output/af-photo-cli/af_asset_cli_v2.py` (4,133 lines) and existing `snc-platform` worker/queue/storage seams (`workers/template-render/`, `apps/api/src/jobs/`, `apps/api/src/services/press-images.ts`, `packages/shared/src/press.ts`, `packages/shared/src/content-library.ts`).

---

### 1. Chosen Direction & Evaluated Alternatives

#### 1.1 Worker Runtime: Modular Python 3.12 Compute Engine + TypeScript Platform Boundary
- **Chosen:** Extract the image-processing and segmentation compute engine into a modular Python 3.12 package under `workers/photo-treatment/snc_photo_treatment/`, while keeping job contracts, Zod schemas, `pg-boss` queues, Garage S3 I/O, and HTTP routes in TypeScript (`packages/shared/`, `apps/api/`).
- **Alternatives rejected:**
  - *TypeScript/Bun (`sharp` + `onnxruntime-node`):* `sharp` targets web format conversion/resizing and lacks equivalents for `scipy.ndimage` morphology (`distance_transform_edt`, connected-component labeling, `binary_fill_holes`), `scipy.spatial.ConvexHull`, marching-squares contour extraction, and `rembg` pre/post-processing.
  - *Rust (`pykeio/ort` + `image`/`imageproc`):* Wraps the identical Microsoft ONNX Runtime library while requiring a ground-up rewrite of 2,500+ lines of calibrated printmaking and scissor-cut heuristics for negligible gain at single-concurrency LXC throughput. Because the platform queue/storage/manifest boundary is language-agnostic, hot stages can migrate to Rust/PyO3 later only if profiling justifies it.

#### 1.2 External CLI Minimization, Aesthetic Bake-Off, Three-Lane License Isolation & Cut-Profile × Model-Profile Contract
- Direct code audit established that `gmic` CLI (`CeCILL`) is already unused in `v2` (`gmic-halftone` runs in pure NumPy/SciPy) and `gimp-console` (`GPL-3.0+`) is used only by `bw-newsprint` and `cmyk-newsprint`, which already have pure-NumPy `rotated_am_screen` fallbacks; `didder` (`GPL-3.0`) runs only four classic algorithms (`bayer4`, `atkinson`, `floyd`, `sierra3`) that are also clean-room implementable in ~80 lines of C99/Cython.
- **Chosen (pluggable engines + pre-freeze aesthetic bake-off):** Keep the Stage-2 medium-engine interface pluggable inside the private internal Lane B worker so an early **operator-judged aesthetic bake-off** (`workflows.ux` or Child 2's opening visual comparison) can compare native `didder` / `gmic` / `gimp-console` aesthetic defaults side-by-side against `v2`'s NumPy approximations and clean-room error diffusion *before* freezing the final container dependency list. All copyleft CLIs that earn their keep aesthetically (`didder`, optional `gmic`/`gimp-console`) stay strictly isolated inside the private internal Lane B worker (zero binary distribution; FSF primary FAQ confirms generated outputs from user data are unencumbered). Any medium whose clean-room math matches or beats the native plugin drops that external binary from the LXC image.
- **Hard exclusions (enforced in schema & allowlist):** `bria-rmbg` (`CC BY-NC 4.0`), `Mixbox` (`CC BY-NC 4.0`), `isnet-general-use` (unverified `DIS` weights / `DIS5K` non-commercial dataset terms), `@imgly/background-removal-node` (`AGPL-3.0`), `EdgeSAM` (`S-Lab License 1.0`, non-commercial), Ultralytics `YOLOv8/11/26` (`AGPL-3.0`), and `rfdetr[plus]` (`PML 1.0`).
- **Segmentation posture & Stage-1 smart-routing option (`MaskProvider`):** Keep Stage-1 segmentation behind a pluggable `MaskProvider` contract. The baseline `rembg` provider defaults to **`fast-union`** (`u2net` + `u2net_human_seg` + `u2netp`, Apache-2.0 repository license, trained on `DUTS-TR` and `Supervisely Person Dataset` — distinct from `DIS5K`; see §7 regarding upstream dataset-terms check prior to external commercial SaaS exposure), with 4-model **`union`** (`+ birefnet-general-lite`, MIT license with author *"not legal advice"* caveat on non-commercial training datasets) opt-in for internal label workers. In parallel with the Stage-2 aesthetic bake-off, run an empirical **Stage-1 detector-first benchmark** (informed by scout `qkddd1w8`: `RF-DETR-Seg-N` `Apache-2.0` per-instance detection + targeted single segmenter / `ViTMatte` `MIT` pet trimap matting / `MobileSAM` `Apache-2.0`) on real Animal Future stage/promo/pet photos on CPU to test whether intelligent subject routing can recover RAM and replace `v2`'s Voronoi pinch-splitting, filename `pet_tokens` guessing, and 4-model union before porting all ~1,000 lines of `v2` mask heuristics.
- **Cut-Profile × Model-Profile Routing Contract (fixing `v2` BiRefNet coupling):** In `af_asset_cli_v2.py` (L3589–3598, L3661), `fast-union` silently queued zero masks for `pet` photos (falling back to an uncut full-frame `mask_source="none"`) and could never auto-select `promo`. The absorbed worker enforces an explicit routing matrix:

  | Cut Profile | `fast-union` (`u2net`, `u2net_human_seg`, `u2netp`) | `union` (`+ birefnet-general-lite`) |
  |---|---|---|
  | `auto` | Runs `u2net` + `u2net_human_seg` + `u2netp` (+ multiscale human rescue on confirmed human scenes). Classifies as `stage` (human detected) or `pet` (non-human); does **not** auto-select `promo` (explicit `promo` required without BiRefNet). | Runs all 4 models (+ multiscale human rescue). Classifies as `promo`, `stage`, or `pet` using BiRefNet IoU criteria. |
  | `stage` | Runs `u2net` + `u2net_human_seg` + `u2netp` (+ multiscale human rescue). | Runs all 4 models (+ multiscale human rescue). |
  | `promo` (explicit) | Runs `u2net` + `u2net_human_seg` + `u2netp` (combining human-seg with `u2net`/`u2netp` foreground cleanup instead of human-seg-only fallback). | Runs `birefnet-general-lite` + `u2net_human_seg` (+ `u2net`/`u2netp`). |
  | `pet` | Explicitly runs **`u2net` + `u2netp`** (fixing `v2`'s empty mask-job list). | Runs `birefnet-general-lite` (+ `u2net`/`u2netp`). |
  | `frame` | Skips ML segmentation completely (`torn-rect` / full-frame cuts). | Skips ML segmentation completely. |

- **Fail-closed ML invariant:** Whenever a requested cut profile requires ML segmentation (`auto`, `stage`, `promo`, `pet`) and every candidate mask is missing or fails to generate, the worker **must fail hard with a typed `SegmentationError`** — never silently fall back to a full-frame `mask_source="none"` mask.

---

### 2. Ownership, Trust Boundaries & Isolated LXC Topology

- **Local process containment (carrying forward `workers/template-render/`'s supervisor mechanics):** Run `workers/photo-treatment/` on a dedicated private LAN/VLAN Debian 12/13 LXC as non-root with pre-baked read-only ONNX weights, `O_NOFOLLOW` bounded file reads, and a PID-1 supervisor enforcing hard wall-clock deadlines, cgroup OOM detection, and child process-tree reaping.
- **Cross-host LAN bridge boundary (owned by Child 3 `design-review`):** Unlike `workers/template-render/` (which runs as a same-host `--network=none` Docker container), the photo-treatment worker sits on a separate private LAN LXC. Child 3's design explicitly settles: (a) API-to-LXC mutual authentication, (b) how input/output bytes move without giving the LXC root Garage S3 or PostgreSQL credentials (e.g., scoped single-object presigned URLs or API-proxied multipart transfer), (c) aligning `pg-boss` `expireInSeconds` and `heartbeatSeconds` with the worker's hard wall-clock deadline, and (d) idempotent retry safety if the API process restarts mid-job.
- **Worker-side concurrency & physical RAM sizing (no swap reliance):** Because `pg-boss` `localConcurrency: 1` applies per-queue and per-API-process (not globally across `photo/segment` and `photo/treat` or across multiple API replicas), **the LXC worker itself enforces a single global execution mutex (`max_active_jobs = 1` across both stages)** so Stage-1 ONNX inference and Stage-2–4 treatment never overlap in RAM on the same host. Two physical-RAM LXC profiles are supported behind one worker contract:
  - *Lean profile (`4 vCPU / 4 GB physical RAM / 10 GB disk`):* Runs `fast-union` plus Stages 2–4 sequentially under the global worker mutex. *(Note: the earlier `1.14 GiB` SNC measurement covered 2-model `u2net + u2net_human_seg`, whereas `v2` `fast-union` also runs `u2netp` and multiscale human rescue; sequential per-model subprocess teardown keeps peaks bounded and Child 4's LXC `VmHWM` proof confirms the exact ceiling.)*
  - *Full-cutout internal profile (`4 vCPU / 12 GB physical RAM / 16 GB disk`):* Unlocks `union` (`+ birefnet-general-lite`, ~7.43 GiB peak RSS) without relying on swap.
- **Credential isolation:** Untrusted image decoding, ONNX inference, and `didder` subprocesses **never hold PostgreSQL or root Garage S3 credentials**. The API-side `pg-boss` worker owns DB state, tenant authorization, `detectImage` pre-validation, and Garage S3 staging.
- **ONNX memory reclamation:** Execute Stage 1 with explicit `ort.SessionOptions` thread/arena bounds inside a per-Stage-1 subprocess boundary so the OS reclaims 100% of ONNX `BFCArena` / glibc RSS before Stages 2–4 or subsequent jobs run.

---

### 3. Interfaces, Contracts & Artifact Homes

#### 3.1 Split-Stage `pg-boss` Queues (`apps/api/src/jobs/queue-names.ts`)
- **`photo/segment`** — Stage 1 ONNX mask generation, multiscale human rescue, and photo telemetry. Heavy RAM; deduplicated and cached by `(source_sha256, model_profile)` so segmentation runs at most once per unique photo/profile.
- **`photo/treat`** — Stages 2–4 auto-tone, medium rendering, cutting, matting, paper-box generation, and optional vector SVG export. Lightweight (`<650 MiB` RAM), enabling fast interactive re-styling or creator-edited mask round-trips without invoking ONNX. Both queues dispatch through the worker's single global execution mutex (`max_active_jobs = 1`).

#### 3.2 Shared W3C DTCG `2025.10` `BandPalette` & `snc.look-recipe/v1` Contracts
- **Artifact homes:** `packages/shared/src/photo-treatment.ts` (canonical Zod schemas) mirrored by `workers/photo-treatment/snc_photo_treatment/schema.py` (parity validated by shared JSON fixtures).
- **`BandPalette` (separate from `CreatorBrandColorSchema`):** Never overloaded onto the single web accent hex `creatorProfiles.brandColor`. Declares:
  - Required structural color tokens (`$type: "color"`, W3C DTCG `2025.10` sRGB representation): `ink.primary`, `paper.stock`, `paper.pulp`.
  - `2–6` ordered brand swatches (`id`, `label`, `$value`, plus optional `$extensions["snc.print"]` declaring roles, optional `deepInk`, optional `dyedStock`, and optional `mattePair`). When optional extensions are omitted, defaults derive deterministically from OKLCH luminance/contrast rather than hardcoded Animal Future `"moss"`/`"clay"` conditionals.
  - Optional `grade.shadow` / `grade.highlight` and `screenprint.stops` bindings (`af6-screenprint` becomes an alias/preset of generic `palette-screenprint`; `parchment-cut` aliases `paper-cut`).
  - Animal Future's 6-color palette ships purely as a bundled JSON preset/fixture, never as hardcoded module constants.
- **`snc.look-recipe/v1` & `TreatmentDials`:**
  - Single canonical `snake_case` dial schema with hard min/max bounds (eliminating `v2`'s hyphen/underscore key split and unvalidated `--recipe` injection).
  - Content-addressed deterministic RNG seeding derived from `(user_seed, source_sha256, canonical_variant_key)` — eliminating `v2`'s batch-position (`p_idx`/`v_idx`) seed coupling.
  - Explicit output surface tiers (`print_vinyl_12in`, `print_promo_hero`, `print_spot_cutout`, `web_responsive`) declaring DPI/size bounds and mandatory continuous-tone `web_safe_fallback` presets for fluid web slots (preventing browser sRGB dither darkening and offset-RIP double-screening moiré).

#### 3.3 Composable Garage S3 Output Contract & Anti-Clobber Publish Gate
- **Internal Stage-1 mask cache (non-public):** `photo-cache/masks/{ab}/{source_sha256}/{model_profile}/{model}.png` + telemetry JSON; optional creator-edited mask overrides under `creators/{creatorId}/press/masks/{assetId}.png`.
- **Composable raster layers & manifests:** `creators/{creatorId}/press/treatments/{jobId}/...` storing `subject_cutout`, `active_mask`, optional `silhouette_halo`, reusable palette-dyed `paper_box` elements, contact sheets, and `manifest.json` (`snc.look-recipe/v1`). This prefix satisfies `isOwnedPressKey(key, creatorId)` in `packages/shared/src/press.ts` for explicit creator selection in press kits and Typst templates.
- **Anti-clobber human publish gate invariant:** Photo-treatment outputs are **staged creator assets only and are NEVER auto-published or automatically wired into a live creator press kit**. An authorized human `owner`/`editor` explicitly selects, attaches, and publishes any treated asset, preserving human layout ownership.
- **Downloadable vector SVGs:** `creators/{creatorId}/press/vectors/{jobId}/...` (explicitly outside `library/`, whose key contract permits only `jpg|png|webp`). Emitted exclusively for downloadable designer/print-RIP kits, never served inline on public web pages, and always served with `Content-Disposition: attachment` and sandboxed security headers.

---

### 4. Security, Hardening & Failure-Mode Invariants

Every defect identified in the direct `af_asset_cli_v2.py` audit becomes a mandatory contract invariant for the Wave 1 package:
1. **Safe image ingest:** Enforce explicit `MAX_IMAGE_PIXELS` cap (default `36 MP`), single-pass decode, EXIF orientation transpose, ICC→sRGB color management (`ImageCms`), 16-bit normalization, RGBA-over-paper compositing, animated/multi-frame WebP/TIFF rejection, and symlink rejection.
2. **Subprocess & filesystem safety:** Mandatory wall-clock `timeout` on every external subprocess (`didder`, Stage-1 ONNX helper, optional `gimp-console`), strict `#RRGGBB` allowlisting on CLI palette arguments, atomic temp-write + rename for caches/outputs, sanitized path slugs, zero `$HOME/.venv` auto-probing, and streaming photo-by-photo execution (no batch-wide `frames_data` RAM hoarding).
3. **SVG safety & size bounds:** Strict `#RRGGBB` validation and XML escaping on all SVG attributes (eliminating raw f-string XSS), plus hard `MAX_SVG_DOTS` and `MAX_SVG_BYTES` caps preventing unbounded parametric halftone DoS outputs (failing closed or coarsening period deterministically per spec).
4. **Correctness & routing fixes:** Implement the Cut-Profile × Model-Profile matrix and fail-closed `SegmentationError` from §1.2, reconcile `DEEP_INK_RGB["clay"]` vs. `DEEP_INK_HEX["clay"]`, remove dead code (`find_gmic`, dead `--prune` or wire it cleanly), apply `--skip-medium` uniformly across all packs, preserve resolved matte colors and `trim_box` metadata on cached reruns, unify `ripped` and `torn-rect` pulp tone resolution, and close all PIL file handles deterministically.
5. **Failure isolation:** Worker OOM, timeout, or LXC unavailability fails the `pg-boss` job cleanly with structured error codes and bounded retries without impacting API/web uptime or existing published press assets.

---

### 5. Decomposition (Wave 1 & Wave 2 Children)

Children are carved during `coordinating` in dependency order:

1. **Research baseline (`hap753kr`, `workflows.research` study — claims A1 independently):** Closes through its own mechanical checks and cross-family `review:grounding`; passing A2 (`review:architecture`) does not mark A1 complete.
2. **Child 1 (Wave 1, `kind = feature`, `tags = ["design-review"]`, `surfaces = ["code", "press"]` — claims A3 schema foundation):** Define the shared W3C DTCG `2025.10` `BandPalette` schema, canonical `snc.look-recipe/v1` manifest, `TreatmentDials` validation bounds, surface-tier contract, and Animal Future preset fixture in `packages/shared/` with cross-language JSON schema fixtures.
3. **Child 2 (Wave 1, `kind = feature`, `tags = ["design-review"]`, `surfaces = ["code", "press"]`, `depends_on` Child 1 — completes A3):** Modularize and harden the photo-treatment engine into `workers/photo-treatment/snc_photo_treatment/` (palette-agnostic core, pluggable `MaskProvider` + pluggable medium engines, Cut-Profile × Model-Profile routing & fail-closed `SegmentationError`, streaming CLI parity for SNC Records, supervisor/Dockerfile packaging with worker-side global execution mutex, and weight-free `pytest` + golden-metric suite). Opens with a bounded **Stage-1 detector-first benchmark** (`RF-DETR-Seg-N` + targeted segmenter/`ViTMatte`/`MobileSAM` vs. `v2` `rembg` unions) and **Stage-2 aesthetic comparison** (`didder`/`gmic`/`gimp-console` native plugins vs. clean-room math, surfaced for operator visual judgment via `workflows.ux` if needed) before freezing the final Stage-1 heuristic port and container binaries.
4. **Child 3 (Wave 2, `kind = feature`, `tags = ["design-review", "security", "integration"]`, `surfaces = ["api", "schema", "press"]`, `depends_on` Child 1 & Child 2 — claims A4):** Settle the cross-host LAN LXC auth/transfer/heartbeat/idempotency contract, add `photo/segment` and `photo/treat` `pg-boss` queues, DB persistence for jobs/palettes/recipes/masks, tenant-isolated Garage S3 storage (with anti-clobber non-auto-publish invariant and attachment-only SVG delivery), and API routes.
5. **Child 4 (Wave 2+, `kind = feature`, `surfaces = ["ui", "api", "press"]`, `depends_on` Child 3 — claims A5):** Creator-facing photo-treatment trigger, composable asset & editable-mask download/re-upload workflow, plus a companion `workflows.operator` task for provisioning and empirically sizing (`VmHWM`) the private Debian LXC worker. *(Multi-color palette editor UI, wordmark slot, custom print PDF override, and designer ZIP export remain cleanly decoupled in sibling backlog spark `r2ka8s4k`, consuming Child 1's shared `BandPalette` schema.)*

---

### 6. Verification Strategy

- **PR CI (zero live ONNX weights, zero GIMP required):**
  - `pytest` suite with a deterministic `FakeMaskProvider` testing every module boundary:
    - Cut-profile × model-profile matrix tests (`auto`, `stage`, `promo`, `pet`, `frame` under both `fast-union` and `union`), explicitly verifying `pet` under `fast-union` executes `u2net` + `u2netp`, `promo` explicit runs cleanly without BiRefNet, `frame` skips ML, and missing/failed ML masks raise `SegmentationError` (fail-closed, never `mask_source="none"`).
    - DTCG palette parsing and luminance-based dyed-stock derivation; dial bounds/rejection; telemetry and auto-tone invariants; all 10 mediums; `pet`/`promo`/`stage` solid masks and multi-head `face-snip` arm-continuity guards; XML-parseable XSS-safe bounded SVGs; worker-side global execution mutex (`max_active_jobs = 1`); and adversarial ingest fixtures (decompression bomb, 16-bit PNG, ICC/CMYK, RGBA, animated WebP, EXIF rotation, symlinks, malformed recipes, subprocess timeouts).
  - Weight-free golden regression suite on 4–6 small (~256–512 px) synthetic/CC0 `(rgb, precomputed_mask)` fixtures asserting structural/perceptual bounds (SSIM, pixel MAE, alpha IoU, exact palette-color set, SVG cutpath Hausdorff tolerance).
  - TypeScript unit tests in `@snc/shared` and `@snc/api` validating shared schema fixtures, tenant key isolation, anti-clobber non-auto-publish invariants, and `pg-boss` handler contracts; live Postgres/Garage integration tests in Child 3.
- **LXC / Nightly Integration (with cached ONNX weights):** End-to-end `fast-union` (full `u2net` + `u2net_human_seg` + `u2netp` + multiscale rescue) and optional `union` mask IoU checks plus empirical `VmHWM` peak-RSS proof within the target LXC physical RAM envelope (`4 GB` lean / `12 GB` full).

---

### 7. Remaining Open Inputs (Non-Blocking for Wave 1 Engine)

- **Commercial SaaS training-dataset terms review:** Before opening photo segmentation to external commercial SaaS creators (Child 3/4), verify upstream dataset terms for both `U-2-Net` (`DUTS-TR` and `Supervisely Person Dataset`, not yet fetched) and `BiRefNet` (`DIS5K`, flagged with the author's *"not legal advice"* disclaimer).
- **Upload size cap (`MAX_FILE_SIZES.image`):** Currently `10 MiB` in `packages/shared/src/storage.ts`; confirm before Child 3 whether high-res 300-DPI band shoot uploads should raise this cap (also tracked in sibling spark `r2ka8s4k`).
- **Initial LXC RAM allotment:** Operator chooses at LXC provisioning time between `4 GB physical RAM` (`fast-union` only) vs. `12 GB physical RAM` (`fast-union` default + internal `union` opt-in); the worker contract supports both without code changes.
