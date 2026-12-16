---
id: "qkddd1w8-scout-detector-plus-prompted-segmentation-and-pet-matting-models-for-cpu-lxc-photo-treatment"
title: "Scout detector-plus-prompted segmentation and pet matting models for CPU LXC photo treatment"
created: "2026-12-16T17:32:43Z"
updated: "2026-12-16T17:34:14Z"
workflow: "research"
stage: "done"
kind: "scout"
---
## Question

Can a two-stage "identify subjects first, then segment/matte targeted instances" pipeline (e.g., an Apache-2.0/MIT detector + box-prompted SAM 2.1 / MobileSAM / EdgeSAM, or class-routed pet/human matting) outperform `af_asset_cli_v2.py`'s 4-model `rembg` union + Voronoi pinch-splitting + filename-guessing heuristics on a CPU-only 4–12 GB Debian LXC — recovering RAM, improving pet fur and band/instrument masks, and avoiding AGPL/CC BY-NC licenses?

## Bounds

- Evaluate strictly Apache-2.0 / MIT / BSD models and ONNX CPU feasibility (no GPU assumed on the Debian LXC; RAM envelope 4–12 GB).
- Check both halves:
  1. **Lightweight subject/instance detection** (person, dog, cat, guitar/drums/instruments — COCO vs open-vocab like `OWLv2`, `Florence-2`, `GroundingDINO`, `RF-DETR`, `RT-DETR`, `YOLOX`, explicitly checking license traps such as Ultralytics AGPL-3.0).
  2. **Box-prompted segmentation & pet/fur matting** (`SAM 2.1` tiny/small ONNX, `MobileSAM`, `EdgeSAM`, `SlimSAM`, `ViTMatte`, `MODNet`, `BiRefNet_dynamic` / `BiRefNet_HR-matting` — verifying license, ONNX CPU RAM/latency, and behavior on thin objects like drumsticks and pet whiskers/fur).
- Record actionable positive/negative results in `## Findings` to decide whether `hjd3trga`'s `## Architecture` should keep `rembg` behind `MaskProvider` for Wave 1 or pivot Stage 1 immediately.

## Findings

### Positive Findings (Commercially Viable on a CPU-Only 4–12 GB Debian LXC)

1. **Two-stage "detect subjects first, then segment/matte" is genuinely viable and directly addresses `v2`'s biggest RAM + heuristic pain points:**
   - **Apache-2.0 subject/instance detectors (verified directly from upstream `LICENSE` + `README.md`):**
     - **`RF-DETR-Seg-N` / `RF-DETR-Seg-S`** (`roboflow/rf-detr`, `Apache-2.0` for all `RF-DETR-Seg` sizes Nano–2XL and `RF-DETR-N/S/M/L` detection + `RF-DETR Keypoint`): `33.6M` params (`312×312`, `63.0 COCO AP50`) to `33.7M` (`384×384`, `66.2 AP50`), with native ONNX export. Gives **per-instance masks and class labels** (`person`, `dog`, `cat`, `bird`, etc.) in one lightweight pass — directly eliminating `v2`'s filename `pet_tokens` guessing, `u2net_human_seg` pixel-area hacks, and Voronoi pinch-splitting of touching bandmates or pets.
     - **`D-FINE-N` / `D-FINE-S`** (`Apache-2.0`): `3.8M` / `10.2M` params (`640×640`), ultra-lightweight bounding-box detection on CPU.
     - **`YOLOX`** (`Megvii-BaseDetection/YOLOX`, `Apache-2.0`): mature ONNX CPU detector alternative.
   - **Permissive promptable segmentation & alpha matting (verified directly from upstream `LICENSE`):**
     - **`MobileSAM`** (`ChaoningZhang/MobileSAM`, `Apache-2.0`, ~10.1M params / ~40 MB ONNX, ~300–350 MB RAM): box-prompted segmentation runs encoder once per image and decodes each prompt box in milliseconds on CPU — enabling both automated per-instance masks AND future 1-click UI include/exclude refinement.
     - **`SAM 2 / SAM 2.1`** (`facebookresearch/sam2`, `Apache-2.0`, ~38.9M params Tiny / ~78 MB): permissive, but its video memory-attention architecture is noticeably heavier on plain CPU than single-image `MobileSAM` unless exported/quantized to INT8.
     - **`ViTMatte`** (`hustvl/ViTMatte`, `MIT` license, ~1–2 GB RAM): state-of-the-art fur/hair alpha matting when fed an automatic trimap eroded/dilated from a rough instance mask (e.g., `RF-DETR-Seg` `dog`/`cat` mask → trimap → `ViTMatte`), giving high-fidelity pet whiskers/fur without training a custom pet model.
     - **`BiRefNet_dynamic`** (`MIT` repo header, same `DIS5K` dataset caveat as `BiRefNet`, ~1.5–3 GB RAM in ONNX): strongest zero-trimap single-model fur/detail segmenter, available in community ONNX conversions.
     - **`MODNet`** (`Apache-2.0`, ~200–500 MB RAM): very fast on CPU, but portrait-tuned and weaker on complex pet fur.

