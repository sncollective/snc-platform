---
id: "wxttb1q4-modular-hardened-photo-treatment-worker-package-with-stage-1-and-stage-2-bake-offs"
title: "Modular hardened photo-treatment worker package with Stage-1 and Stage-2 bake-offs"
created: "2026-12-16T17:37:05Z"
updated: "2026-12-16T20:38:46Z"
workflow: "dev"
tags: ["design-review"]
surfaces: ["code","press"]
stage: "implementing"
parent: "hjd3trga-research-review-and-absorb-snc-records-rembg-and-printmaking-photo-treatment-pipeline"
kind: "feature"
domain: ["content","press"]
depends_on: ["y9tdqbqt-shared-w3c-dtcg-2025-10-band-palette-and-snc-look-recipe-v1-contract","n7r32sdg-compare-native-didder-g-mic-and-gimp-newsprint-aesthetics-against-clean-room-math-for-photo-treatments@done"]
---
## Intent

Extract, modularize, and harden `/home/agent/projects/SNC/records/animal-future/deliverables/output/af-photo-cli/af_asset_cli_v2.py` into a tested, palette-agnostic Python 3.12 worker package under `workers/photo-treatment/snc_photo_treatment/`, opening with a bounded empirical Stage-1 segmentation bake-off and Stage-2 aesthetic bake-off before freezing final container binaries and Stage-1 heuristics.

## Boundaries

- Owns `workers/photo-treatment/` (`snc_photo_treatment/` modular Python package, CLI parity entrypoint for SNC Records offline workflows, PID-1 supervisor & Dockerfile modeled on `workers/template-render/`, and weight-free `unittest`/`pytest`-compatible + golden-metric suite), plus wiring `test:photo-treatment` into root `package.json` and `scripts/run-unit-suites.sh` (matching `test:template-render`).
- Does NOT add `pg-boss` queues, Postgres migrations, Garage S3 API routes, or creator web UI (owned by Wave 2 Child 3 and Child 4).
- Does NOT modify `packages/shared/src/photo-treatment.ts` or its fixtures (Child 1 is closed and serves as the immutable cross-language parity oracle).
- Before any benchmarked model (`RF-DETR-base`, `OWLv2`, `SAM 2.1`, `ViTMatte`) ships in production container defaults, it must carry the same raw primary `LICENSE` and weight/dataset-terms check recorded in `.research/studies/photo-treatment-pipeline-platform-absorption.md` (Opus R2 note O5).

## Acceptance

- **A1 — Empirical Stage-1 & Stage-2 bake-offs (Design checkpoint before freeze):**
  - Benchmark Stage-1 detector-first routing (`RF-DETR-base`, `OWLv2`, `SAM 2.1`, `ViTMatte-small` on CPU) against `v2`'s `fast-union` and `union` on representative Animal Future stage, promo (with background furniture — Opus R2 O1), and pet photos, recording peak RSS (`VmHWM`), wall time, drumstick/guitar retention, and pet whisker fidelity.
  - Run a side-by-side Stage-2 aesthetic comparison comparing native `didder`, `gmic`, and `gimp-console` outputs against `v2`'s NumPy approximations and clean-room error diffusion, surfacing visual contact sheets for operator judgment (via `workflows.ux` if aesthetic direction needs sign-off) before freezing the worker's external binary list.
- **A2 — Modular palette-agnostic Python package & schema parity:** Decomposes `v2` into clean modules (`errors`, `schema`, `io_safe`, `segment`, `tone`, `mediums`, `cut`, `compose`, `routing`, `cli`, `worker`, `supervisor`) with zero hardcoded Animal Future palette constants; validates byte-for-byte parity against Child 1's shared JSON fixtures (`BandPalette`, `snc.look-recipe/v1`, `TreatmentDials`), deterministic OKLCH-derived defaults for omitted stock/matte extensions, and streaming photo-by-photo memory execution.
- **A3 — Cut-profile routing, fail-closed segmentation, & Opus R2 edge-case closure:** Implements the Cut-Profile × Model-Profile routing matrix behind pluggable `MaskProvider` (`pet` under `fast-union` runs `u2net` + `u2netp`; explicit `promo` under `fast-union` avoids pulling background furniture/benches per O1; `union` + `pet` clarifies BiRefNet-only vs fallback per O2; missing, failed, or near-empty `<1%` masks raise typed `SegmentationError` per O3 instead of silently falling back to full-frame `mask_source="none"`), plus opt-in worker hooks (`detect_candidates`, `segment_from_prompts`, `mask_override`) for Wave 2 human subject selection.
- **A4 — Audit security, operational, & correctness hardening:** Enforces `MAX_IMAGE_PIXELS` cap (default `36 MP`), single-pass decode, EXIF transpose, ICC→sRGB color management, 16-bit normalization, RGBA-over-paper composite, animated/multi-frame & symlink rejection; mandatory timeouts + atomic writes on all external subprocesses; strict `#RRGGBB` + XML escaping + `MAX_SVG_DOTS`/`MAX_SVG_BYTES` caps on SVG emission; content-hash deterministic seeding; removal of `$HOME/.venv` probes & dead code; uniform `--skip-medium` pack filtering; preserved `trim_box`/matte metadata on cached reruns; unified tear pulp resolution; fixed non-inverted NumPy CMYK fallback; deterministic PIL handle closing; and a worker-side global execution mutex (`max_active_jobs = 1`) with per-Stage-1 subprocess ONNX RSS reclamation.
- **A5 — Weight-free CI unit & golden visual regression suite:** Ships `unittest` (`pytest`-compatible) tests wired into `bun run test:unit` using `FakeMaskProvider` covering all cut-profile × model-profile matrix cells, fail-closed `SegmentationError` (missing + near-empty mask), all 10 mediums, adversarial image/SVG/subprocess inputs, worker mutex enforcement, and 5 small synthetic `(rgb, mask)` golden fixtures asserting SSIM, MAE, alpha IoU, palette membership, and bounded XML-valid SVG cutpaths without requiring live ONNX weights or GIMP/G'MIC/didder binaries in CI.

