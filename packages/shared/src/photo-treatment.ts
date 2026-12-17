import { z } from "zod";

const ASCII_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ASCII_IDENTIFIER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const STRICT_HEX_PATTERN = /^#[0-9A-Fa-f]{6}$/;
const SHA256_PATTERN = /^[a-f0-9]{64}$/;

const boundedNumber = (minimum: number, maximum: number): z.ZodNumber =>
  z.number().finite().min(minimum).max(maximum);

const boundedInteger = (minimum: number, maximum: number): z.ZodNumber =>
  boundedNumber(minimum, maximum).int();

/** Lowercase kebab-case identifier used by palettes, recipes, and variants. */
export const AsciiSlugSchema = z.string().min(1).max(96).regex(ASCII_SLUG_PATTERN);
export type AsciiSlug = z.infer<typeof AsciiSlugSchema>;

/** ASCII swatch identifier; dots and the `auto` sentinel are reserved. */
export const SwatchIdSchema = z.string().regex(ASCII_IDENTIFIER_PATTERN).refine(
  (id) => id !== "auto",
  { message: "Swatch IDs must not shadow the auto color sentinel" },
);
export type SwatchId = z.infer<typeof SwatchIdSchema>;

/** Strict six-digit sRGB hexadecimal color, safe for CLI and SVG boundaries. */
export const StrictHexColorSchema = z.string().regex(STRICT_HEX_PATTERN);
export type StrictHexColor = z.infer<typeof StrictHexColorSchema>;

/** W3C DTCG 2025.10 sRGB color value with matching normalized components and hex. */
export const DtcgSrgbColorValueSchema = z.strictObject({
  colorSpace: z.literal("srgb"),
  components: z.tuple([
    boundedNumber(0, 1),
    boundedNumber(0, 1),
    boundedNumber(0, 1),
  ]),
  hex: StrictHexColorSchema,
}).superRefine((value, context) => {
  const channels = [1, 3, 5].map((offset) => Number.parseInt(value.hex.slice(offset, offset + 2), 16));
  for (const [index, component] of value.components.entries()) {
    const channel = channels[index];
    if (channel !== undefined && Math.abs(channel - Math.round(component * 255)) > 1) {
      context.addIssue({
        code: "custom",
        path: ["components", index],
        message: "Normalized component must match the hex channel within one 8-bit step",
      });
    }
  }
});
export type DtcgSrgbColorValue = z.infer<typeof DtcgSrgbColorValueSchema>;

/** A strict W3C DTCG 2025.10 color token. */
export const DtcgColorTokenSchema = z.strictObject({
  $type: z.literal("color"),
  $value: DtcgSrgbColorValueSchema,
});
export type DtcgColorToken = z.infer<typeof DtcgColorTokenSchema>;

export const PRINT_SWATCH_ROLES = [
  "xerox-stock",
  "riso-ink",
  "sunprint-ink",
  "matte",
  "screenprint",
  "paper-box",
] as const;
export type PrintSwatchRole = (typeof PRINT_SWATCH_ROLES)[number];

/** S/NC print-specific optional behavior attached to a DTCG swatch. */
export const SncPrintSwatchExtensionSchema = z.strictObject({
  roles: z.array(z.enum(PRINT_SWATCH_ROLES)).min(1).max(PRINT_SWATCH_ROLES.length)
    .superRefine((roles, context) => {
      if (new Set(roles).size !== roles.length) {
        context.addIssue({ code: "custom", path: [], message: "Print roles must be unique" });
      }
    }),
  deepInk: StrictHexColorSchema.optional(),
  dyedStock: StrictHexColorSchema.optional(),
  mattePair: SwatchIdSchema.optional(),
});
export type SncPrintSwatchExtension = z.infer<typeof SncPrintSwatchExtensionSchema>;

/** Ordered brand swatch; array order controls deterministic per-photo rotation. */
export const BandPaletteSwatchSchema = z.strictObject({
  id: SwatchIdSchema,
  label: z.string().min(1).max(160),
  $type: z.literal("color"),
  $value: DtcgSrgbColorValueSchema,
  $extensions: z.strictObject({
    "snc.print": SncPrintSwatchExtensionSchema,
  }).optional(),
});
export type BandPaletteSwatch = z.infer<typeof BandPaletteSwatchSchema>;

export const CORE_TOKEN_REFS = ["ink.primary", "paper.stock", "paper.pulp"] as const;
export type CoreTokenRef = (typeof CORE_TOKEN_REFS)[number];

/** A structural palette token or a declared ordered swatch identifier. */
export const TokenRefSchema = z.union([z.enum(CORE_TOKEN_REFS), SwatchIdSchema]);
export type TokenRef = z.infer<typeof TokenRefSchema>;

