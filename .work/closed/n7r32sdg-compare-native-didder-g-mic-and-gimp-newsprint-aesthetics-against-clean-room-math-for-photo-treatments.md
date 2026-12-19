---
id: "n7r32sdg-compare-native-didder-g-mic-and-gimp-newsprint-aesthetics-against-clean-room-math-for-photo-treatments"
title: "Compare native didder, G'MIC, and GIMP newsprint aesthetics against clean-room math for photo treatments"
created: "2026-12-16T18:02:25Z"
updated: "2026-12-19T05:34:46Z"
workflow: "ux"
stage: "done"
kind: "direction"
mockups: [".mockups/photo-treatment-bakeoff"]
---
## Intent

Produce side-by-side visual aesthetic comparison contact sheets across Animal Future's core photo types (pet fur/whiskers, drummer with sticks, dark red-LED live stage, B&W portrait) comparing native external CLI plugins (`didder`, `gmic`, `gimp-console` `gegl:newsprint`) against `af_asset_cli_v2.py`'s pure-NumPy approximations before freezing the external binary list in Child 2 (`wxttb1q4`).

## Options to Compare

1. **Halftone & Newsprint (`01-halftone-gmic-vs-numpy-vs-gimp.png`):**
   - Native `gimp-console` (`gegl:newsprint` black-on-white & CMYK diamond)
   - `v2` pure-NumPy `rotated_am_screen` fallback
   - Native `gmic` (`fx_halftone` & `fx_engrave` / `ditheredbw`)
   - `v2` pure-NumPy `pop-halftone` (45° staggered inv-circle + YCbCr hue lock)
2. **Dithering (`02-dither-didder-vs-numpy-bayer.png`):**
   - Native `didder` (`Atkinson`, `Sierra3`, `FloydSteinberg`, `Bayer 4x4`) across 2-color zine, 3-color riso, and 6-color palette screenprint
   - `v2` pure-NumPy `Bayer 4x4` fallback (and luminance-linearized vs sRGB comparison)

## Mockups

### Captured Comparison Sheets (`.mockups/photo-treatment-bakeoff/`)

- **Preview gallery:** `.mockups/photo-treatment-bakeoff/index.html`
- **Sheet 1 (Halftone & Newsprint):** `.mockups/photo-treatment-bakeoff/01-halftone-gmic-vs-numpy-vs-gimp.png`
  - Compares Source Crop, native `gimp-console` (`gegl:newsprint` BW & CMYK diamond), `v2` NumPy `rotated_am_screen` (BW & CMYK), native `gmic fx_halftone`, `v2` NumPy `pop-halftone`, and native `gmic fx_engrave` across `tabby-cat`, `charles-drums`, `jarod-red-club`, and `AF09-leanna`.
  - **Observed visual findings:**
    - `v2`'s NumPy CMYK fallback is currently inverted (negative/cyan wash), whereas native `gimp-console` `gegl:newsprint` (CMYK) delivers rich, warm magazine halftones.
    - Native `gmic fx_halftone` gives bolder, punchier screenprint posterization than `v2`'s softer NumPy `pop-halftone`.
    - Native `gmic fx_engrave` yields a compelling woodcut/linocut style worth considering as a new medium.
- **Sheet 2 (Dithering):** `.mockups/photo-treatment-bakeoff/02-dither-didder-vs-numpy-bayer.png`
  - Compares native `didder` (`Atkinson`, `Sierra3`, `FloydSteinberg`) vs. `v2` NumPy `Bayer4` across 2-color zine, 3-color riso, and 6-color AF palette.
  - **Observed visual findings:** Native `didder` error diffusion preserves substantially finer whiskers, midtone texture, and tactile zine grain than `v2`'s blocky NumPy `Bayer4`.
