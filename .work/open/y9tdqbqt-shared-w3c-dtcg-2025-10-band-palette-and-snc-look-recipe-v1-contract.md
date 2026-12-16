---
id: "y9tdqbqt-shared-w3c-dtcg-2025-10-band-palette-and-snc-look-recipe-v1-contract"
title: "Shared W3C DTCG 2025.10 band-palette and snc.look-recipe/v1 contract"
created: "2026-12-16T17:37:03Z"
updated: "2026-12-16T18:12:12Z"
workflow: "dev"
tags: ["design-review"]
surfaces: ["code","press"]
stage: "implementing"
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

## Design

### 1. Chosen Approach & Alternatives

- **Chosen:** Author a runtime-neutral Zod v4 schema module at `packages/shared/src/photo-treatment.ts` using `z.strictObject(...)` (matching `template-artifact.ts`; zero `node:` imports; value-imported by `@snc/api` and **type-only imported** by `@snc/web` to honor `web-zod-mini`), re-exported from `packages/shared/src/index.ts`, paired with raw JSON cross-language fixture vectors under `packages/shared/fixtures/photo-treatment/` and Vitest coverage in `packages/shared/tests/photo-treatment.test.ts`.
- **Single source of truth for Animal Future preset:** `packages/shared/fixtures/photo-treatment/animal-future-palette.dtcg.json` is the **sole** copy of Animal Future's 6-color palette — zero hardcoded Animal Future hex constants or preset objects exist in `packages/shared/src/photo-treatment.ts`. Both Vitest (`@snc/shared`) and Child 2's `pytest` (`workers/photo-treatment/`) load that exact JSON file directly.
- **Alternatives rejected:**
  - *Overloading `CreatorBrandColorSchema` (`creator.ts`):* `brandColor` is a single 1-of-8 web UI accent hex; printmaking requires structured ink, paper stock, wood-pulp, and 2–6 ordered brand swatches with role bindings.
  - *Duplicating `v2`'s hyphen/underscore dial keys:* Silently splits consumer reads (`xerox-bias` vs `xerox_bias`). Enforce `z.strictObject` canonical `snake_case` keys so legacy hyphen/unknown keys fail closed at validation.

---

### 2. Artifact Homes & Module Boundaries

- `packages/shared/src/photo-treatment.ts` — Zod v4 schemas (`z.strictObject`), exported `const` catalogs, TypeScript types, and JSDoc-documented helper functions (`platform-lint` `always-tier-jsdoc` compliant, zero `node:` imports, zero hardcoded AF palette constants).
- `packages/shared/src/index.ts` — add `export * from "./photo-treatment.js";`.
- `packages/shared/fixtures/photo-treatment/`:
  - `animal-future-palette.dtcg.json` — sole source of truth for Animal Future's canonical 6-color palette (reconciling `DEEP_INK_RGB["clay"]` vs `DEEP_INK_HEX["clay"]` consistently to `#181210` with `#141414` primary ink).
  - `valid-look-recipes.json` — positive `snc.look-recipe/v1` vectors covering all four surface tiers (`print_vinyl_12in`, `print_promo_hero`, `print_spot_cutout`, `web_responsive` with structured `web_safe_fallback`), partial-`dials` default filling, palette ref + inline palette, per-medium `medium_color` rules, and **exact expected canonical seed strings** for cross-language verification.
  - `normalization-vectors.json` — explicit cross-language **normalize-then-validate** oracle: each entry pairs a legacy/CLI-alias input (`af6-screenprint`, `gmic-halftone`, `parchment-cut`, `band`, legacy fixed color tokens `ink`/`af6`/`cmyk`/`natural`/`pop`, legacy `parchment` → `paper.stock`, legacy `gmic_dot`/`gmic-dot` → `halftone_dot`) with its **exact expected normalized canonical recipe** and expected `formatDeterministicSeedInput()` string.
  - `invalid-vectors.json` — adversarial invalid payloads covering XSS hex injection, DTCG hex/component mismatch, duplicate swatch IDs, `<2` or `>6` swatches, self/unknown `mattePair` or `TokenRef` bindings, non-`"auto"` `medium_color` on fixed-color mediums, hyphenated legacy dial keys, out-of-range dials, `max_px` exceeding `SURFACE_TIER_SPECS[tier].maxDimensionPx`, missing `web_safe_fallback` on non-web-safe `web_responsive` recipes (including `sunprint` with `dot_mix > 0.01`), `emit_svg` on web tier without `attachment_only`, unnormalized legacy aliases rejected by strict `parseLookRecipe`, and every hard-excluded model/tool identifier.