/** Palette bindings for continuous-tone grading and ordered screenprint stops. */
export const BandPaletteBindingsSchema = z.strictObject({
  grade: z.strictObject({
    shadow: TokenRefSchema.optional(),
    highlight: TokenRefSchema.optional(),
  }).optional(),
  screenprint: z.strictObject({
    stops: z.array(TokenRefSchema).min(4).max(8),
  }).optional(),
});
export type BandPaletteBindings = z.infer<typeof BandPaletteBindingsSchema>;

const coreTokenRefs = new Set<string>(CORE_TOKEN_REFS);

const addUnknownTokenRefIssue = (
  context: z.RefinementCtx,
  path: readonly (string | number)[],
  tokenRef: string,
): void => {
  context.addIssue({
    code: "custom",
    path: [...path],
    message: `Color reference "${tokenRef}" is not a structural token or declared swatch`,
  });
};

/**
 * DTCG-shaped band palette with ordered swatches. The ordered `swatches` array
 * deliberately deviates from an unordered DTCG group to make rotation stable.
 */
export const BandPaletteSchema = z.strictObject({
  schema: z.literal("snc.band-palette/v1"),
  id: AsciiSlugSchema,
  label: z.string().min(1).max(160),
  tokens: z.strictObject({
    ink: z.strictObject({ primary: DtcgColorTokenSchema }),
    paper: z.strictObject({
      stock: DtcgColorTokenSchema,
      pulp: DtcgColorTokenSchema,
    }),
  }),
  swatches: z.array(BandPaletteSwatchSchema).min(2).max(6),
  bindings: BandPaletteBindingsSchema.optional(),
}).superRefine((palette, context) => {
  const swatchIds = new Set<string>();
  for (const [index, swatch] of palette.swatches.entries()) {
    if (coreTokenRefs.has(swatch.id)) {
      context.addIssue({
        code: "custom",
        path: ["swatches", index, "id"],
        message: "Swatch IDs must be disjoint from structural token references",
      });
    }
    if (swatchIds.has(swatch.id)) {
      context.addIssue({
        code: "custom",
        path: ["swatches", index, "id"],
        message: "Swatch IDs must be unique",
      });
    }
    swatchIds.add(swatch.id);
  }

  for (const [index, swatch] of palette.swatches.entries()) {
    const mattePair = swatch.$extensions?.["snc.print"].mattePair;
    if (mattePair === undefined) continue;
    if (mattePair === swatch.id || !swatchIds.has(mattePair)) {
      context.addIssue({
        code: "custom",
        path: ["swatches", index, "$extensions", "snc.print", "mattePair"],
        message: "Matte pair must reference a different declared swatch",
      });
    }
  }

  const resolves = (tokenRef: TokenRef): boolean => coreTokenRefs.has(tokenRef) || swatchIds.has(tokenRef);
  const grade = palette.bindings?.grade;
  if (grade?.shadow !== undefined && !resolves(grade.shadow)) {
    addUnknownTokenRefIssue(context, ["bindings", "grade", "shadow"], grade.shadow);
  }
  if (grade?.highlight !== undefined && !resolves(grade.highlight)) {
    addUnknownTokenRefIssue(context, ["bindings", "grade", "highlight"], grade.highlight);
  }
  for (const [index, tokenRef] of (palette.bindings?.screenprint?.stops ?? []).entries()) {
    if (!resolves(tokenRef)) {
      addUnknownTokenRefIssue(context, ["bindings", "screenprint", "stops", index], tokenRef);
    }
  }
});
export type BandPalette = z.infer<typeof BandPaletteSchema>;

/** Parse a canonical band palette without accepting legacy aliases. */
export const parseBandPalette = (input: unknown): BandPalette => BandPaletteSchema.parse(input);

/** Neutral starter W3C DTCG 2025.10 palette for creators initializing Photo Studio before customizing swatches. */
export const STARTER_BAND_PALETTE: BandPalette = BandPaletteSchema.parse({
  schema: "snc.band-palette/v1",
  id: "starter-print",
  label: "Starter Print Palette",
  tokens: {
    ink: {
      primary: {
        $type: "color",
        $value: { colorSpace: "srgb", components: [0.08, 0.08, 0.08], hex: "#141414" },
      },
    },
    paper: {
      stock: {
        $type: "color",
        $value: { colorSpace: "srgb", components: [0.94, 0.91, 0.85], hex: "#F0E8D9" },
      },
      pulp: {
        $type: "color",
        $value: { colorSpace: "srgb", components: [0.97, 0.95, 0.91], hex: "#F7F2E8" },
      },
    },
  },
  swatches: [
    {
      id: "ochre",
      label: "Ochre",
      $type: "color",
      $value: { colorSpace: "srgb", components: [0.76, 0.51, 0.16], hex: "#C28229" },
      $extensions: { "snc.print": { roles: ["xerox-stock", "riso-ink", "sunprint-ink", "matte", "screenprint", "paper-box"], mattePair: "slate" } },
    },
    {
      id: "rust",
      label: "Rust",
      $type: "color",
      $value: { colorSpace: "srgb", components: [0.69, 0.24, 0.18], hex: "#B03D2E" },
      $extensions: { "snc.print": { roles: ["xerox-stock", "riso-ink", "sunprint-ink", "matte", "screenprint", "paper-box"], mattePair: "slate" } },
    },
    {
      id: "slate",
      label: "Slate",
      $type: "color",
      $value: { colorSpace: "srgb", components: [0.27, 0.35, 0.42], hex: "#45596B" },
      $extensions: { "snc.print": { roles: ["xerox-stock", "riso-ink", "sunprint-ink", "matte", "screenprint", "paper-box"], mattePair: "ochre" } },
    },
  ],
  bindings: {
    grade: { shadow: "slate", highlight: "paper.stock" },
    screenprint: { stops: ["ink.primary", "slate", "rust", "ochre", "paper.stock"] },
  },
});

