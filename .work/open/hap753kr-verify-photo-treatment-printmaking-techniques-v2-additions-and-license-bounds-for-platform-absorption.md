---
id: "hap753kr-verify-photo-treatment-printmaking-techniques-v2-additions-and-license-bounds-for-platform-absorption"
title: "Verify photo-treatment printmaking techniques, v2 additions, and license bounds for platform absorption"
created: "2026-12-16T16:59:03Z"
updated: "2026-12-16T17:01:22Z"
workflow: "research"
stage: "researching"
rigor: "standard"
kind: "study"
artifacts: ".research/studies/photo-treatment-pipeline-platform-absorption.md"
---
## Question

Which findings from SNC's completed zero-AI procedural VFX and creative-toolchain research carry directly into `snc-platform`'s photo-treatment worker absorption, and what do external primary sources say about:
1. Raw upstream licenses for the exact packages/models used by `af_asset_cli_v2.py` (`rembg`, `U-2-Net`, `BiRefNet`/`DIS5K`, `didder`, `gmic`, `gimp`, `scipy`/`numpy`/`Pillow`, `onnxruntime`),
2. The printmaking, segmentation-union, browser gamma-scaling, and offset-RIP moiré invariants that constrain our platform output tiers, and
3. The new `v2` techniques (`emit_svg_assets` contour/halftone SVG vectorization, multi-face detection/crop, tear-pulp tinting) and any algorithm/runtime tradeoffs (Python `scipy.ndimage` vs Rust `ort` vs Node/Bun) relevant to the platform epic architecture?

## Bounds

- Port only platform-relevant source cards from sibling `/home/agent/projects/SNC/.research/sources/` into `.research/sources/` (skipping Kdenlive/Resolve video and Godot game shader cards that do not govern `snc-platform`'s photo-treatment worker).
- Verify raw upstream license files (`LICENSE` / official repo pages) and `v2`-specific techniques (e.g., Ramer-Douglas-Peucker / SVG vectorization, halftone SVG size/rendering limits, ONNX Runtime Python vs Rust `ort` vs Node bindings) from primary sources rather than relying solely on older search summaries.
- Produce one standalone synthesis at `.research/studies/photo-treatment-pipeline-platform-absorption.md` pinned in `artifacts`, with a non-blank `## Contradictions` section, passing `citations`, `contradictions`, and cross-family `review:grounding`.

## Stopping condition

Stop once the ported + newly verified source cards cover every license, algorithm, display-scaling, and runtime claim needed for the photo-treatment epic's `## Architecture`, all mechanical checks pass, and cross-family `review:grounding` passes.