## Design

### 1. Empirical Bake-Off Results, Sign-Off Alignment & Recorded Deviations (A1)

Live Debian CPU benchmarks (Spike A, Spike A.2, Sheet 5, and Spike B) were run across 5 Animal Future photos (`tabby-cat`, `charles-drums`, `jarod-red-club`, `AF09-leanna`, `LeAnnaJarod`) plus an outdoor promo band photo with background scenery/furniture (`FullBand1.jpg`, `1400×933`) to verify Opus R2 O1. Visual contact sheets live under `.mockups/photo-treatment-bakeoff/` (Sheets 1–5; operator sign-off recorded in closed `workflows.ux` item `n7r32sdg`).

#### 1.1 Stage-1 CPU Benchmark (`VmHWM` in Fresh Isolated Subprocesses, 5 Spike Photos)

| Model | License & Dataset Status | Peak RSS (`VmHWM`) | 5-Photo Wall | Per-Photo | Container Default Status |
|---|---|---:|---:|---:|---|
| `rembg:u2net` / `u2net_human_seg` / `u2netp` (`fast-union`) | `Apache-2.0` repo (`DUTS-TR` / `Supervisely`, recorded in `.research/studies/photo-treatment-pipeline-platform-absorption.md`) | `1,180.7 MiB` max | `~10.3 s` seq | `~0.6–0.8 s`/model | **Ships in default Wave 1 image** (only Stage-1 weights in default build). |
| `rembg:birefnet-general-lite` (default ORT) | `MIT` repo / `DIS5K` dataset caveat (recorded in study) | `12,236.1 MiB` | `53.79 s` | `10.76 s` | **Not default** (exceeds 12 GB LXC). |
| `rembg:birefnet-general-lite` (ORT arena off, 4 threads) | `MIT` repo / `DIS5K` dataset caveat (recorded in study) | `6,781.5 MiB` | `50.94 s` | `10.19 s` | **Opt-in high-RAM `union` only** (never default CPU LXC). |
| `RF-DETR-base` (ONNX) | Raw `LICENSE` (`Apache-2.0`) checked via HTTP, **not yet recorded in `.research/studies/`** | `579.5 MiB` | `3.02 s` | `0.60 s` | **Gated by O5** (code plug-in ready; excluded from default image until O5 study record lands). |
| `OWLv2-base-patch16-ensemble` (fp32 ONNX) | Raw `LICENSE` (`Apache-2.0`) checked via HTTP, **not yet recorded in `.research/studies/`** | `1,818.1 MiB` | `24.73 s` | `4.95 s` | **Gated by O5** (opt-in candidate detector; excluded from default image until O5 record lands). |
| `SAM 2.1 hiera-tiny` (ONNX, `1024×1024`) | Raw `LICENSE` (`Apache-2.0`, Meta SA-V) checked via HTTP, **not yet recorded in `.research/studies/`** | `1,026.7 MiB` | `9.54 s` | `1.91 s` | **Gated by O5** (opt-in prompted segmenter; excluded from default image until O5 record lands). |
| `ViTMatte-small` (ONNX) | `MIT` (`Composition-1k`), **not yet recorded in `.research/studies/`** | `695.3–851.0 MiB` | `6.41 s` | `1.28 s` | **Gated by O5** (opt-in soft fur refinement; excluded from default image until O5 record lands). |
| `rembg:isnet-general-use` (`1024×1024`, arena off) | `Apache-2.0` repo / `DIS5K` non-commercial dataset caveat | `987.4 MiB` | `9.40 s` | `1.88 s` | **Hard-excluded** (`HARD_EXCLUDED_PROVIDERS` in `packages/shared/src/photo-treatment.ts`). Never shipped. |