export const MEDIUM_IDS = [
  "xerox-flyer",
  "riso-poster",
  "riso-2drum",
  "sunprint",
  "bw-newsprint",
  "bw-zine",
  "palette-screenprint",
  "pop-halftone",
  "cmyk-newsprint",
  "brand-photo",
] as const;
export type MediumId = (typeof MEDIUM_IDS)[number];

export const TOKEN_PARAMETERIZED_MEDIUM_IDS = [
  "xerox-flyer",
  "riso-poster",
  "riso-2drum",
  "sunprint",
] as const;
export type TokenParameterizedMediumId = (typeof TOKEN_PARAMETERIZED_MEDIUM_IDS)[number];

export const FIXED_COLOR_MEDIUM_IDS = [
  "bw-newsprint",
  "bw-zine",
  "palette-screenprint",
  "pop-halftone",
  "cmyk-newsprint",
  "brand-photo",
] as const;
export type FixedColorMediumId = (typeof FIXED_COLOR_MEDIUM_IDS)[number];

export const CUT_MODES = [
  "scissor",
  "ripped",
  "torn-rect",
  "paper-cut",
  "clean",
  "face-snip",
  "face-snip-2",
  "face-snip-3",
  "face-snip-4",
] as const;
export type CutMode = (typeof CUT_MODES)[number];

export const CUT_PROFILES = ["auto", "stage", "promo", "pet", "frame"] as const;
export type CutProfile = (typeof CUT_PROFILES)[number];

export const MODEL_PROFILES = ["fast-union", "union"] as const;
export type ModelProfile = (typeof MODEL_PROFILES)[number];

export const SEGMENTATION_PROVIDERS = ["rembg", "detector-first"] as const;
export type SegmentationProvider = (typeof SEGMENTATION_PROVIDERS)[number];

export const MEDIUM_ENGINES = ["auto", "numpy", "clean-room", "didder", "gimp-console", "gmic"] as const;
export type MediumEngine = (typeof MEDIUM_ENGINES)[number];

export const WEB_SAFE_FALLBACK_MEDIUM_IDS = ["brand-photo", "sunprint", "xerox-flyer"] as const;
export type WebSafeFallbackMediumId = (typeof WEB_SAFE_FALLBACK_MEDIUM_IDS)[number];

export const HARD_EXCLUDED_PROVIDERS = [
  "bria-rmbg",
  "mixbox",
  "isnet-general-use",
  "@imgly/background-removal-node",
  "edgesam",
  "yolov8",
  "yolo11",
  "yolo26",
  "rfdetr-plus",
] as const;
export type HardExcludedProvider = (typeof HARD_EXCLUDED_PROVIDERS)[number];

const normalizeProviderName = (name: string): string =>
  name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

const HARD_EXCLUDED_PROVIDER_ALIASES = [...HARD_EXCLUDED_PROVIDERS, "briaai-rmbg"] as const;

/** Return whether a dynamic model or tool name matches a hard license exclusion. */
export const isHardExcludedProvider = (name: string): boolean => {
  const candidates = [name, ...name.split("/")].map(normalizeProviderName).filter(Boolean);
  return candidates.some((candidate) => HARD_EXCLUDED_PROVIDER_ALIASES.some((excluded) => {
    const normalizedExcluded = normalizeProviderName(excluded);
    const compactCandidate = candidate.replaceAll("-", "");
    const compactExcluded = normalizedExcluded.replaceAll("-", "");
    return candidate === normalizedExcluded
      || candidate.startsWith(normalizedExcluded)
      || compactCandidate === compactExcluded
      || compactCandidate.startsWith(compactExcluded);
  }));
};

