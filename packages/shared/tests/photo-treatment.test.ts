// @ts-expect-error Node's fs module is provided by the Vitest runtime for fixture loading.
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  DEFAULT_TREATMENT_DIALS,
  FIXED_COLOR_MEDIUM_IDS,
  HARD_EXCLUDED_PROVIDERS,
  MEDIUM_IDS,
  STARTER_BAND_PALETTE,
  SURFACE_TIER_SPECS,
  TREATMENT_DIAL_SPECS,
  BandPaletteSchema,
  DeterministicSeedInputSchema,
  DtcgSrgbColorValueSchema,
  LookRecipeSchema,
  StrictHexColorSchema,
  TreatmentDialsSchema,
  WebSafeFallbackSchema,
  formatDeterministicSeedInput,
  isHardExcludedProvider,
  isMediumWebSafe,
  normalizeLegacyColorToken,
  normalizeLegacyCutMode,
  normalizeLegacyCutProfile,
  normalizeLegacyLookRecipe,
  normalizeLegacyMediumId,
  parseBandPalette,
  parseLookRecipe,
  type BandPalette,
  type LookRecipe,
} from "../src/photo-treatment.js";
import {
  PhotoMaskStateResponseSchema,
  PhotoTreatmentArtifactManifestSchema,
  PhotoTreatmentListQuerySchema,
  PhotoTreatmentStoredArtifactSchema,
} from "../src/photo-treatment-api.js";

interface ValidRecipeVector {
  readonly id: string;
  readonly recipe: unknown;
  readonly expected_seed: string;
}

interface NormalizationVector {
  readonly id: string;
  readonly input: unknown;
  readonly expected_recipe: LookRecipe;
  readonly expected_seed: string;
}

interface InvalidIssue {
  readonly code: string;
  readonly path: readonly (string | number)[];
}

interface InvalidVector {
  readonly id: string;
  readonly target: "band_palette" | "look_recipe" | "provider";
  readonly payload: unknown;
  readonly expected_issues?: readonly InvalidIssue[];
}

const loadJson = <T>(name: string): T => JSON.parse(readFileSync(
  new URL(`../fixtures/photo-treatment/${name}`, import.meta.url),
  "utf8",
)) as T;

const animalFuture = loadJson<BandPalette>("animal-future-palette.dtcg.json");
const validRecipes = loadJson<{ readonly vectors: readonly ValidRecipeVector[] }>("valid-look-recipes.json");
const normalizationVectors = loadJson<{ readonly vectors: readonly NormalizationVector[] }>("normalization-vectors.json");
const invalidVectors = loadJson<{ readonly vectors: readonly InvalidVector[] }>("invalid-vectors.json");

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

const firstValidRecipe = (): Record<string, unknown> => {
  const vector = validRecipes.vectors[0];
  if (vector === undefined) throw new Error("Valid recipe fixture is empty");
  return clone(vector.recipe) as Record<string, unknown>;
};

describe("DTCG band palettes", () => {
  it("loads the Animal Future preset as the sole canonical palette fixture", () => {
    const palette = parseBandPalette(animalFuture);
    expect(palette.id).toBe("animal-future");
    expect(palette.swatches.map((swatch) => swatch.id)).toEqual([
      "moss",
      "clay",
      "ochre",
      "slate",
    ]);
    expect(palette.tokens.ink.primary.$value.hex).toBe("#141414");
    expect(palette.tokens.paper.stock.$value.hex).toBe("#E8D7C7");
    expect(palette.tokens.paper.pulp.$value.hex).toBe("#F5F1E8");
    expect(palette.swatches[1]?.$extensions?.["snc.print"].deepInk).toBe("#181210");
    expect(palette.bindings?.screenprint?.stops).toHaveLength(6);

    const originalPalette = [
      palette.tokens.ink.primary.$value.hex,
      ...palette.swatches.map((swatch) => swatch.$value.hex),
    ];
    expect(originalPalette).toEqual([
      "#141414",
      "#5E6840",
      "#C77E50",
      "#D7A253",
      "#9FB7B9",
    ]);
  });

  it("accepts only strict six-digit hex colors", () => {
    for (const valid of ["#000000", "#a1B2c3", "#FFFFFF"]) {
      expect(StrictHexColorSchema.safeParse(valid).success).toBe(true);
    }
    for (const invalid of [
      "#fff",
      "#ffffffff",
      "ffffff",
      "rgb(0, 0, 0)",
      "\"#ffffff\"",
      "#ffffff\"><script>alert(1)</script>",
      "#GG0000",
    ]) {
      expect(StrictHexColorSchema.safeParse(invalid).success).toBe(false);
    }
  });

  it("checks DTCG components against hex within one 8-bit rounding step", () => {
    expect(DtcgSrgbColorValueSchema.safeParse({
      colorSpace: "srgb",
      components: [0, 0.5, 1],
      hex: "#0080FF",
    }).success).toBe(true);
    expect(DtcgSrgbColorValueSchema.safeParse({
      colorSpace: "srgb",
      components: [0, 0.5, 1],
      hex: "#0081FF",
    }).success).toBe(true);
    expect(DtcgSrgbColorValueSchema.safeParse({
      colorSpace: "srgb",
      components: [0, 0.5, 1],
      hex: "#0082FF",
    }).success).toBe(false);
    expect(DtcgSrgbColorValueSchema.safeParse({
      colorSpace: "srgb",
      components: [0, Number.NaN, 1],
      hex: "#0080FF",
    }).success).toBe(false);
  });

  it("requires a palette reference or an inline palette on recipes", () => {
    const recipe = firstValidRecipe();
    delete recipe.palette_ref;
    delete recipe.palette;
    expect(LookRecipeSchema.safeParse(recipe).success).toBe(false);
  });
});