#### 1.2 Quantitative Retention, Whisker Fidelity & O1 Promo Measurement
- **O1 Promo-with-background (`FullBand1.jpg`, `1400×933`):** `u2net_human_seg` alone selected `37.5%` foreground (band members only), whereas `fast-union` (`u2net + u2net_human_seg + u2netp`) selected `54.5%` foreground — pulling **`+17.1%` of the entire frame in extra non-human background**. This empirically validates O1 (`promo` + `fast-union` MUST run `u2net_human_seg` only).
- **Instrument ROI coverage (`alpha > 56` inside OWLv2-detected guitar/drum/cymbal/drumstick ROIs):**
  - `charles-drums` (drums/cymbals/sticks): `fast-union` `75.4%`, `union` `40.3%` (dropped lower kit in Sheet 5 Col 2), `SAM 2.1` `77.9%`.
  - `jarod-red-club` (guitar): `fast-union` `79.1%`, `union` `79.0%`, `SAM 2.1` `66.1%`.
  - `AF09-leanna` (guitar + nearby kit ROIs): `fast-union` `63.5%`, `union` `65.2%`, `SAM 2.1` `40.8%` (visually on Sheet 5, `fast-union` clipped the guitar headstock tip while `SAM 2.1` preserved it).
  - `LeAnnaJarod` (two guitars): `fast-union` `78.9%`, `union` `78.8%`, `SAM 2.1` `68.5%`.
- **Pet whisker-band fidelity (`tabby-cat`, 30px edge band outside BiRefNet `> 200` core vs. BiRefNet reference):**
  - `u2net + u2netp`: full-mask IoU `0.952`, 30px-edge MAE `0.067` (on Sheet 5, operator noted `fast-union` kept the left whisker bunch and tail naturally without overly jagged spikes, though dark background triangles remained visible around whiskers compared to `SAM 2.1`).
  - `u2net + ViTMatte-small`: full-mask IoU `0.935`, 30px-edge MAE `0.053`.
  - `RF-DETR + SAM 2.1`: full-mask IoU `0.918`, 30px-edge MAE `0.047`.

#### 1.3 Explicit Sign-Off Deviations & Residual Empirical Validation
1. **Deviation from `n7r32sdg` on `ISNet-1024`:** `n7r32sdg` recorded `ISNet-1024` as a Stage-1 candidate, which conflicts with `packages/shared/src/photo-treatment.ts` (`HARD_EXCLUDED_PROVIDERS` includes `isnet-general-use` per `.research/studies/photo-treatment-pipeline-platform-absorption.md` due to `DIS5K` dataset terms). Child 2 **strictly honors the `@snc/shared` hard-exclusion contract** and excludes `isnet-general-use`; production CPU LXC defaults remain `rembg:fast-union` (`<= 1.18 GiB`) alongside the O5-gated `detector-first` (`RF-DETR-base` + `OWLv2` + `SAM 2.1`) provider once its `.research/` license cards land.
2. **Deviation / Residual on `pet` + `fast-union` (`Dog2` blanket saliency):** `n7r32sdg` noted that `u2net` hallucinates soft blankets/car seats on pets (`af_asset_cli_v2.py` L724 & L1807). Because no blanket-heavy pet photo exists in the repository's `demo-bundle`, `pet` + `fast-union` (`u2net` + `u2netp` + `prepare_solid_mask`'s interior sharpness filter) is **explicitly carried as unvalidated against blanket-heavy pets**; Child 4's LXC verification pass must validate it on real blanket/seat pet photos (or select `detector-first` once O5 clears `RF-DETR` + `SAM 2.1`).
3. **Stage-2 Aesthetic Bake-Off & Frozen Lane B Binary List:** Per `n7r32sdg` operator sign-off (Sheets 1–2), keep native **`didder` (`GPL-3.0`)**, **`gmic` (`CeCILL`)**, and **`gimp-console` (`GPL-3.0+`)** inside the private internal Lane B Debian worker; keep the exact 10 canonical `MEDIUM_IDS` (skipping `gmic fx_engrave` for Wave 1); and fix `v2`'s inverted NumPy CMYK halftone fallback so `medium_engine="numpy"` and binary-free CI runs produce accurate non-inverted plates.

---

### 2. Package Layout, Runtime Topology & O5 License Gate (`workers/photo-treatment/`)

