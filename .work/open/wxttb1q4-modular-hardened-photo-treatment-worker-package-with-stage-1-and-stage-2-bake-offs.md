---
id: "wxttb1q4-modular-hardened-photo-treatment-worker-package-with-stage-1-and-stage-2-bake-offs"
title: "Modular hardened photo-treatment worker package with Stage-1 and Stage-2 bake-offs"
created: "2026-12-16T17:37:05Z"
updated: "2026-12-16T18:10:38Z"
workflow: "dev"
tags: ["design-review"]
surfaces: ["code","press"]
stage: "designing"
parent: "hjd3trga-research-review-and-absorb-snc-records-rembg-and-printmaking-photo-treatment-pipeline"
kind: "feature"
domain: ["content","press"]
depends_on: ["y9tdqbqt-shared-w3c-dtcg-2025-10-band-palette-and-snc-look-recipe-v1-contract","n7r32sdg-compare-native-didder-g-mic-and-gimp-newsprint-aesthetics-against-clean-room-math-for-photo-treatments@done"]
---
## Intent

Extract, modularize, and harden `/home/agent/projects/SNC/records/animal-future/deliverables/output/af-photo-cli/af_asset_cli_v2.py` into a tested, palette-agnostic Python 3.12 worker package under `workers/photo-treatment/snc_photo_treatment/`, opening with a bounded empirical Stage-1 segmentation bake-off and Stage-2 aesthetic bake-off before freezing final container binaries and Stage-1 heuristics.

## Boundaries

- Owns `workers/photo-treatment/` (`snc_photo_treatment/` modular Python package, CLI parity entrypoint for SNC Records offline workflows, PID-1 supervisor & Dockerfile modeled on `workers/template-render/`, and weight-free `pytest` + golden-metric suite).
- Does NOT add `pg-boss` queues, Postgres migrations, Garage S3 API routes, or creator web UI (owned by Wave 2 Child 3 and Child 4).
- Before any benchmarked model (`RF-DETR-Seg-N`, `ViTMatte`, `MobileSAM`) ships in production container defaults, it must carry the same raw primary `LICENSE` and weight/dataset-terms check recorded in `.research/studies/photo-treatment-pipeline-platform-absorption.md` (Opus R2 note O5).

## Acceptance

- **A1 — Empirical Stage-1 & Stage-2 bake-offs (Design checkpoint before freeze):**
  - Benchmark Stage-1 detector-first routing (`RF-DETR-Seg-N` + targeted single segmenter / `ViTMatte` trimap pet matting / `MobileSAM` on CPU) against `v2`'s `fast-union` and `union` on representative Animal Future stage, promo (with background furniture — Opus R2 O1), and pet photos, recording peak RSS (`VmHWM`), wall time, drumstick/guitar retention, and pet whisker fidelity.
  - Run a side-by-side Stage-2 aesthetic comparison comparing native `didder`, `gmic`, and `gimp-console` outputs against `v2`'s NumPy approximations and clean-room error diffusion, surfacing visual contact sheets for operator judgment (via `workflows.ux` if aesthetic direction needs sign-off) before freezing the worker's external binary list.
- **A2 — Modular palette-agnostic Python package & schema parity:** Decomposes `v2` into clean modules (`schema`, `io_safe`, `segment`, `tone`, `mediums`, `cut`, `compose`, `routing`, `cli`, `worker`, `supervisor`) with zero hardcoded Animal Future palette constants; validates byte-for-byte parity against Child 1's shared JSON fixtures (`BandPalette`, `snc.look-recipe/v1`, `TreatmentDials`), deterministic OKLCH-derived defaults for omitted stock/matte extensions, and streaming photo-by-photo memory execution.
- **A3 — Cut-profile routing, fail-closed segmentation, & Opus R2 edge-case closure:** Implements the Cut-Profile × Model-Profile routing matrix behind pluggable `MaskProvider` (`pet` under `fast-union` runs `u2net` + `u2netp`; explicit `promo` under `fast-union` avoids pulling background furniture/benches per O1; `union` + `pet` clarifies BiRefNet-only vs fallback per O2; missing, failed, or near-empty `<1%` masks raise typed `SegmentationError` per O3 instead of silently falling back to full-frame `mask_source="none"`).
- **A4 — Audit security, operational, & correctness hardening:** Enforces `MAX_IMAGE_PIXELS` cap (default `36 MP`), single-pass decode, EXIF transpose, ICC→sRGB color management, 16-bit normalization, RGBA-over-paper composite, animated/multi-frame & symlink rejection; mandatory timeouts + atomic writes on all external subprocesses; strict `#RRGGBB` + XML escaping + `MAX_SVG_DOTS`/`MAX_SVG_BYTES` caps on SVG emission; content-hash deterministic seeding; removal of `$HOME/.venv` probes & dead code; uniform `--skip-medium` pack filtering; preserved `trim_box`/matte metadata on cached reruns; unified tear pulp resolution; deterministic PIL handle closing; and a worker-side global execution mutex (`max_active_jobs = 1`) with per-Stage-1 subprocess ONNX RSS reclamation.
- **A5 — Weight-free CI unit & golden visual regression suite:** Ships `pytest` tests using `FakeMaskProvider` covering all cut-profile × model-profile matrix cells, fail-closed `SegmentationError` (missing + near-empty mask), all mediums, adversarial image/SVG/subprocess inputs, worker mutex enforcement, and 4–6 small synthetic/CC0 `(rgb, mask)` golden fixtures asserting SSIM, MAE, alpha IoU, palette membership, and bounded XML-valid SVG cutpaths without requiring live ONNX weights or GIMP in CI.
