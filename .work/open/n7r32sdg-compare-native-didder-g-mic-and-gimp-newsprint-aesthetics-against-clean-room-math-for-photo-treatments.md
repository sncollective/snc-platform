---
id: "n7r32sdg-compare-native-didder-g-mic-and-gimp-newsprint-aesthetics-against-clean-room-math-for-photo-treatments"
title: "Compare native didder, G'MIC, and GIMP newsprint aesthetics against clean-room math for photo treatments"
created: "2026-12-16T18:02:25Z"
updated: "2026-12-16T18:10:07Z"
workflow: "ux"
stage: "exploring"
kind: "direction"
mockups: ".mockups/photo-treatment-bakeoff"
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
  - Live Debian host `VmHWM` benchmarks across 5 Animal Future photos: `RF-DETR-base` (`Apache-2.0`, `579.5 MiB`, `0.60 s`/photo, 5/5 perfect subject class + per-person boxes), `rembg fast-union` (`1,180.7 MiB` max per-model RSS, `~2.0 s`/photo, catches drumsticks/guitars/dim bandmates), `ViTMatte-small` (`MIT`, `851.0 MiB`, `1.29 s`/photo, clean pet fur & halo-free background removal), vs. `birefnet-general-lite` (`12,236.1 MiB` / `12.0 GiB`, `10.76 s`/photo).

### Proposed Direction for Operator Sign-Off

1. **Stage 2 (Aesthetic engines):** Keep native **`didder`**, **`gmic`** (including `fx_halftone` + `fx_engrave` woodcut candidate!), and **`gimp-console`** (`gegl:newsprint` CMYK/BW) available in the private Lane B Debian LXC worker — OR only replace a plugin with clean-room math once a visual diff matches/beats the native sheet (and fix `v2`'s inverted NumPy CMYK fallback regardless).
2. **Stage 1 (Segmentation):** Adopt **`RF-DETR-base` (`580 MiB`) + `rembg fast-union` (`1.18 GiB`) + optional `ViTMatte-small` (`851 MiB`)** as the lean **<1.2 GiB peak RSS** default (fits a 4 GB physical RAM LXC cleanly, kills filename-guessing and Voronoi pinch-splitting, and avoids `birefnet-general-lite`'s live `12.2 GiB` CPU RAM spike).