/** Complete canonical dial values shared verbatim with the Python worker. */
export const DEFAULT_TREATMENT_DIALS = {
  alpha_thresh: 56,
  min_island: 0.08,
  snip_scope: "balanced",
  smooth_gaps: 60,
  max_dent: null,
  grow: 22,
  snip: 21,
  jitter: 3.2,
  spread: 13,
  pulp_offset: 5.5,
  max_heads: null,
  contrast: 0,
  brightness: 0,
  sat: 0.2,
  gamma_target: 0.46,
  tame_led: 0.22,
  xerox_bias: null,
  period: 7,
  halftone_dot: null,
  angle: 45,
  pattern: "diamond",
  dither_algo: "atkinson",
  dither_strength: 0.58,
  dither_width: 380,
  upscale: null,
  dot_mix: 0,
  plate_drift: 1.6,
  ra4_halation: false,
  matte_edge: "ripped",
  matte_pad: 24,
  matte_tilt: -5.5,
  matte_scale: 0.82,
} as const;

export type TreatmentDialKey = keyof typeof DEFAULT_TREATMENT_DIALS;

export type TreatmentDialSpec =
  | {
      readonly kind: "number";
      readonly min: number;
      readonly max: number;
      readonly step: number;
      readonly integer: boolean;
      readonly nullable: boolean;
      readonly defaultValue: number | null;
    }
  | {
      readonly kind: "enum";
      readonly options: readonly [string, ...string[]];
      readonly defaultValue: string;
    }
  | {
      readonly kind: "boolean";
      readonly defaultValue: boolean;
    };

/** Single source of truth for bounded treatment dial metadata shared by schema and UI. */
export const TREATMENT_DIAL_SPECS = {
  alpha_thresh: { kind: "number", min: 10, max: 200, step: 1, integer: true, nullable: false, defaultValue: DEFAULT_TREATMENT_DIALS.alpha_thresh },
  min_island: { kind: "number", min: 0, max: 0.4, step: 0.01, integer: false, nullable: false, defaultValue: DEFAULT_TREATMENT_DIALS.min_island },
  snip_scope: { kind: "enum", options: ["tight", "balanced", "generous"], defaultValue: DEFAULT_TREATMENT_DIALS.snip_scope },
  smooth_gaps: { kind: "number", min: 0, max: 100, step: 1, integer: false, nullable: false, defaultValue: DEFAULT_TREATMENT_DIALS.smooth_gaps },
  max_dent: { kind: "number", min: 0.04, max: 0.45, step: 0.01, integer: false, nullable: true, defaultValue: DEFAULT_TREATMENT_DIALS.max_dent },
  grow: { kind: "number", min: 2, max: 45, step: 1, integer: false, nullable: false, defaultValue: DEFAULT_TREATMENT_DIALS.grow },
  snip: { kind: "number", min: 6, max: 40, step: 1, integer: false, nullable: false, defaultValue: DEFAULT_TREATMENT_DIALS.snip },
  jitter: { kind: "number", min: 0, max: 10, step: 0.1, integer: false, nullable: false, defaultValue: DEFAULT_TREATMENT_DIALS.jitter },
  spread: { kind: "number", min: 4, max: 28, step: 1, integer: false, nullable: false, defaultValue: DEFAULT_TREATMENT_DIALS.spread },
  pulp_offset: { kind: "number", min: 0, max: 14, step: 0.5, integer: false, nullable: false, defaultValue: DEFAULT_TREATMENT_DIALS.pulp_offset },
  max_heads: { kind: "number", min: 1, max: 8, step: 1, integer: true, nullable: true, defaultValue: DEFAULT_TREATMENT_DIALS.max_heads },
  contrast: { kind: "number", min: -0.6, max: 0.6, step: 0.05, integer: false, nullable: false, defaultValue: DEFAULT_TREATMENT_DIALS.contrast },
  brightness: { kind: "number", min: -0.5, max: 0.5, step: 0.05, integer: false, nullable: false, defaultValue: DEFAULT_TREATMENT_DIALS.brightness },
  sat: { kind: "number", min: -0.5, max: 0.8, step: 0.05, integer: false, nullable: false, defaultValue: DEFAULT_TREATMENT_DIALS.sat },
  gamma_target: { kind: "number", min: 0.3, max: 0.65, step: 0.01, integer: false, nullable: false, defaultValue: DEFAULT_TREATMENT_DIALS.gamma_target },
  tame_led: { kind: "number", min: 0, max: 0.6, step: 0.02, integer: false, nullable: false, defaultValue: DEFAULT_TREATMENT_DIALS.tame_led },
  xerox_bias: { kind: "number", min: -0.25, max: 0.25, step: 0.01, integer: false, nullable: true, defaultValue: DEFAULT_TREATMENT_DIALS.xerox_bias },
  period: { kind: "number", min: 3.5, max: 14, step: 0.5, integer: false, nullable: false, defaultValue: DEFAULT_TREATMENT_DIALS.period },
  halftone_dot: { kind: "number", min: 4, max: 16, step: 1, integer: true, nullable: true, defaultValue: DEFAULT_TREATMENT_DIALS.halftone_dot },
  angle: { kind: "number", min: 0, max: 90, step: 1, integer: false, nullable: false, defaultValue: DEFAULT_TREATMENT_DIALS.angle },
  pattern: { kind: "enum", options: ["diamond", "circle", "cross", "pssquare"], defaultValue: DEFAULT_TREATMENT_DIALS.pattern },
  dither_algo: { kind: "enum", options: ["atkinson", "sierra3", "floyd", "bayer4"], defaultValue: DEFAULT_TREATMENT_DIALS.dither_algo },
  dither_strength: { kind: "number", min: 0.2, max: 1, step: 0.02, integer: false, nullable: false, defaultValue: DEFAULT_TREATMENT_DIALS.dither_strength },
  dither_width: { kind: "number", min: 180, max: 900, step: 10, integer: true, nullable: false, defaultValue: DEFAULT_TREATMENT_DIALS.dither_width },
  upscale: { kind: "number", min: 1, max: 4, step: 1, integer: true, nullable: true, defaultValue: DEFAULT_TREATMENT_DIALS.upscale },
  dot_mix: { kind: "number", min: 0, max: 0.65, step: 0.05, integer: false, nullable: false, defaultValue: DEFAULT_TREATMENT_DIALS.dot_mix },
  plate_drift: { kind: "number", min: 0, max: 5, step: 0.1, integer: false, nullable: false, defaultValue: DEFAULT_TREATMENT_DIALS.plate_drift },
  ra4_halation: { kind: "boolean", defaultValue: DEFAULT_TREATMENT_DIALS.ra4_halation },
  matte_edge: { kind: "enum", options: ["scissor", "ripped"], defaultValue: DEFAULT_TREATMENT_DIALS.matte_edge },
  matte_pad: { kind: "number", min: 8, max: 60, step: 1, integer: false, nullable: false, defaultValue: DEFAULT_TREATMENT_DIALS.matte_pad },
  matte_tilt: { kind: "number", min: -20, max: 20, step: 0.5, integer: false, nullable: false, defaultValue: DEFAULT_TREATMENT_DIALS.matte_tilt },
  matte_scale: { kind: "number", min: 0.55, max: 1.15, step: 0.02, integer: false, nullable: false, defaultValue: DEFAULT_TREATMENT_DIALS.matte_scale },
} as const satisfies Record<TreatmentDialKey, TreatmentDialSpec>;