- **Sheet 3 (Stage-1 Segmentation CPU Benchmark — Spike A):** `.mockups/photo-treatment-bakeoff/03-stage1-segmentation-benchmark.png`
  - Live Debian host `VmHWM` benchmarks across 5 Animal Future photos: `RF-DETR-base` (`Apache-2.0`, `579.5 MiB`, `0.60 s`/photo, 5/5 perfect subject class + per-person boxes), `rembg fast-union` (`1,180.7 MiB` max per-model RSS, `~2.0 s`/photo), `ViTMatte-small` (`MIT`, `851.0 MiB`, `1.29 s`/photo), vs. `birefnet-general-lite` (`12,236.1 MiB` / `12.0 GiB`, `10.76 s`/photo).
- **Sheet 4 (Instrument-Aware Open-Vocab Stage-1 Benchmark — Spike A.2):** `.mockups/photo-treatment-bakeoff/04-stage1-spike-a2-open-vocab-sam2.png`
  - Live Debian host `VmHWM` benchmarks for `OWLv2-base-patch16-ensemble` fp32 (`Apache-2.0`, `1,818.1 MiB`, `4.95 s`/photo — detected guitars, drums, cymbals, drumsticks, microphones, and cat), `SAM 2.1 hiera-tiny` (`Apache-2.0` / Meta SA-V, `1,026.7 MiB`, `1.91 s`/photo), `rembg:isnet-general-use` (`1024×1024`, ORT arena off, `987.4 MiB`, `1.88 s`/photo), `BiRefNet-lite-512` (`1,986.3 MiB`, `2.58 s`/photo), and arena-bounded `birefnet-general-lite` (`6,781.5 MiB`, `10.19 s`/photo).
- **Sheet 5 (Apples-to-Apples `v2` Stylistic Scissor-Cut Comparison):** `.mockups/photo-treatment-bakeoff/05-stage1-v2-scissor-cut-comparison.png`
  - Runs `af_asset_cli_v2.py`'s exact `prepare_solid_mask` + `cut_printed_sheet(cut_mode="scissor")` with `v2` default dials across all 5 Stage-1 masks (`v2 fast-union`, `v2 union`, `ISNet-1024 ∪ human_seg`, `SAM 2.1 ∪ ISNet-1024`, and pure `Apache-2.0` `RF-DETR + OWLv2 → SAM 2.1`).

### Operator-Approved Direction

1. **Stage 2 (Aesthetic engines):** Stay on native **`didder`**, **`gmic`**, and **`gimp-console`** (`gegl:newsprint`) in the private Lane B Debian worker (fixing `v2`'s inverted NumPy CMYK fallback for safety). Skip `gmic fx_engrave` for Wave 1 (keep the focused 10-medium catalog, extensible later). Any future clean-room replacement must be a full faithful reimplementation verified against native, never a degraded approximation.
2. **Stage 1 (Segmentation — Auto Mode + Opt-In Human Subject Picker):**
   - Keep Auto Mode lean (`< 1.2 GiB` peak RSS, avoiding `12.2 GiB` `birefnet-general-lite` as default) with `v2`'s per-profile routing, swapping `birefnet-general-lite` out for **`ISNet-1024` (`987 MiB`)** alongside `u2net_human_seg` (with 4-tile dark-window rescue) and **`RF-DETR-base` (`580 MiB`)** for pet/person-count detection (eliminating filename guessing):
     - `pet`: `ISNet-1024` (or `RF-DETR → SAM 2.1`) alone — avoids `u2net` blanket/seat saliency.
     - `promo`: `u2net_human_seg` (+ 4-tile rescue) + `ISNet-1024` — avoids `u2net`/`u2netp` benches/walls/trees.
     - `stage`: `ISNet-1024` + `u2net_human_seg` (with `fast-union` selectable for softer `u2net` snips, and high-RAM `union` opt-in only).
   - Expose clean opt-in worker hooks in Child 2 (`detect_candidates()` via `RF-DETR` + `OWLv2`, `segment_from_prompts()` via `SAM 2.1`, and `mask_override` input) so Wave 2's Studio UI lets bands toggle context-dependent subjects (e.g., vocalist mic vs. stray mic, drum hardware) and reuse the confirmed mask across all print mediums.
