---
id: "hjd3trga-research-review-and-absorb-snc-records-rembg-and-printmaking-photo-treatment-pipeline"
title: "Research, review, and absorb SNC Records rembg and printmaking photo-treatment pipeline"
created: "2026-12-16T16:11:59Z"
updated: "2026-12-16T16:11:59Z"
workflow: "dev"
stage: "backlog"
domain: ["content","press"]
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