const numberDial = (spec: { readonly min: number; readonly max: number; readonly integer: boolean }) =>
  spec.integer ? boundedInteger(spec.min, spec.max) : boundedNumber(spec.min, spec.max);

/** Strict snake_case treatment dials; omitted fields receive canonical defaults. */
export const TreatmentDialsSchema = z.strictObject({
  alpha_thresh: numberDial(TREATMENT_DIAL_SPECS.alpha_thresh).default(TREATMENT_DIAL_SPECS.alpha_thresh.defaultValue),
  min_island: numberDial(TREATMENT_DIAL_SPECS.min_island).default(TREATMENT_DIAL_SPECS.min_island.defaultValue),
  snip_scope: z.enum(TREATMENT_DIAL_SPECS.snip_scope.options).default(TREATMENT_DIAL_SPECS.snip_scope.defaultValue),
  smooth_gaps: numberDial(TREATMENT_DIAL_SPECS.smooth_gaps).default(TREATMENT_DIAL_SPECS.smooth_gaps.defaultValue),
  max_dent: numberDial(TREATMENT_DIAL_SPECS.max_dent).nullable().default(TREATMENT_DIAL_SPECS.max_dent.defaultValue),
  grow: numberDial(TREATMENT_DIAL_SPECS.grow).default(TREATMENT_DIAL_SPECS.grow.defaultValue),
  snip: numberDial(TREATMENT_DIAL_SPECS.snip).default(TREATMENT_DIAL_SPECS.snip.defaultValue),
  jitter: numberDial(TREATMENT_DIAL_SPECS.jitter).default(TREATMENT_DIAL_SPECS.jitter.defaultValue),
  spread: numberDial(TREATMENT_DIAL_SPECS.spread).default(TREATMENT_DIAL_SPECS.spread.defaultValue),
  pulp_offset: numberDial(TREATMENT_DIAL_SPECS.pulp_offset).default(TREATMENT_DIAL_SPECS.pulp_offset.defaultValue),
  max_heads: numberDial(TREATMENT_DIAL_SPECS.max_heads).nullable().default(TREATMENT_DIAL_SPECS.max_heads.defaultValue),
  contrast: numberDial(TREATMENT_DIAL_SPECS.contrast).default(TREATMENT_DIAL_SPECS.contrast.defaultValue),
  brightness: numberDial(TREATMENT_DIAL_SPECS.brightness).default(TREATMENT_DIAL_SPECS.brightness.defaultValue),
  sat: numberDial(TREATMENT_DIAL_SPECS.sat).default(TREATMENT_DIAL_SPECS.sat.defaultValue),
  gamma_target: numberDial(TREATMENT_DIAL_SPECS.gamma_target).default(TREATMENT_DIAL_SPECS.gamma_target.defaultValue),
  tame_led: numberDial(TREATMENT_DIAL_SPECS.tame_led).default(TREATMENT_DIAL_SPECS.tame_led.defaultValue),
  xerox_bias: numberDial(TREATMENT_DIAL_SPECS.xerox_bias).nullable().default(TREATMENT_DIAL_SPECS.xerox_bias.defaultValue),
  period: numberDial(TREATMENT_DIAL_SPECS.period).default(TREATMENT_DIAL_SPECS.period.defaultValue),
  halftone_dot: numberDial(TREATMENT_DIAL_SPECS.halftone_dot).nullable().default(TREATMENT_DIAL_SPECS.halftone_dot.defaultValue),
  angle: numberDial(TREATMENT_DIAL_SPECS.angle).default(TREATMENT_DIAL_SPECS.angle.defaultValue),
  pattern: z.enum(TREATMENT_DIAL_SPECS.pattern.options).default(TREATMENT_DIAL_SPECS.pattern.defaultValue),
  dither_algo: z.enum(TREATMENT_DIAL_SPECS.dither_algo.options).default(TREATMENT_DIAL_SPECS.dither_algo.defaultValue),
  dither_strength: numberDial(TREATMENT_DIAL_SPECS.dither_strength).default(TREATMENT_DIAL_SPECS.dither_strength.defaultValue),
  dither_width: numberDial(TREATMENT_DIAL_SPECS.dither_width).default(TREATMENT_DIAL_SPECS.dither_width.defaultValue),
  upscale: numberDial(TREATMENT_DIAL_SPECS.upscale).nullable().default(TREATMENT_DIAL_SPECS.upscale.defaultValue),
  dot_mix: numberDial(TREATMENT_DIAL_SPECS.dot_mix).default(TREATMENT_DIAL_SPECS.dot_mix.defaultValue),
  plate_drift: numberDial(TREATMENT_DIAL_SPECS.plate_drift).default(TREATMENT_DIAL_SPECS.plate_drift.defaultValue),
  ra4_halation: z.boolean().default(TREATMENT_DIAL_SPECS.ra4_halation.defaultValue),
  matte_edge: z.enum(TREATMENT_DIAL_SPECS.matte_edge.options).default(TREATMENT_DIAL_SPECS.matte_edge.defaultValue),
  matte_pad: numberDial(TREATMENT_DIAL_SPECS.matte_pad).default(TREATMENT_DIAL_SPECS.matte_pad.defaultValue),
  matte_tilt: numberDial(TREATMENT_DIAL_SPECS.matte_tilt).default(TREATMENT_DIAL_SPECS.matte_tilt.defaultValue),
  matte_scale: numberDial(TREATMENT_DIAL_SPECS.matte_scale).default(TREATMENT_DIAL_SPECS.matte_scale.defaultValue),
});
export type TreatmentDials = z.infer<typeof TreatmentDialsSchema>;
export type TreatmentDialsInput = z.input<typeof TreatmentDialsSchema>;

