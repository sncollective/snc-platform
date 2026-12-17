---
id: "pqcgcn0g-emit-separate-silhouette-halo-and-paper-box-layers-from-photo-treatment-worker"
title: "Emit separate silhouette_halo and paper_box layers from photo-treatment worker"
created: "2026-12-17T23:54:12Z"
updated: "2026-12-17T23:54:12Z"
stage: "backlog"
---
The Creator Studio output inspector (`apps/web/src/components/photo-treatment/treatment-output-inspector.tsx`) and `PhotoTreatmentStoredArtifactSchema` (`packages/shared/src/photo-treatment-api.ts`) already support forward-compatible `silhouette_halo` and `paper_box` composable raster layers.

Today's `Worker._treat` (`workers/photo-treatment/`) and `completeTreatment` (`apps/api/src/jobs/handlers/photo-treatment.ts`) emit `subject_cutout`, `active_mask`, `cutout_svg`, and `manifest` (with matte compositing baked into `subject_cutout` when `matte_mode` is `silhouette` or `scrap`).

When ready to deliver separate composable matte layers to designers, extend `Worker._treat`, `PhotoTreatmentWorkerArtifactSchema`, and `completeTreatment` to emit standalone `silhouette_halo` and `paper_box` PNGs alongside `subject_cutout`.