describe("look recipe fixture vectors", () => {
  it("parses every positive vector and verifies its exact deterministic seed input", () => {
    expect(validRecipes.vectors.length).toBeGreaterThanOrEqual(MEDIUM_IDS.length);
    for (const vector of validRecipes.vectors) {
      const recipe = parseLookRecipe(vector.recipe);
      expect(recipe.recipe_id).toBe(vector.id);
      expect(recipe.execution_lane).toBe("internal_service");
      expect(Object.keys(recipe.dials).sort()).toEqual(Object.keys(DEFAULT_TREATMENT_DIALS).sort());
      expect(formatDeterministicSeedInput(recipe.seed_input)).toBe(vector.expected_seed);
      expect(recipe.max_px).toBeLessThanOrEqual(SURFACE_TIER_SPECS[recipe.tier].maxDimensionPx);
    }
  });

  it("fills omitted dials and tier defaults while preserving supplied values", () => {
    const recipe = parseLookRecipe(validRecipes.vectors[1]?.recipe);
    expect(recipe.max_px).toBe(2400);
    expect(recipe.dials.contrast).toBe(0.1);
    expect(recipe.dials.alpha_thresh).toBe(56);
    expect(recipe.dials).toEqual({ ...DEFAULT_TREATMENT_DIALS, contrast: 0.1 });
    expect(recipe.palette_ref).toBeUndefined();
    expect(recipe.palette?.id).toBe("fixture-palette");

    const defaults = parseLookRecipe(validRecipes.vectors[0]?.recipe);
    expect(defaults.max_px).toBe(2400);
    expect(defaults.dials).toEqual(DEFAULT_TREATMENT_DIALS);
    expect(defaults.segmentation_provider).toBe("rembg");
    expect(defaults.medium_engine).toBe("auto");
    expect(defaults.emit_svg).toBe(false);
  });

  it("normalizes every legacy vector to the exact canonical recipe and seed", () => {
    expect(normalizationVectors.vectors.length).toBeGreaterThanOrEqual(8);
    for (const vector of normalizationVectors.vectors) {
      const normalized = normalizeLegacyLookRecipe(vector.input);
      expect(parseLookRecipe(normalized)).toEqual(vector.expected_recipe);
      expect(formatDeterministicSeedInput(vector.expected_recipe.seed_input)).toBe(vector.expected_seed);
    }
  });

  it("rejects every adversarial vector for its exact declared issue paths and codes", () => {
    expect(invalidVectors.vectors.length).toBeGreaterThanOrEqual(30);
    for (const vector of invalidVectors.vectors) {
      if (vector.target === "provider") {
        expect(typeof vector.payload).toBe("string");
        expect(isHardExcludedProvider(vector.payload as string), vector.id).toBe(true);
        continue;
      }
      const result = vector.target === "band_palette"
        ? BandPaletteSchema.safeParse(vector.payload)
        : LookRecipeSchema.safeParse(vector.payload);
      expect(result.success, vector.id).toBe(false);
      if (result.success) continue;
      const issues = result.error.issues.map(({ code, path }) => ({ code, path }));
      expect(issues, vector.id).toEqual(vector.expected_issues);
    }
  });
});