export const SURFACE_TIER_IDS = [
  "print_vinyl_12in",
  "print_promo_hero",
  "print_spot_cutout",
  "web_responsive",
] as const;
export type SurfaceTierId = (typeof SURFACE_TIER_IDS)[number];

export interface SurfaceTierSpec {
  readonly renderDefaultPx: number;
  readonly maxDimensionPx: number;
  readonly targetDpi: number | null;
  readonly upscaleDefault: number;
  readonly periodMult: number;
  readonly requiresWebSafeFallback: boolean;
}

/** Output dimensions and render multipliers for each declared surface tier. */
export const SURFACE_TIER_SPECS = {
  print_vinyl_12in: {
    renderDefaultPx: 2400,
    maxDimensionPx: 3600,
    targetDpi: 300,
    upscaleDefault: 3,
    periodMult: 1.15,
    requiresWebSafeFallback: false,
  },
  print_promo_hero: {
    renderDefaultPx: 1800,
    maxDimensionPx: 2400,
    targetDpi: 300,
    upscaleDefault: 2,
    periodMult: 1,
    requiresWebSafeFallback: false,
  },
  print_spot_cutout: {
    renderDefaultPx: 950,
    maxDimensionPx: 1200,
    targetDpi: 300,
    upscaleDefault: 2,
    periodMult: 0.85,
    requiresWebSafeFallback: false,
  },
  web_responsive: {
    renderDefaultPx: 1400,
    maxDimensionPx: 1400,
    targetDpi: null,
    upscaleDefault: 2,
    periodMult: 1,
    requiresWebSafeFallback: true,
  },
} as const satisfies Record<SurfaceTierId, SurfaceTierSpec>;