2. **RAM recovery architecture ("smart routing" replacing 4-model whole-image voting):**
   - Instead of blindly running 4 whole-image models (`birefnet-lite` + `u2net` + `u2net_human_seg` + `u2netp` = `7.43 GiB` peak RSS) plus 4-window multiscale rescue:
     - **Step 1a (`RF-DETR-Seg-N` or `D-FINE-N`, `Apache-2.0`, ~200–400 MB):** Detects scene classes (`person` × N, `dog`/`cat`) and per-instance boxes/masks in one fast pass.
     - **Step 1b (Class-routed single segmenter/matter, sequential teardown):**
       - *Pet photos:* Route detected `dog`/`cat` crop + rough mask trimap → **`ViTMatte` (`MIT`)** or single foreground segmenter (clean fur/whiskers, ~1–2 GB RAM).
       - *Band / stage photos:* Use `RF-DETR-Seg` per-person instances for clean bandmate separation & `Face Zoom` splits (no pinch-splitting!), paired with **1 single foreground/saliency pass** (`u2net` or `BiRefNet_dynamic` on the union subject crop) specifically to capture held instruments (`guitar`, `drumsticks`, `mic`) that COCO doesn't label.

### Negative Findings & Traps Discovered

1. **COCO 80 classes does NOT include `guitar`, `bass`, `drum kit`, or `microphone`:**
   - Standard COCO detectors (`RF-DETR`, `RT-DETR`, `D-FINE`, `YOLOX`) detect `person`, `dog`, `cat` out of the box, **not musical instruments**. Detecting instruments by class requires either (a) pairing COCO person instances with a single general foreground/saliency model on the expanded subject region, or (b) an open-vocabulary detector such as **`GroundingDINO`** (`IDEA-Research/GroundingDINO`, verified `Apache-2.0`), which is heavier on CPU and needs live benchmarking before committing.
2. **License landmines caught via primary `LICENSE` inspection (hard-excluded):**
   - **`EdgeSAM`** (`chongzhou96/EdgeSAM/master/LICENSE`): **`S-Lab License 1.0` — strictly non-commercial only.** Do NOT use despite its strong CPU speed.
   - **Ultralytics `YOLOv8` / `YOLO11` / `YOLO26`:** **`AGPL-3.0`** (confirmed by `RF-DETR` README and upstream terms; excluded from self-hosted commercial SaaS without commercial license).
   - **`RF-DETR` `Atto`/`Femto`/`Pico`/`XL`/`2XL` detection (`rfdetr[plus]`):** Roboflow Platform Model License (**PML 1.0** — commercial self-hosting requires Enterprise add-on). Stick strictly to the `Apache-2.0` tiers (`RF-DETR-N/S/M/L` detection, all `RF-DETR-Seg` sizes, `RF-DETR Keypoint`).
   - **`SlimSAM`:** upstream GitHub `main/LICENSE` returned HTTP 404 (unverified; do not assume permissive without checking).
   - **`MatteFormer`:** Apache-2.0 repo with isolated `CC BY-NC 4.0` utility files (`utils/logger.py`); prefer `ViTMatte` (`MIT`).

### Architectural Recommendation for `hjd3trga`

- **Keep `MaskProvider` pluggable in `hjd3trga` Wave 1** rather than hard-committing Stage 1 to `v2`'s 4-model union or to an unbenchmarked detector+SAM stack before testing on real Animal Future stage/pet photos.
- **Add a bounded Stage-1 empirical bake-off (alongside the Stages 2–4 aesthetic bake-off the operator wants!)** as an early Wave 1 validation checkpoint before porting `v2`'s ~1,000 lines of heuristic pinch-splitting / multiscale rescue code:
  1. Benchmark `RF-DETR-Seg-N` (`Apache-2.0`) + single foreground model / `ViTMatte` (`MIT`) / `MobileSAM` (`Apache-2.0`) on 6–8 real Animal Future stage, promo, and pet photos on CPU (measuring peak RSS `VmHWM`, wall time, drumstick/guitar retention, and pet whisker quality vs. `v2`'s `fast-union` and `union`).
  2. In parallel, run a visual aesthetic bake-off on Stages 2–4 comparing `didder` / `gmic` / `gimp-console` native plugins against `v2`'s clean-room NumPy approximations so we don't lose aesthetic richness before freezing the Wave 1 medium engines.