describe("treatment dial bounds", () => {
  const numericBounds = {
    alpha_thresh: [10, 200],
    min_island: [0, 0.4],
    smooth_gaps: [0, 100],
    max_dent: [0.04, 0.45],
    grow: [2, 45],
    snip: [6, 40],
    jitter: [0, 10],
    spread: [4, 28],
    pulp_offset: [0, 14],
    max_heads: [1, 8],
    contrast: [-0.6, 0.6],
    brightness: [-0.5, 0.5],
    sat: [-0.5, 0.8],
    gamma_target: [0.3, 0.65],
    tame_led: [0, 0.6],
    xerox_bias: [-0.25, 0.25],
    period: [3.5, 14],
    halftone_dot: [4, 16],
    angle: [0, 90],
    dither_strength: [0.2, 1],
    dither_width: [180, 900],
    upscale: [1, 4],
    dot_mix: [0, 0.65],
    plate_drift: [0, 5],
    matte_pad: [8, 60],
    matte_tilt: [-20, 20],
    matte_scale: [0.55, 1.15],
  } as const satisfies Record<string, readonly [number, number]>;

  it("accepts every declared numeric boundary and rejects values immediately outside it", () => {
    for (const [field, [minimum, maximum]] of Object.entries(numericBounds)) {
      expect(TreatmentDialsSchema.safeParse({ [field]: minimum }).success, `${field} minimum`).toBe(true);
      expect(TreatmentDialsSchema.safeParse({ [field]: maximum }).success, `${field} maximum`).toBe(true);
      expect(TreatmentDialsSchema.safeParse({ [field]: minimum - 0.001 }).success, `${field} below`).toBe(false);
      expect(TreatmentDialsSchema.safeParse({ [field]: maximum + 0.001 }).success, `${field} above`).toBe(false);
    }
  });

  it("enforces integer-only dials and closed enum vocabularies", () => {
    for (const field of ["alpha_thresh", "max_heads", "halftone_dot", "dither_width", "upscale"] as const) {
      const [minimum] = numericBounds[field];
      expect(TreatmentDialsSchema.safeParse({ [field]: minimum + 0.5 }).success).toBe(false);
    }
    for (const [field, values] of Object.entries({
      snip_scope: ["tight", "balanced", "generous"],
      pattern: ["diamond", "circle", "cross", "pssquare"],
      dither_algo: ["atkinson", "sierra3", "floyd", "bayer4"],
      matte_edge: ["scissor", "ripped"],
    })) {
      for (const value of values) {
        expect(TreatmentDialsSchema.safeParse({ [field]: value }).success).toBe(true);
      }
      expect(TreatmentDialsSchema.safeParse({ [field]: "unknown" }).success).toBe(false);
    }
    expect(TreatmentDialsSchema.safeParse({ ra4_halation: "false" }).success).toBe(false);
    expect(TreatmentDialsSchema.safeParse({ prune: true }).success).toBe(false);
  });

  it("returns a complete independent dial object from an omitted or empty input", () => {
    const empty = TreatmentDialsSchema.parse({});
    expect(empty).toEqual(DEFAULT_TREATMENT_DIALS);
    const input = firstValidRecipe();
    delete input.dials;
    const recipe = parseLookRecipe(input);
    expect(recipe.dials).toEqual(DEFAULT_TREATMENT_DIALS);
    expect(recipe.dials).not.toBe(DEFAULT_TREATMENT_DIALS);
  });
});