- `packages/shared/tests/photo-treatment.test.ts` — Vitest unit tests verifying every schema invariant, helper, and loading every JSON fixture file verbatim via `node:fs`.

---

### 3. Contracts & Invariants

#### 3.1 W3C DTCG `2025.10`-Shaped `BandPalette` (`schema: "snc.band-palette/v1"`)
- **Explicit DTCG deviation note:** Individual color values use W3C DTCG `2025.10` token syntax (`$type: "color"`, `$value: { colorSpace: "srgb", components: [r, g, b], hex }`), while `swatches` is an **ordered JSON array** inside a DTCG-shaped envelope rather than an unordered DTCG token group object because deterministic per-photo swatch rotation requires explicit swatch order.
- **`StrictHexColorSchema`:** `/^#[0-9A-Fa-f]{6}$/` — strictly rejects CSS functions, quotes, angle brackets, or 3/8-digit shorthands.
- **`DtcgSrgbColorValueSchema`:** `z.strictObject({ colorSpace: z.literal("srgb"), components: [r, g, b], hex })` with finite `[0, 1]` components and refinement verifying `hex` matches `Math.round(c * 255)` within `±1` per channel.
- **`BandPaletteSchema` (`z.strictObject`):**
  - `schema`: literal `"snc.band-palette/v1"`, `id` (ASCII slug), `label`.
  - `tokens`: required `ink: { primary: DtcgColorTokenSchema }` and `paper: { stock: DtcgColorTokenSchema, pulp: DtcgColorTokenSchema }`.
  - `swatches`: `2–6` `BandPaletteSwatchSchema` items with unique ASCII `id`s disjoint from reserved core refs (`ink.primary`, `paper.stock`, `paper.pulp`). Optional `$extensions["snc.print"]` carries `roles` (`xerox-stock | riso-ink | sunprint-ink | matte | screenprint | paper-box`), optional `deepInk: StrictHexColor`, optional `dyedStock: StrictHexColor`, and optional `mattePair: SwatchId` (must reference a different swatch in the same palette, never self). *(Ownership boundary: when `deepInk`, `dyedStock`, or `mattePair` are omitted, deterministic OKLCH fallback derivation is owned exclusively by Child 2's Python worker, not duplicated in `@snc/shared`.)*
  - **`TokenRef` semantics:** Any color reference (`medium_color`, `matte_color`, `web_safe_fallback.medium_color`, `bindings.grade.*`, `bindings.screenprint.stops[*]`) accepts either a core token ref (`ink.primary`, `paper.stock`, `paper.pulp`) or a declared swatch `id` — preserving `v2`'s support for `paper.stock` (`parchment`) as both a Xerox stock and a matte color.
  - Optional `bindings`: `grade?: { shadow?: TokenRef, highlight?: TokenRef }` and `screenprint?: { stops: TokenRef[] (4..8) }`, every `TokenRef` cross-validated against core refs + declared swatch IDs.

#### 3.2 Closed Vocabularies, Per-Medium Color Rules, License Guardrails, & Normalization Boundary
- **Closed `MEDIUM_IDS` catalog & per-medium `medium_color` contract:**
  - *Token-parameterized mediums* (`medium_color` accepts `"auto"` or `TokenRef`, defaulting to `"auto"`):
    1. `"xerox-flyer"` (dyed stock token; `webSafe: true`)
    2. `"riso-poster"` (spot ink token; `webSafe: false`)
    3. `"riso-2drum"` (spot ink drum token; `webSafe: false`)
    4. `"sunprint"` (cyanotype/duotone ink token; `webSafe: true` **only** when `dials.dot_mix <= 0.01`)
  - *Fixed / full-palette mediums* (`medium_color` must be `"auto"` or omitted — normalized to `"auto"`; setting an explicit swatch ID is rejected as invalid):
    5. `"bw-newsprint"` (always uses `ink.primary` on `paper.stock`; `webSafe: false`)
    6. `"bw-zine"` (always uses `ink.primary` on `paper.stock`; `webSafe: false`)
    7. `"palette-screenprint"` (uses `bindings.screenprint.stops` or full palette swatches; `webSafe: false`)
    8. `"pop-halftone"` (full color input; `webSafe: false`)
    9. `"cmyk-newsprint"` (CMYK process separation; `webSafe: false`)
    10. `"brand-photo"` (uses `bindings.grade` or full color input; `webSafe: true`)
- **Closed `CUT_MODES` catalog (9 values):** `"scissor"`, `"ripped"`, `"torn-rect"`, `"paper-cut"`, `"clean"`, `"face-snip"`, `"face-snip-2"`, `"face-snip-3"`, `"face-snip-4"`.
- **Closed `CUT_PROFILES` catalog (5 values):** `"auto"`, `"stage"`, `"promo"`, `"pet"`, `"frame"`.
- **Closed provider/engine allowlists + standalone denylist guard:**
  - `model_profile`: `"fast-union" | "union"`, `segmentation_provider`: `"rembg" | "detector-first"` (default `"rembg"`), `medium_engine`: `"auto" | "numpy" | "clean-room" | "didder" | "gimp-console" | "gmic"` (default `"auto"`), `execution_lane`: literal `"internal_service"` (default `"internal_service"`, explicitly scoped to Lane B private worker execution).
  - `HARD_EXCLUDED_PROVIDERS` (`bria-rmbg`, `mixbox`, `isnet-general-use`, `@imgly/background-removal-node`, `edgesam`, `yolov8`, `yolo11`, `yolo26`, `rfdetr-plus`) enforced by exported `isHardExcludedProvider(name)` (case-insensitive / normalized prefix match catching variants like `yolov8n-seg` / `yolo11s-seg`) for dynamic/CLI admission checks.
- **Explicit normalize-then-validate boundary (identical in TypeScript and Python):**
  - Strict parsers (`parseBandPalette`, `parseLookRecipe`) accept **canonical IDs only** and reject legacy aliases.
  - Explicit normalizers run at CLI/import boundaries before strict parsing:
    - `normalizeLegacyMediumId`: `"af6-screenprint" → "palette-screenprint"`, `"gmic-halftone" → "pop-halftone"`.
    - `normalizeLegacyCutMode`: `"parchment-cut" → "paper-cut"`.
    - `normalizeLegacyCutProfile`: `"band" → "stage"`.
    - `normalizeLegacyColorToken(token, canonicalMedium)`: maps `"parchment" → "paper.stock"`, and maps legacy fixed-medium color tags (`"ink"`, `"af6"`, `"cmyk"`, `"natural"`, `"pop"`) → `"auto"` when paired with a fixed-color medium.
    - `normalizeLegacyLookRecipe`: applies all ID/color normalizers plus renames legacy `dials["gmic_dot"]` / `dials["gmic-dot"]` → `dials["halftone_dot"]` before handing the canonical candidate to `parseLookRecipe`.
- **Web-safe fallback contract:**
  - `WEB_SAFE_FALLBACK_MEDIUM_IDS = ["brand-photo", "sunprint", "xerox-flyer"]` (continuous-tone and broad-region non-halftone mediums immune to sRGB 1-bit dither darkening).
  - `WebSafeFallbackSchema = z.strictObject({ medium: WebSafeFallbackMediumIdSchema, medium_color: z.union([z.literal("auto"), TokenRefSchema]).default("auto") })` (with `medium_color` forced to `"auto"` when `medium === "brand-photo"`, and Child 2 always rendering fallback `sunprint` at `dot_mix = 0`).

#### 3.3 Canonical `snake_case` `TreatmentDials` (`z.strictObject`) — Grounded in `v2` `DIAL_DOCS`
- **Default-fill rule (explicit cross-language parity):** `dials` in an input recipe may be **omitted or partial** (`TreatmentDialsInput`); strict `parseLookRecipe` fills every omitted field from `DEFAULT_TREATMENT_DIALS` and returns the complete canonical `TreatmentDials` object. Python's Pydantic model mirrors the exact same field defaults. Unknown or hyphenated keys fail closed (`z.strictObject`); `v2`'s dead `prune` dial is omitted.
- **Exact `v2` CLI & function baseline defaults + `DIAL_DOCS`-grounded bounds:**
  - Stage 1 / cut geometry: `alpha_thresh` (int `10..200`, default `56`), `min_island` (`0..0.40`, default `0.08`), `snip_scope` (`"tight" | "balanced" | "generous"`, default `"balanced"`), `smooth_gaps` (`0..100`, default `60.0`), `max_dent` (`0.04..0.45 | null`, default `null` → profile default `0.11` for pets), `grow` (`2..45`, default `22.0`), `snip` (`6..40`, default `21.0`), `jitter` (`0..10`, default `3.2`), `spread` (`4..28`, default `13.0`), `pulp_offset` (`0..14`, default `5.5`), `max_heads` (int `1..8 | null`, default `null` → cut-profile derived: `2` for `pet`, `4` for human profiles, matching `v2` L1494/L2139/L2200).
  - Stage 2 tone & medium controls: `contrast` (`-0.60..0.60`, default `0.0`), `brightness` (`-0.50..0.50`, default `0.0`), `sat` (`-0.50..0.80`, default `0.20`), `gamma_target` (`0.30..0.65`, default `0.46`), `tame_led` (`0..0.60`, default `0.22`), `xerox_bias` (`-0.25..0.25 | null`, default `null` → telemetry-derived `auto_xerox_bias`), `period` (`3.5..14.0`, default `7.0` — stored as **base logical period @1000px BEFORE tier `periodMult`**; Child 2 multiplies by `SURFACE_TIER_SPECS[tier].periodMult` at render time), `halftone_dot` (int `4..16 | null`, default `null` → engine default `8`), `angle` (`0..90`, default `45.0`), `pattern` (`"diamond" | "circle" | "cross" | "pssquare"`, default `"diamond"`), `dither_algo` (`"atkinson" | "sierra3" | "floyd" | "bayer4"`, default `"atkinson"`), `dither_strength` (`0.20..1.00`, default `0.58`), `dither_width` (int `180..900`, default `380`), `upscale` (int `1..4 | null`, default `null` → tier `upscaleDefault`), `dot_mix` (`0..0.65`, default `0.0`), `plate_drift` (`0..5.0`, default `1.6`), `ra4_halation` (`boolean`, default `false`).
  - Stage 4 matting: `matte_edge` (`"scissor" | "ripped"`, default `"ripped"` — matching `v2` L3398 `--matte-edge`), `matte_pad` (`8..60`, default `24.0`), `matte_tilt` (`-20..20`, default `-5.5`), `matte_scale` (`0.55..1.15`, default `0.82`).

#### 3.4 Surface Tiers, Output-Size Contract, & `snc.look-recipe/v1` (`LookRecipeSchema`)
- **`SURFACE_TIER_SPECS` (output-size contract):**
  - `renderDefaultPx` matches `v2` `TIER_SPECS.max_px` verbatim (`2400` / `1800` / `950` / `1400`).
  - `maxDimensionPx` caps the optional recipe `max_px` override (protecting worker RAM from unbounded render dimensions):
    - `print_vinyl_12in`: `{ renderDefaultPx: 2400, maxDimensionPx: 3600, targetDpi: 300, upscaleDefault: 3, periodMult: 1.15, requiresWebSafeFallback: false }` (`3600` allows full-bleed 12"×12" @ 300 DPI vinyl insert sheets per `.research/studies/photo-treatment-pipeline-platform-absorption.md`).
    - `print_promo_hero`: `{ renderDefaultPx: 1800, maxDimensionPx: 2400, targetDpi: 300, upscaleDefault: 2, periodMult: 1.00, requiresWebSafeFallback: false }` (`2400` = 8" @ 300 DPI).
    - `print_spot_cutout`: `{ renderDefaultPx: 950, maxDimensionPx: 1200, targetDpi: 300, upscaleDefault: 2, periodMult: 0.85, requiresWebSafeFallback: false }` (`1200` = 4" @ 300 DPI).
    - `web_responsive`: `{ renderDefaultPx: 1400, maxDimensionPx: 1400, targetDpi: null, upscaleDefault: 2, periodMult: 1.00, requiresWebSafeFallback: true }`.
  - **Actual DoS pixel cap:** Each `LookRecipe` has optional `max_px` (`int >= 256`, defaulting to `SURFACE_TIER_SPECS[tier].renderDefaultPx`) strictly capped at `<= SURFACE_TIER_SPECS[tier].maxDimensionPx`. In `v2` (`run_didder_sheet` L1119–1122), dither grids derive from `ceil(tw / eff_up)` where `tw <= max_px` and `upscale >= 1`, so capping `max_px` (plus bounding `dither_width` `180..900` and `upscale` `1..4`) genuinely bounds rendered output dimensions without rejecting valid `v2` dial combinations.
- **`DeterministicSeedInputSchema` & canonical seed string:**
  - `z.strictObject({ user_seed: int(0..2_147_483_647), source_sha256: lowercase 64-hex, canonical_variant_key: ASCII slug })`.
  - `formatDeterministicSeedInput(seedInput)` returns `` `v1|${seedInput.user_seed}|${seedInput.source_sha256}|${seedInput.canonical_variant_key}` ``. *(Hashing that UTF-8 string into a 32-bit PRNG seed via SHA-256 is owned by Child 2's Python worker; Child 1 pins the exact canonical input string in the shared fixtures.)*
- **`LookRecipeSchema` (`z.strictObject`):**
  - Fields: `schema: "snc.look-recipe/v1"`, `recipe_id`, `execution_lane` (default `"internal_service"`), `tier`, optional `max_px` (default `renderDefaultPx`), `model_profile`, `segmentation_provider` (default `"rembg"`), `cut_profile`, `medium`, `medium_color` (default `"auto"`), `medium_engine` (default `"auto"`), `cut_mode`, `matte_mode` (`"none" | "silhouette" | "scrap"`), `matte_color` (default `"auto"`), optional `web_safe_fallback` (`WebSafeFallbackSchema`), `seed_input`, `dials` (partial allowed, schema fills defaults), `emit_svg` (default `false`), optional `svg_delivery` (`"attachment_only"`), and at least one of `palette_ref` or inline `palette`.
  - Cross-field `.superRefine()` invariants:
    1. `max_px <= SURFACE_TIER_SPECS[tier].maxDimensionPx`.
    2. Fixed-color mediums reject non-`"auto"` `medium_color`.
    3. When `tier === "web_responsive"` and `!isMediumWebSafe(medium, dials)`, `web_safe_fallback` is required (and `web_safe_fallback.medium === "brand-photo"` requires `web_safe_fallback.medium_color === "auto"`).
    4. When `emit_svg === true` and `tier === "web_responsive"`, `svg_delivery === "attachment_only"` is required.
    5. When inline `palette` is supplied, every non-`"auto"` `TokenRef` (`medium_color`, `matte_color`, `web_safe_fallback.medium_color`) must resolve to a core token ref (`ink.primary`, `paper.stock`, `paper.pulp`) or a declared swatch `id` in `palette.swatches`.

---

### 4. Verification Strategy

- `packages/shared/tests/photo-treatment.test.ts` loads `animal-future-palette.dtcg.json`, `valid-look-recipes.json`, `normalization-vectors.json`, and `invalid-vectors.json` verbatim via `node:fs` and verifies all schemas, partial-`dials` default filling, exact normalized outputs, exact canonical seed strings, and all helper functions.
- Run `bun run --filter @snc/shared test`, `bun run typecheck`, and `bun scripts/check-platform-invariants.ts` (confirming `always-tier-jsdoc` and `web-zod-mini`).