/** Whether a medium is continuous-tone enough for fluid responsive web slots. */
export const isMediumWebSafe = (
  medium: MediumId,
  dials: { readonly dot_mix: number },
): boolean => {
  if (medium === "brand-photo" || medium === "xerox-flyer") return true;
  return medium === "sunprint" && dials.dot_mix <= 0.01;
};

/** Continuous-tone fallback rendered for a non-web-safe primary medium. */
export const WebSafeFallbackSchema = z.strictObject({
  medium: z.enum(WEB_SAFE_FALLBACK_MEDIUM_IDS),
  medium_color: z.union([z.literal("auto"), TokenRefSchema]).default("auto"),
}).superRefine((fallback, context) => {
  if (fallback.medium === "brand-photo" && fallback.medium_color !== "auto") {
    context.addIssue({
      code: "custom",
      path: ["medium_color"],
      message: "brand-photo is a fixed-color fallback and requires medium_color=auto",
    });
  }
});
export type WebSafeFallback = z.infer<typeof WebSafeFallbackSchema>;

/** Content-addressed inputs for the worker's deterministic PRNG seed hash. */
export const DeterministicSeedInputSchema = z.strictObject({
  user_seed: boundedInteger(0, 2_147_483_647),
  source_sha256: z.string().regex(SHA256_PATTERN),
  canonical_variant_key: AsciiSlugSchema,
});
export type DeterministicSeedInput = z.infer<typeof DeterministicSeedInputSchema>;

/** Format the exact UTF-8 string hashed by the worker into a deterministic seed. */
export const formatDeterministicSeedInput = (seedInput: DeterministicSeedInput): string => {
  const canonical = DeterministicSeedInputSchema.parse(seedInput);
  return `v1|${canonical.user_seed}|${canonical.source_sha256}|${canonical.canonical_variant_key}`;
};

const MediumColorSchema = z.union([z.literal("auto"), TokenRefSchema]);
const fixedColorMediumIds = new Set<string>(FIXED_COLOR_MEDIUM_IDS);
const legacyFixedColorTokens = new Set(["ink", "af6", "cmyk", "natural", "pop"]);

const LookRecipeObjectSchema = z.strictObject({
  schema: z.literal("snc.look-recipe/v1"),
  recipe_id: AsciiSlugSchema,
  execution_lane: z.literal("internal_service").default("internal_service"),
  tier: z.enum(SURFACE_TIER_IDS),
  max_px: boundedInteger(256, 3600).optional(),
  model_profile: z.enum(MODEL_PROFILES),
  segmentation_provider: z.enum(SEGMENTATION_PROVIDERS).default("rembg"),
  cut_profile: z.enum(CUT_PROFILES),
  medium: z.enum(MEDIUM_IDS),
  medium_color: MediumColorSchema.default("auto"),
  medium_engine: z.enum(MEDIUM_ENGINES).default("auto"),
  cut_mode: z.enum(CUT_MODES),
  matte_mode: z.enum(["none", "silhouette", "scrap"]),
  matte_color: MediumColorSchema.default("auto"),
  web_safe_fallback: WebSafeFallbackSchema.optional(),
  seed_input: DeterministicSeedInputSchema,
  dials: TreatmentDialsSchema.prefault({}),
  emit_svg: z.boolean().default(false),
  svg_delivery: z.literal("attachment_only").optional(),
  palette_ref: AsciiSlugSchema.optional(),
  palette: BandPaletteSchema.optional(),
});