describe("surface, fallback, and license helpers", () => {
  it("pins the output-size and period contracts for all tiers", () => {
    expect(SURFACE_TIER_SPECS).toEqual({
      print_vinyl_12in: { renderDefaultPx: 2400, maxDimensionPx: 3600, targetDpi: 300, upscaleDefault: 3, periodMult: 1.15, requiresWebSafeFallback: false },
      print_promo_hero: { renderDefaultPx: 1800, maxDimensionPx: 2400, targetDpi: 300, upscaleDefault: 2, periodMult: 1, requiresWebSafeFallback: false },
      print_spot_cutout: { renderDefaultPx: 950, maxDimensionPx: 1200, targetDpi: 300, upscaleDefault: 2, periodMult: 0.85, requiresWebSafeFallback: false },
      web_responsive: { renderDefaultPx: 1400, maxDimensionPx: 1400, targetDpi: null, upscaleDefault: 2, periodMult: 1, requiresWebSafeFallback: true },
    });
  });

  it("uses dot_mix to determine sunprint web safety", () => {
    for (const medium of FIXED_COLOR_MEDIUM_IDS) {
      const expected = medium === "brand-photo";
      expect(isMediumWebSafe(medium, { dot_mix: 0 })).toBe(expected);
    }
    expect(isMediumWebSafe("xerox-flyer", { dot_mix: 0.65 })).toBe(true);
    expect(isMediumWebSafe("sunprint", { dot_mix: 0.01 })).toBe(true);
    expect(isMediumWebSafe("sunprint", { dot_mix: 0.0101 })).toBe(false);
    expect(isMediumWebSafe("riso-poster", { dot_mix: 0 })).toBe(false);
    expect(isMediumWebSafe("riso-2drum", { dot_mix: 0 })).toBe(false);
  });

  it("enforces brand-photo fallback color rules at the nested schema boundary", () => {
    expect(WebSafeFallbackSchema.safeParse({ medium: "brand-photo" }).success).toBe(true);
    expect(WebSafeFallbackSchema.safeParse({ medium: "brand-photo", medium_color: "forest" }).success).toBe(false);
    expect(WebSafeFallbackSchema.safeParse({ medium: "sunprint", medium_color: "paper.stock" }).success).toBe(true);
  });

  it("matches excluded provider variants without rejecting allowlisted engines", () => {
    expect(HARD_EXCLUDED_PROVIDERS).toHaveLength(9);
    for (const provider of [
      "BRIA_RMBG_2",
      "briaai/RMBG-2.0",
      "mixbox-v2",
      "EdgeSAM-prompt",
      "YOLOV8N-SEG",
      "ultralytics/yolov8n",
      "yolo26x-seg",
      "rfdetr[plus]",
      "rf-detr[plus]",
    ]) {
      expect(isHardExcludedProvider(provider)).toBe(true);
    }
    for (const provider of ["rembg", "detector-first", "u2net", "birefnet-general-lite", "rf-detr-seg-n", "didder", "numpy", "clean-room"]) {
      expect(isHardExcludedProvider(provider)).toBe(false);
    }
  });

  it("validates deterministic seed fields before formatting", () => {
    const valid = {
      user_seed: 0,
      source_sha256: "ab".repeat(32),
      canonical_variant_key: "hero-web-1",
    };
    expect(DeterministicSeedInputSchema.safeParse(valid).success).toBe(true);
    expect(formatDeterministicSeedInput(valid)).toBe(`v1|0|${"ab".repeat(32)}|hero-web-1`);
    expect(DeterministicSeedInputSchema.safeParse({ ...valid, user_seed: 2_147_483_648 }).success).toBe(false);
    expect(DeterministicSeedInputSchema.safeParse({ ...valid, source_sha256: "AB".repeat(32) }).success).toBe(false);
    expect(DeterministicSeedInputSchema.safeParse({ ...valid, canonical_variant_key: "Hero Web" }).success).toBe(false);
  });
});

describe("legacy normalization boundary", () => {
  it("normalizes only documented aliases", () => {
    expect(normalizeLegacyMediumId("af6-screenprint")).toBe("palette-screenprint");
    expect(normalizeLegacyMediumId("gmic-halftone")).toBe("pop-halftone");
    expect(normalizeLegacyMediumId("unknown")).toBe("unknown");
    expect(normalizeLegacyCutMode("parchment-cut")).toBe("paper-cut");
    expect(normalizeLegacyCutProfile("band")).toBe("stage");
    expect(normalizeLegacyColorToken("parchment", "riso-poster")).toBe("paper.stock");
    expect(normalizeLegacyColorToken("ink", "bw-zine")).toBe("auto");
    expect(normalizeLegacyColorToken("ink", "riso-poster")).toBe("ink");
  });

  it("never rewrites matte palette tokens as fixed-medium placeholders", () => {
    for (const token of ["ink", "af6", "cmyk", "natural", "pop"]) {
      const normalized = normalizeLegacyLookRecipe({ medium: "bw-zine", matte_color: token });
      expect(normalized).toEqual({ medium: "bw-zine", matte_color: token });
    }
    expect(normalizeLegacyLookRecipe({ medium: "bw-zine", matte_color: "parchment" })).toEqual({
      medium: "bw-zine",
      matte_color: "paper.stock",
    });
  });

  it("keeps ambiguous legacy and canonical dial duplicates fail-closed", () => {
    const normalized = normalizeLegacyLookRecipe({ dials: { gmic_dot: 8, halftone_dot: 10 } });
    expect(normalized).toEqual({ dials: { gmic_dot: 8, halftone_dot: 10 } });
    expect(TreatmentDialsSchema.safeParse((normalized as { dials: unknown }).dials).success).toBe(false);
  });

  it("leaves non-object input and unknown recipe fields for strict validation", () => {
    expect(normalizeLegacyLookRecipe(null)).toBeNull();
    expect(normalizeLegacyLookRecipe("recipe")).toBe("recipe");
    expect(normalizeLegacyLookRecipe({ unexpected: true })).toEqual({ unexpected: true });
  });
});