#### 2.1 Runtime Dependencies & O5 Shipping Invariant
- **Core Python runtime (CI & worker):** Python 3.12+ with **`numpy`**, **`Pillow` (`PIL`)**, and **`scipy`** only (matches devcontainer system `python3` so `bun run test:unit` runs hermetically with zero extra installs).
- **Optional `[onnx]` extra:** `onnxruntime`, `rembg`, `huggingface-hub` (loaded lazily inside isolated Stage-1 subprocesses only). `DetectorFirstSubprocessProvider` implements self-contained pure-Python pre/post-processors and CLIP BPE tokenization (`vocab.json` + `merges.txt` for `OWLv2`; 560/1024 resize + box/mask decoding for `RF-DETR-base` and `SAM 2.1`) — zero `transformers` or `torch` dependencies.
- **O5 Hard Shipping Invariant:** **None** of `RF-DETR-base`, `OWLv2`, `SAM 2.1`, or `ViTMatte-small` ships in the default `Dockerfile` or default container weight manifest until their raw primary `LICENSE` and weight/dataset-terms cards are committed into `.research/studies/photo-treatment-pipeline-platform-absorption.md` and `.research/sources/`. The default Wave 1 `Dockerfile` bakes **only** `fast-union` (`u2net`, `u2net_human_seg`, `u2netp`), verified against a read-only `/opt/models/models-manifest.json` pinning `{model_id, filename, sha256, license, dataset_terms_ref}` at load time (rejecting unpinned or hash-mismatched weight files with `SegmentationError("MODEL_HASH_MISMATCH")`).

#### 2.2 Runtime Topology, Containment & Host-Shared Mutex (Settling F2)
- **Chosen runtime shape (matching Parent Architecture §2):** A **long-lived private-LAN Debian LXC host** (whose HTTP/LAN bridge process is owned by Child 3) invokes `supervisor.py` once per job attempt on that LXC host (or, if containerized per job, the host controller bind-mounts the shared host lock directory `/run/snc-photo-treatment`).
- **Two distinct responsibilities:**
  1. **`supervisor.py` (per-attempt watchdog, modeled on `workers/template-render/src/supervisor.py`):** Owns the hard wall-clock deadline (`PHOTO_WORKER_WALL_SECONDS`, default `120.0 s`), launches `worker.py` in `start_new_session=True`, reaps the entire process group on timeout/SIGTERM/exit, bounds stdout/stderr (`64 KiB`), detects cgroup/`SIGKILL` OOM, and emits one length-prefixed (`>I`) JSON result frame on stdout (`MAX_HEADER = 256 KiB`).
  2. **`worker.py` (host-wide global execution mutex — `max_active_jobs = 1`):** Before executing either `segment` or `treat`, acquires an OS-level `fcntl.flock` lock on **`PHOTO_WORKER_LOCK_PATH`** (default `/run/snc-photo-treatment/worker.lock` on the LXC host; must be a host-shared bind mount if run in per-job containers) plus an in-process `threading.Lock` for embedded/unit calls. This guarantees Stage-1 ONNX inference and Stages 2–4 never overlap in RAM on the same LXC host across concurrent `photo/segment` and `photo/treat` dispatches. Supports `fail_fast=True` (`WorkerBusyError`) or bounded wait (`lock_timeout_s`).

#### 2.3 Worker Staged On-Disk Layout & Job Request/Response ABI (Contract for Child 3)
Every attempt receives a staged attempt directory (default `/work`, configurable via `--work-dir` / `PHOTO_WORKER_WORK_DIR`) and a writable output directory (default `/output`, configurable via `--output-dir` / `PHOTO_WORKER_OUTPUT_DIR`):

```text
<work_dir>/
  job.json                   # UTF-8 JSON job envelope (max 256 KiB, O_NOFOLLOW)
  input/
    source.<ext>             # Staged source photo (read-only)
    mask_override.png        # Optional human-approved/cached active mask (read-only)
    masks/<model>.png        # Optional cached Stage-1 masks for op="treat" (read-only)
<output_dir>/
  report.json                # Written atomically by worker.py; validated & framed by supervisor.py
  artifacts/...              # Composable output PNGs, optional SVG, manifest.json, telemetry.json
```

- **Request schema (`job.json`, `schema: "snc.photo-job/v1"`):**
  - Common fields: `schema`, `job_id` (ASCII slug/UUID), `op` (`"segment"` | `"treat"`), `source_rel_path` (relative path under `<work_dir>/input/`, validated against traversal & symlinks), `strict_native_engines: bool` (defaults to env `PHOTO_STRICT_NATIVE_ENGINES`, `true` in production Dockerfile, `false` in weight-free CI).
  - `op == "segment"`: `palette` (`BandPalette`, used for RGBA paper compositing), `cut_profile`, `model_profile`, `segmentation_provider`, `alpha_thresh` (default `56`), `max_px` (256..3600), optional `mask_override_rel_path`, optional `detect_candidates: bool = false`, optional `include_instruments: bool = false`, optional `prompts: {include_boxes, exclude_boxes, positive_points, negative_points}`.
  - `op == "treat"`: `recipe` (`snc.look-recipe/v1` with inline `palette`), optional `masks_rel_dir` (staged Stage-1 masks directory), optional `mask_override_rel_path`, optional `skip_mediums: list[str]`.
