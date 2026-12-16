---
id: "y9tdqbqt-shared-w3c-dtcg-2025-10-band-palette-and-snc-look-recipe-v1-contract"
title: "Shared W3C DTCG 2025.10 band-palette and snc.look-recipe/v1 contract"
created: "2026-12-16T17:37:03Z"
updated: "2026-12-16T17:37:03Z"
workflow: "dev"
tags: ["design-review"]
surfaces: ["code","press"]
stage: "designing"
parent: "hjd3trga-research-review-and-absorb-snc-records-rembg-and-printmaking-photo-treatment-pipeline"
kind: "feature"
domain: ["content","press"]
---
## Intent

Establish the shared, cross-language contract for creator band palettes (W3C DTCG `2025.10` subset), deterministic look recipes (`snc.look-recipe/v1`), canonical `TreatmentDials`, explicit surface tiers, and model/engine license allowlists so the photo-treatment worker (`workers/photo-treatment/`) and future press-kit extensions (`r2ka8s4k`) share one validated schema with zero hardcoded Animal Future constants.

## Boundaries

- Owns `packages/shared/src/photo-treatment.ts` (Zod schemas, TypeScript types, JSDoc behavioral contracts, re-export from `packages/shared/src/index.ts`), bundled Animal Future JSON preset fixture, and cross-language JSON schema/fixture test vectors consumed by both `@snc/shared` and Python.
- Keeps `BandPalette` strictly separate from `CreatorBrandColorSchema` (`creatorProfiles.brandColor`); does NOT modify database schemas, API routes, press-editor UI, or `workers/photo-treatment/` Python implementation (owned by Child 2 and Wave 2 children).
- Enforces license allowlist/exclusion enums at the schema boundary (hard-excluding `bria-rmbg`, `Mixbox`, `isnet-general-use`, `@imgly/background-removal-node`, `EdgeSAM`, Ultralytics `YOLOv8/11/26`, and `rfdetr[plus]`).

## Acceptance

- **A1 — W3C DTCG `2025.10` `BandPalette` schema:** `packages/shared/src/photo-treatment.ts` validates required structural color tokens (`ink.primary`, `paper.stock`, `paper.pulp`) and `2–6` ordered brand swatches (`id`, `label`, sRGB `$value` with strict `#RRGGBB` validation, optional `$extensions["snc.print"]` roles, `deepInk`, `dyedStock`, and `mattePair`), plus optional `grade.shadow`/`grade.highlight` and `screenprint.stops` bindings (`af6-screenprint` → `palette-screenprint`, `parchment-cut` → `paper-cut`).
- **A2 — Canonical `snc.look-recipe/v1` & `TreatmentDials`:** Defines a single canonical `snake_case` `TreatmentDials` schema with hard numeric min/max bounds (eliminating `v2`'s hyphen/underscore key split and unvalidated dial injection), content-hash deterministic seeding inputs `(user_seed, source_sha256, canonical_variant_key)`, and explicit surface tiers (`print_vinyl_12in`, `print_promo_hero`, `print_spot_cutout`, `web_responsive`) requiring a continuous-tone `web_safe_fallback` whenever a 1-bit/halftone medium targets fluid web slots.
- **A3 — License & cut-profile allowlists:** Schema encodes allowed segmentation model profiles (`fast-union`, `union`), cut profiles (`auto`, `stage`, `promo`, `pet`, `frame`), medium IDs, and explicit hard-excluded model/tool rejections.
- **A4 — Animal Future preset & cross-language test vectors:** Ships Animal Future's 6-color palette as a validated JSON preset fixture (reconciling `DEEP_INK_RGB["clay"]` vs `DEEP_INK_HEX["clay"]`) alongside positive and adversarial invalid JSON fixtures verified by `@snc/shared` unit tests (and consumable verbatim by Child 2's Python schema parity tests).