describe("photo-treatment UI and API schema extensions", () => {
  it("keeps TREATMENT_DIAL_SPECS in exact parity with TreatmentDialsSchema defaults and bounds", () => {
    const parsedDefaults = TreatmentDialsSchema.parse({});
    expect(Object.keys(TREATMENT_DIAL_SPECS).sort()).toEqual(Object.keys(parsedDefaults).sort());

    for (const [key, spec] of Object.entries(TREATMENT_DIAL_SPECS)) {
      expect(parsedDefaults[key as keyof typeof parsedDefaults]).toBe(spec.defaultValue);
      if (spec.kind === "number") {
        expect(TreatmentDialsSchema.safeParse({ [key]: spec.min }).success).toBe(true);
        expect(TreatmentDialsSchema.safeParse({ [key]: spec.max }).success).toBe(true);
        expect(TreatmentDialsSchema.safeParse({ [key]: spec.min - spec.step }).success).toBe(false);
        expect(TreatmentDialsSchema.safeParse({ [key]: spec.max + spec.step }).success).toBe(false);
      } else if (spec.kind === "enum") {
        for (const option of spec.options) {
          expect(TreatmentDialsSchema.safeParse({ [key]: option }).success).toBe(true);
        }
        expect(TreatmentDialsSchema.safeParse({ [key]: "not-a-valid-option" }).success).toBe(false);
      } else {
        expect(TreatmentDialsSchema.safeParse({ [key]: true }).success).toBe(true);
        expect(TreatmentDialsSchema.safeParse({ [key]: false }).success).toBe(true);
      }
    }
  });

  it("exports a valid neutral STARTER_BAND_PALETTE", () => {
    const parsed = BandPaletteSchema.parse(STARTER_BAND_PALETTE);
    expect(parsed.id).toBe("starter-print");
    expect(parsed.swatches.length).toBeGreaterThanOrEqual(2);
  });

  it("accepts workingFrame on PhotoMaskStateResponseSchema (object or null)", () => {
    const withFrame = PhotoMaskStateResponseSchema.parse({
      override: null,
      segmentation: null,
      candidates: [],
      workingFrame: { width: 1800, height: 1200 },
    });
    expect(withFrame.workingFrame).toEqual({ width: 1800, height: 1200 });

    const withoutFrame = PhotoMaskStateResponseSchema.parse({
      override: null,
      segmentation: null,
      candidates: [],
      workingFrame: null,
    });
    expect(withoutFrame.workingFrame).toBeNull();
  });

  it("accepts forward-compatible silhouette_halo and paper_box artifact kinds and validates manifests", () => {
    for (const kind of ["silhouette_halo", "paper_box"] as const) {
      expect(PhotoTreatmentStoredArtifactSchema.safeParse({
        kind,
        key: `creators/c1/press/treated/job-1/${kind}.png`,
        fileName: `${kind}.png`,
        contentType: "image/png",
        sha256: "a".repeat(64),
        bytes: 1024,
        width: 1200,
        height: 800,
      }).success).toBe(true);
    }

    const manifest = PhotoTreatmentArtifactManifestSchema.parse({
      schema: "snc.photo-treatment-artifact/v1",
      jobId: "33333333-3333-4333-8333-333333333333",
      sourceSha256: "a".repeat(64),
      recipe: firstValidRecipe(),
      resolvedCutProfile: "stage",
      resolvedMaskSource: "override",
      resolvedMediumEngine: "numpy",
      trimBox: [0, 0, 1200, 800],
      resolvedMatteColor: "#E8D7C7",
      artifacts: [
        {
          kind: "subject_cutout",
          key: "creators/c1/press/treated/job-1/subject_cutout.png",
          fileName: "subject_cutout.png",
          contentType: "image/png",
          sha256: "b".repeat(64),
          bytes: 2048,
          width: 1200,
          height: 800,
        },
      ],
    });
    expect(manifest.resolvedMaskSource).toBe("override");
    expect(manifest.artifacts).toHaveLength(1);
  });

  it("accepts optional op filter on PhotoTreatmentListQuerySchema", () => {
    expect(PhotoTreatmentListQuerySchema.parse({ op: "treat", status: "completed" })).toMatchObject({
      op: "treat",
      status: "completed",
    });
    expect(PhotoTreatmentListQuerySchema.safeParse({ op: "invalid" }).success).toBe(false);
  });
});