- **Response schema (`report.json` and supervisor `>I` frame header):**
  ```json
  {
    "status": "ok | failure",
    "job_id": "...",
    "op": "segment | treat",
    "worker_version": "0.1.0",
    "source_sha256": "<64-hex>",
    "runtime": {
      "python_version": "3.12.x",
      "resolved_cut_profile": "stage | promo | pet | frame",
      "resolved_mask_source": "fast-union | human-seg | u2net-pet | union | birefnet-pet | detector-first | mask-override | frame",
      "resolved_medium_engine": "didder | gmic | gimp-console | numpy | null",
      "vmhwm_mib": 0.0,
      "duration_ms": 0
    },
    "artifacts": [
      {
        "kind": "active_mask | raw_mask | telemetry | candidates | subject_cutout | silhouette_halo | paper_box | cutout_svg | manifest",
        "rel_path": "artifacts/...",
        "sha256": "<64-hex>",
        "bytes": 12345,
        "width": 1400,
        "height": 1400,
        "trim_box": [0, 0, 1400, 1400],
        "resolved_matte_color": "moss | paper.stock | none"
      }
    ],
    "failure": { "code": "...", "message": "...", "details": {} }
  }
  ```

#### 2.4 Package Directory Structure
```text
workers/photo-treatment/
  Dockerfile                     # Digest-pinned Debian Python 3.12, non-root 65532:65532, installs didder/gmic/gimp, PHOTO_STRICT_NATIVE_ENGINES=1
  .dockerignore
  pyproject.toml                 # Core deps: numpy, pillow, scipy; optional [onnx]: onnxruntime, rembg, huggingface-hub
  snc_photo_treatment/
    __init__.py                  # Public exports & __version__
    errors.py                    # Typed exception hierarchy
    schema.py                    # Pure-stdlib 1:1 parity with packages/shared/src/photo-treatment.ts + OKLCH palette derivation
    io_safe.py                   # Hardened decode, ICC->sRGB, EXIF, 16-bit, RGBA composite, O_NOFOLLOW, atomic writes
    segment.py                   # MaskProvider protocol, FakeMaskProvider, RembgSubprocessProvider, DetectorFirstSubprocessProvider, SHA-256 weight manifest verifier
    routing.py                   # Cut-Profile x Model-Profile matrix, photo telemetry, deterministic SHA-256 seeding, --skip-medium
    tone.py                      # Subject-only auto-tone, LED stage taming, gamma target, luminance
    mediums.py                   # Pluggable MediumEngine (native didder/gmic/gimp-console + fixed NumPy fallbacks, strict_native_engines fail-closed mode)
    cut.py                       # prepare_solid_mask, all 9 CUT_MODES, unified tear pulp, bounded safe SVG emitter
    compose.py                   # Stage 4 palette matting (zero AF hardcoding), paper-box emitter, streaming layer/manifest writer
    worker.py                    # Host-shared flock mutex (max_active_jobs=1), job.json/report.json ABI, split segment()/treat()
    supervisor.py                # Per-attempt watchdog (length-prefixed frame, wall deadline, process-group reaping, OOM detection)
    cli.py                       # Streaming offline CLI parity entrypoint (zero $HOME/.venv probing)
  tests/
    __init__.py
    fixtures/                    # 5 small synthetic deterministic RGB+mask golden fixtures
    test_schema_parity.py
    test_io_safe.py
    test_routing_segment.py
    test_mediums_cut_svg.py
    test_worker_supervisor.py
    test_golden_visual.py
```

Root harness registration (2-line integration matching `test:template-render`):
- `package.json`: `"test:photo-treatment": "PYTHONDONTWRITEBYTECODE=1 PYTHONPATH=workers/photo-treatment python3 -m unittest discover -s workers/photo-treatment/tests -p 'test_*.py' -v"`
- `scripts/run-unit-suites.sh`: `run_suite "photo-treatment worker tests" test:photo-treatment`

---

### 3. Module Contracts & Key Invariants

#### 3.1 `errors.py` — Typed Failure Hierarchy
All predictable failures raise subclasses of `PhotoTreatmentError(code: str, message: str, details: dict[str, Any] | None = None)`:
- `SchemaValidationError` (`issues: list[ValidationIssue]` carrying `{code, path, message}` matching `packages/shared/fixtures/photo-treatment/invalid-vectors.json` parity)
- `HardExcludedProviderError` (`code="HARD_EXCLUDED_PROVIDER"`)
- `ImageIngestError` (`IMAGE_SYMLINK_REJECTED`, `IMAGE_TOO_LARGE`, `IMAGE_ANIMATED_REJECTED`, `IMAGE_DECODE_FAILED`, `IMAGE_COLOR_PROFILE_FAILED`, `IMAGE_PATH_TRAVERSAL`)
- `SegmentationError` (`MASK_MISSING`, `MASK_NEAR_EMPTY`, `SEGMENTATION_SUBPROCESS_FAILED`, `PROFILE_MODEL_UNAVAILABLE`, `MODEL_HASH_MISMATCH`)
- `EngineSubprocessError` (`ENGINE_BINARY_MISSING`, `ENGINE_TIMEOUT`, `ENGINE_FAILED`, `INVALID_HEX_COLOR`)
- `SvgLimitError` (`SVG_DOT_LIMIT_EXCEEDED`, `SVG_BYTE_LIMIT_EXCEEDED`)
- `WorkerBusyError` (`WORKER_MUTEX_BUSY`)