/** Canonical look recipe with complete dials and a tier-derived default max_px. */
export const LookRecipeSchema = LookRecipeObjectSchema.superRefine((recipe, context) => {
  const tierSpec = SURFACE_TIER_SPECS[recipe.tier];
  if (recipe.palette_ref === undefined && recipe.palette === undefined) {
    context.addIssue({
      code: "custom",
      path: ["palette"],
      message: "A palette_ref or inline palette is required",
    });
  }
  if (recipe.max_px !== undefined && recipe.max_px > tierSpec.maxDimensionPx) {
    context.addIssue({
      code: "custom",
      path: ["max_px"],
      message: `max_px must not exceed ${tierSpec.maxDimensionPx} for ${recipe.tier}`,
    });
  }
  if (fixedColorMediumIds.has(recipe.medium) && recipe.medium_color !== "auto") {
    context.addIssue({
      code: "custom",
      path: ["medium_color"],
      message: `${recipe.medium} is a fixed-color medium and requires medium_color=auto`,
    });
  }
  if (recipe.tier === "web_responsive"
    && !isMediumWebSafe(recipe.medium, recipe.dials)
    && recipe.web_safe_fallback === undefined) {
    context.addIssue({
      code: "custom",
      path: ["web_safe_fallback"],
      message: "A web-safe fallback is required for this medium and dial combination",
    });
  }
  if (recipe.emit_svg && recipe.tier === "web_responsive" && recipe.svg_delivery !== "attachment_only") {
    context.addIssue({
      code: "custom",
      path: ["svg_delivery"],
      message: "Web-tier SVG output must be attachment_only",
    });
  }

  if (recipe.palette === undefined) return;
  const declaredSwatches = new Set(recipe.palette.swatches.map((swatch) => swatch.id));
  const resolves = (tokenRef: string): boolean => coreTokenRefs.has(tokenRef) || declaredSwatches.has(tokenRef);
  if (recipe.medium_color !== "auto" && !resolves(recipe.medium_color)) {
    addUnknownTokenRefIssue(context, ["medium_color"], recipe.medium_color);
  }
  if (recipe.matte_color !== "auto" && !resolves(recipe.matte_color)) {
    addUnknownTokenRefIssue(context, ["matte_color"], recipe.matte_color);
  }
  const fallbackColor = recipe.web_safe_fallback?.medium_color;
  if (fallbackColor !== undefined && fallbackColor !== "auto" && !resolves(fallbackColor)) {
    addUnknownTokenRefIssue(context, ["web_safe_fallback", "medium_color"], fallbackColor);
  }
}).transform((recipe) => ({
  ...recipe,
  max_px: recipe.max_px ?? SURFACE_TIER_SPECS[recipe.tier].renderDefaultPx,
}));
export type LookRecipe = z.infer<typeof LookRecipeSchema>;
export type LookRecipeInput = z.input<typeof LookRecipeSchema>;

/** Parse a canonical look recipe, filling dial and tier defaults. */
export const parseLookRecipe = (input: unknown): LookRecipe => LookRecipeSchema.parse(input);

/** Normalize only the two legacy medium aliases; strict parsers reject all others. */
export const normalizeLegacyMediumId = (medium: string): string => {
  if (medium === "af6-screenprint") return "palette-screenprint";
  if (medium === "gmic-halftone") return "pop-halftone";
  return medium;
};

/** Normalize the legacy parchment cut name to the canonical paper-cut mode. */
export const normalizeLegacyCutMode = (cutMode: string): string =>
  cutMode === "parchment-cut" ? "paper-cut" : cutMode;

/** Normalize the legacy band cut profile to the canonical stage profile. */
export const normalizeLegacyCutProfile = (cutProfile: string): string =>
  cutProfile === "band" ? "stage" : cutProfile;

/** Normalize legacy color tags only in the context of an already-canonical medium. */
export const normalizeLegacyColorToken = (token: string, canonicalMedium: string): string => {
  if (token === "parchment") return "paper.stock";
  if (fixedColorMediumIds.has(canonicalMedium) && legacyFixedColorTokens.has(token)) return "auto";
  return token;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const normalizeColorField = (
  target: Record<string, unknown>,
  field: string,
  canonicalMedium: string,
): void => {
  const value = target[field];
  if (typeof value === "string") target[field] = normalizeLegacyColorToken(value, canonicalMedium);
};

/**
 * Convert known CLI aliases into a canonical parse candidate. Unknown fields and
 * ambiguous duplicate dial keys remain present so strict validation fails closed.
 */
export const normalizeLegacyLookRecipe = (input: unknown): unknown => {
  if (!isRecord(input)) return input;
  const recipe: Record<string, unknown> = { ...input };
  if (typeof recipe.medium === "string") recipe.medium = normalizeLegacyMediumId(recipe.medium);
  if (typeof recipe.cut_mode === "string") recipe.cut_mode = normalizeLegacyCutMode(recipe.cut_mode);
  if (typeof recipe.cut_profile === "string") recipe.cut_profile = normalizeLegacyCutProfile(recipe.cut_profile);

  const canonicalMedium = typeof recipe.medium === "string" ? recipe.medium : "";
  normalizeColorField(recipe, "medium_color", canonicalMedium);
  if (recipe.matte_color === "parchment") recipe.matte_color = "paper.stock";

  if (isRecord(recipe.web_safe_fallback)) {
    const fallback = { ...recipe.web_safe_fallback };
    if (typeof fallback.medium === "string") fallback.medium = normalizeLegacyMediumId(fallback.medium);
    const fallbackMedium = typeof fallback.medium === "string" ? fallback.medium : "";
    normalizeColorField(fallback, "medium_color", fallbackMedium);
    recipe.web_safe_fallback = fallback;
  }

  if (isRecord(recipe.dials)) {
    const dials = { ...recipe.dials };
    for (const legacyKey of ["gmic_dot", "gmic-dot"] as const) {
      if (!Object.hasOwn(dials, legacyKey)) continue;
      if (!Object.hasOwn(dials, "halftone_dot")) {
        dials.halftone_dot = dials[legacyKey];
        delete dials[legacyKey];
      }
    }
    recipe.dials = dials;
  }
  return recipe;
};