#### 3.2 `schema.py` — Exact Parity with `@snc/shared` + OKLCH Palette Derivation
- Pure stdlib (`dataclasses`, `re`, `math`, `json`) — zero `pydantic` dependency.
- Mirrors every schema, constant, bound, default, and refinement in `packages/shared/src/photo-treatment.ts`:
  - `BandPalette`, `LookRecipe`, `TreatmentDials` (all 32 fields, bounds, and defaults), `SURFACE_TIER_SPECS`, `MEDIUM_IDS` (10), `CUT_MODES` (9), `CUT_PROFILES` (5), `MODEL_PROFILES` (2), `SEGMENTATION_PROVIDERS` (2), `MEDIUM_ENGINES` (6), `HARD_EXCLUDED_PROVIDERS` (including `isnet-general-use`, `bria-rmbg`, `briaai/RMBG-2.0`, `ultralytics/yolov8n`, `rf-detr[plus]`), `normalize_legacy_look_recipe`, and `format_deterministic_seed_input`.
- **Worker-owned numeric derivations (pinned by numeric golden vectors in `test_schema_parity.py`; TS parity explicitly out of scope for Child 2 since `@snc/shared` owns only `formatDeterministicSeedInput`):**
  - `derive_seed_u31(seed_input) -> int`: `int.from_bytes(hashlib.sha256(format_deterministic_seed_input(seed_input).encode("utf-8")).digest()[:4], "big") & 0x7FFFFFFF`.
  - **OKLCH `ResolvedPalette`:** Closed-form sRGB ↔ linear RGB ↔ LMS ↔ OKLab ↔ OKLCH conversion deriving `deep_ink` (`L = min(L, 0.24)`, `C = min(C * 0.72, 0.08)`), `dyed_stock` (`L = max(L, 0.86)`, `C = min(C * 0.35, 0.055)`), and `matte_pair` (max OKLCH $\Delta E_{\text{OK}}$ other swatch, tie-broken by swatch order) whenever omitted from `$extensions["snc.print"]`.
  - **Zero hardcoded Animal Future hex constants or swatch names (`"moss"`, `"clay"`, `"ochre"`, `"slate"`) anywhere in `snc_photo_treatment/`.**

#### 3.3 `io_safe.py` — Hardened Image Ingest & Atomic File I/O
- `resolve_confined_path(root: Path, rel_path: str) -> Path`: rejects absolute paths, `..` traversal, and symlinks outside `root` (`ImageIngestError("IMAGE_PATH_TRAVERSAL")`).
- `open_regular_nofollow(path: Path) -> int`: opens with `os.O_RDONLY | os.O_NOFOLLOW`, checks `stat.S_ISREG(st.st_mode)` (`ImageIngestError("IMAGE_SYMLINK_REJECTED")`).
- `decode_image_safe(...)`: single-pass `BytesIO` decode, deterministic handle closing, rejects animated/multi-frame (`is_animated` / `n_frames > 1`), enforces `im.width * im.height <= max_pixels` (`36_000_000`) pre-load, applies `ImageOps.exif_transpose`, normalizes 16-bit/float modes (`I;16`, `I;16B`, `I;16L`, `I`, `F`), applies ICC→sRGB via `PIL.ImageCms` (failing closed with `IMAGE_COLOR_PROFILE_FAILED` on corrupt profiles), composites alpha over `paper_rgb`, and downscales proportionally when `max_dim` is set.
- `atomic_write_bytes` & `atomic_save_image`: temp file in sibling directory + `fsync` + `os.replace`.

#### 3.4 `segment.py` & `routing.py` — Pluggable `MaskProvider`, Cut-Profile Matrix & Fail-Closed Invariant (A3 + O1/O2/O3)
- **`MaskProvider` Protocol:**
  - `generate_masks(image_rgb, *, model_names, multiscale_human=False) -> dict[str, np.ndarray]` (validates every model name against `is_hard_excluded_provider()` before dispatch, raising `HardExcludedProviderError`, and verifies SHA-256 against `models-manifest.json` in real ONNX providers).
  - `detect_candidates(image_rgb, *, include_instruments=False) -> list[SubjectCandidate]` (`id`, `label`, `score`, `bbox_xyxy`, `default_selected`).
  - `segment_from_prompts(image_rgb, *, prompts: SubjectPrompts) -> np.ndarray`.
- **Per-Stage-1 Subprocess Memory Reclamation:** `RembgSubprocessProvider` and `DetectorFirstSubprocessProvider` run inference inside short-lived subprocesses (`shell=False`, `timeout=STAGE1_TIMEOUT_S`, `ort.SessionOptions(intra_op_num_threads=4, inter_op_num_threads=1, enable_cpu_mem_arena=False, enable_mem_pattern=False)`) so the OS reclaims 100% of ONNX `BFCArena` / glibc RSS before Stages 2–4 run.
- **Cut-Profile × Model-Profile Routing Matrix** *(note: per Child 2 Acceptance A3 and Opus R2 O1, the `promo` + `fast-union` row below intentionally supersedes Epic `hjd3trga` Architecture §1.2's earlier `u2net`/`u2netp` wording)*:
  - **`mask_override_path` supplied:** bypasses ML, decodes via `io_safe`, aligns to working dimensions, enforces `< 1%` near-empty check (`SegmentationError("MASK_NEAR_EMPTY")`).
  - **`cut_profile == "frame"`:** skips ML completely (`mask_source="frame"`, full-frame `255` mask).
  - **`rembg` + `fast-union` (`<= 1.18 GiB`):**
    - `stage`: `u2net` + `u2net_human_seg` (+ 4-tile dark-window rescue on confirmed human scenes) + `u2netp`.
    - `promo` **(O1):** `u2net_human_seg` (+ 4-tile dark-window rescue) **ONLY** — never merges `u2net`/`u2netp`.
    - `pet`: `u2net` + `u2netp` (passed into `prepare_solid_mask`'s `pet` sharpness filter; blanket-heavy pet validation carried as residual in §1.3).
    - `auto`: runs `u2net` + `u2net_human_seg` (+ 4-tile rescue) + `u2netp`; classifies `stage` if human area passes threshold else `pet` (explicit `promo` required without BiRefNet).
  - **`rembg` + `union` (opt-in high-RAM/GPU, ORT arena off `~6.8 GiB`):**
    - `stage` / `auto`: `birefnet-general-lite` + `u2net_human_seg` (+ 4-tile rescue) + `u2net`.
    - `promo`: `birefnet-general-lite` + `u2net_human_seg` (+ 4-tile rescue).
    - `pet` **(O2):** requires `birefnet-general-lite` ONLY; raises `SegmentationError("PROFILE_MODEL_UNAVAILABLE")` if unavailable rather than silently degrading to `u2net`.
  - **`detector-first` (O5-gated opt-in provider, pure `Apache-2.0`):**
    - `auto` / `stage`: `RF-DETR-base` (`person`/`cat`/`dog`/`bird`) + person-attached `OWLv2` (`guitar`/`drum`/`cymbal`/`drumstick`) → `SAM 2.1 hiera-tiny`.
    - `promo`: `RF-DETR-base` (`person` boxes only) → `SAM 2.1 hiera-tiny`.
    - `pet`: `RF-DETR-base` (`cat`/`dog`/`bird` boxes only) → `SAM 2.1 hiera-tiny` (+ optional `ViTMatte-small` soft-fur refinement for `clean` mode).
    - **Detector-first failure paths:** If `RF-DETR-base` returns zero boxes, or returns only classes incompatible with the requested explicit profile (e.g., only `cat` on `promo`, or only `person` on `pet`), raise `SegmentationError("MASK_MISSING")` immediately; if `SAM 2.1` produces `< 1.0%` foreground pixels, raise `SegmentationError("MASK_NEAR_EMPTY")`.
  - **Fail-closed ML invariant (O3):** For every non-`frame` cut profile, missing/failed masks (`MASK_MISSING`) or `< 1.0%` foreground coverage above `dials.alpha_thresh` (`MASK_NEAR_EMPTY`) fail hard with `SegmentationError`. Never silently fall back to full-frame `mask_source="none"`.
- **Uniform `--skip-medium` filtering:** Applied unconditionally across every pack and preset before scheduling renders.

#### 3.5 `tone.py`, `mediums.py`, `cut.py`, & `compose.py` — Stages 2–4 Hardening & Engine Transparency
- **`mediums.py`:** Pluggable `MediumEngine` supporting all 10 canonical `MEDIUM_IDS`:
  - Native binaries (`didder`, `gmic`, `gimp-console`) run with `shell=False`, mandatory `timeout=SUBPROCESS_TIMEOUT_S`, strict `^#[0-9A-Fa-f]{6}$` hex validation, private `TemporaryDirectory`, and bounded stderr capture.
  - **No silent degradation in production Lane B:** Every render records `resolved_medium_engine` in both `manifest.json` and `report.json`. When `strict_native_engines=True` (production Lane B `Dockerfile` default via `PHOTO_STRICT_NATIVE_ENGINES=1`), missing `didder`/`gmic`/`gimp-console` on a native-backed medium under `medium_engine="auto"` **fails closed with `EngineSubprocessError("ENGINE_BINARY_MISSING")`** instead of silently degrading to NumPy. Local CLI / binary-free CI runs with `strict_native_engines=False` (or explicit `medium_engine="numpy"`), using the fixed non-inverted NumPy CMYK screen and NumPy fallbacks.
- **`cut.py`:** Ports all 9 `CUT_MODES` (`scissor`, `ripped`, `torn-rect`, `paper-cut`, `clean`, `face-snip`..`face-snip-4`), unifies `ripped` and `torn-rect` pulp tone resolution on `palette.tokens.paper.pulp`, and emits bounded safe SVGs (strict `#RRGGBB`, `xml.sax.saxutils.escape`, `MAX_SVG_DOTS = 25_000`, `MAX_SVG_BYTES = 2_097_152`, deterministic period coarsening up to 3 steps then fail-closed `SvgLimitError`).
- **`compose.py`:** Palette-driven Stage 4 matting (zero hardcoded AF names), composable layer outputs, persisted `trim_box` and `resolved_matte_color` in sidecar metadata on cached reruns, and streaming photo-by-photo execution (zero batch-wide `frames_data` list).

---

### 4. Verification Strategy (Weight-Free CI Proof for A1–A5)

Every acceptance line is mapped to deterministic, weight-free `unittest` tests runnable via `bun run test:photo-treatment` (and automatically included in `bun run test:unit`):

1. **A1:** Grounded by committed Sheets 1–5 in `.mockups/photo-treatment-bakeoff/`, closed sign-off `n7r32sdg`, quantitative O1 (`FullBand1.jpg`) + instrument ROI + whisker-band metrics in §1.2, and hard-exclusion/O5 weight-manifest tests.
2. **A2 (`test_schema_parity.py`):** Loads `packages/shared/fixtures/photo-treatment/*.json` verbatim (AF palette, 13 valid, 9 normalization, 47 invalid asserting exact issue `code` & `path`), verifies pinned numeric golden vectors for `derive_seed_u31` and OKLCH `deepInk`/`dyedStock`/`mattePair` derivations, and asserts zero hardcoded AF hexes in `snc_photo_treatment/*.py`.
3. **A3 (`test_routing_segment.py`):** Exercises every cell of Cut-Profile × Model-Profile × Provider via `FakeMaskProvider` (proving O1 `promo`+`fast-union` = `u2net_human_seg` only, O2 `pet`+`union` fails closed without BiRefNet, O3 missing & `<1%` masks raise `SegmentationError`, detector-first zero-box/wrong-class raises `MASK_MISSING`), plus `detect_candidates()`, `segment_from_prompts()`, `mask_override_path`, `HardExcludedProviderError` (including `isnet-general-use`), and `MODEL_HASH_MISMATCH`.
4. **A4 (`test_io_safe.py`, `test_mediums_cut_svg.py`, `test_worker_supervisor.py`):**
   - `test_io_safe.py`: path traversal, symlink (`O_NOFOLLOW`), decompression bomb (`>36 MP`), animated GIF/WebP, EXIF 90° transpose, ICC→sRGB + corrupt ICC, 16-bit PNG, RGBA-over-paper, atomic write.
   - `test_mediums_cut_svg.py`: all 10 mediums (including proving NumPy CMYK halftone produces dark shadows on light stock, not inverted negative!), `strict_native_engines=True` fail-closed `ENGINE_BINARY_MISSING` + `resolved_medium_engine` recording, all 9 cut modes, unified tear pulp, `--skip-medium` uniform filtering, `trim_box`/`resolved_matte_color` cache preservation, batch-order-invariant seeding, subprocess timeout + invalid hex refusal, SVG XSS escaping + `MAX_SVG_DOTS` coarsening & `MAX_SVG_BYTES` `SvgLimitError`.
   - `test_worker_supervisor.py`: host-shared `flock` + `threading.Barrier` rendezvous mutex test (zero sleeps!) proving concurrent `segment` + `treat` jobs serialize (`fail_fast=True` raises `WorkerBusyError`), staged `job.json`/`report.json` ABI round-trip for both `op="segment"` and `op="treat"`, supervisor length-prefixed frame parsing, wall-clock timeout process-group reaping, and bounded stderr.
5. **A5 (`test_golden_visual.py`):** Runs Stages 2–4 across 5 small synthetic deterministic `(rgb, mask)` fixtures under a non-AF band palette, asserting pure-NumPy/SciPy SSIM, MAE, alpha IoU, exact palette membership on quantized mediums, and XML-parseable (`xml.etree.ElementTree.fromstring`) bounded SVG cutpaths.
