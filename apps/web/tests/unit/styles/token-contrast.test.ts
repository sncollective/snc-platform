import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

import { CREATOR_BRAND_COLORS } from "@snc/shared";
import { describe, expect, it } from "vitest";

const WEB_SRC_DIR = resolve(import.meta.dirname, "../../../src");
const TOKENS_DIR = resolve(WEB_SRC_DIR, "styles/tokens");
const SIGNATURE_CHIP_CSS = readFileSync(
  resolve(WEB_SRC_DIR, "components/brand/signature-chip.module.css"),
  "utf-8",
);
const CONTENT_CARD_CSS_PATH = resolve(
  WEB_SRC_DIR,
  "components/content/content-card.module.css",
);
const LANDING_CSS_DIR = resolve(WEB_SRC_DIR, "components/landing");
const VARIANT_D_CSS_FILES = [
  CONTENT_CARD_CSS_PATH,
  ...readdirSync(LANDING_CSS_DIR)
    .filter((file) => file.endsWith(".module.css"))
    .sort()
    .map((file) => resolve(LANDING_CSS_DIR, file)),
] as const;

interface Rgba {
  readonly red: number;
  readonly green: number;
  readonly blue: number;
  readonly alpha: number;
}

type Mode = "light" | "dark";

function readTokenFile(file: string): string {
  return readFileSync(resolve(TOKENS_DIR, file), "utf-8");
}

function modeDeclarations(file: string, mode: Mode): Map<string, string> {
  const content = readTokenFile(file);
  const pattern =
    mode === "light"
      ? /:root\s*,\s*\[data-theme=["']light["']\]\s*\{([^}]*)\}/
      : /\[data-theme=["']dark["']\]\s*\{([^}]*)\}/;
  const block = content.match(pattern)?.[1];
  expect(block, `${file} should define ${mode} tokens`).toBeDefined();

  return new Map(
    [...(block ?? "").matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((match) => [
      match[1] as string,
      (match[2] as string).trim(),
    ]),
  );
}

function rootDeclarations(file: string): Map<string, string> {
  const block = readTokenFile(file).match(/:root\s*\{([^}]*)\}/)?.[1];
  expect(block, `${file} should define root tokens`).toBeDefined();

  return declarations(block ?? "");
}

function noAttributeDarkDeclarations(file: string): Map<string, string> {
  const block = readTokenFile(file).match(/:root:not\(\[data-theme\]\)\s*\{([^}]*)\}/)?.[1];
  expect(block, `${file} should define no-attribute dark fallback tokens`).toBeDefined();

  return declarations(block ?? "");
}

function declarations(block: string): Map<string, string> {
  return new Map(
    [...block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((match) => [
      match[1] as string,
      (match[2] as string).trim(),
    ]),
  );
}

function signatureChipDeclarations(voice: string): Map<string, string> {
  const block = SIGNATURE_CHIP_CSS.match(new RegExp(`\\.${voice}\\s*\\{([^}]*)\\}`))?.[1];
  expect(block, `signature chip should define the ${voice} voice`).toBeDefined();

  return new Map(
    [...(block ?? "").matchAll(/([\w-]+)\s*:\s*([^;]+);/g)].map((match) => [
      match[1] as string,
      (match[2] as string).trim(),
    ]),
  );
}

function cssRule(css: string, selector: string, file: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const block = css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`))?.[1];
  expect(block, `${file} should define ${selector}`).toBeDefined();
  return block ?? "";
}

function tokensForMode(mode: Mode): Map<string, string> {
  return new Map([
    ...modeDeclarations("color/spine.css", mode),
    ...modeDeclarations("color/status.css", mode),
    ...modeDeclarations("color/state.css", mode),
    ...modeDeclarations("color/media.css", mode),
    ...modeDeclarations("color/badges.css", mode),
    ...rootDeclarations("color/badges.css"),
    ...modeDeclarations("color/data.css", mode),
    ...modeDeclarations("voices/families.css", mode),
  ]);
}

function parseColor(value: string): Rgba {
  const hex = value.match(/^#([\da-f]{6})$/i)?.[1];
  if (hex !== undefined) {
    return {
      red: Number.parseInt(hex.slice(0, 2), 16),
      green: Number.parseInt(hex.slice(2, 4), 16),
      blue: Number.parseInt(hex.slice(4, 6), 16),
      alpha: 1,
    };
  }

  const rgba = value.match(
    /^rgba?\(\s*(\d+)\s*[, ]\s*(\d+)\s*[, ]\s*(\d+)\s*(?:[,/]\s*([\d.]+))?\s*\)$/i,
  );
  if (rgba !== null) {
    return {
      red: Number(rgba[1]),
      green: Number(rgba[2]),
      blue: Number(rgba[3]),
      alpha: rgba[4] === undefined ? 1 : Number(rgba[4]),
    };
  }

  throw new Error(`Unsupported test color syntax: ${value}`);
}

function composite(foreground: Rgba, background: Rgba): Rgba {
  const alpha = foreground.alpha + background.alpha * (1 - foreground.alpha);
  const channel = (foregroundChannel: number, backgroundChannel: number) =>
    (foregroundChannel * foreground.alpha +
      backgroundChannel * background.alpha * (1 - foreground.alpha)) /
    alpha;

  return {
    red: channel(foreground.red, background.red),
    green: channel(foreground.green, background.green),
    blue: channel(foreground.blue, background.blue),
    alpha,
  };
}

/** sRGB channel interpolation as `color-mix(in srgb, left share%, right)` resolves it. */
function mix(left: Rgba, right: Rgba, share: number): Rgba {
  const leftWeight = left.alpha * share;
  const rightWeight = right.alpha * (1 - share);
  const alpha = leftWeight + rightWeight;
  const channel = (leftChannel: number, rightChannel: number) =>
    (leftChannel * leftWeight + rightChannel * rightWeight) / alpha;

  return {
    red: channel(left.red, right.red),
    green: channel(left.green, right.green),
    blue: channel(left.blue, right.blue),
    alpha,
  };
}

function luminance(color: Rgba): number {
  const linearize = (channel: number) => {
    const normalized = channel / 255;
    return normalized <= 0.04045
      ? normalized / 12.92
      : ((normalized + 0.055) / 1.055) ** 2.4;
  };

  return (
    0.2126 * linearize(color.red) +
    0.7152 * linearize(color.green) +
    0.0722 * linearize(color.blue)
  );
}

function contrast(foreground: Rgba, background: Rgba): number {
  const foregroundLuminance = luminance(foreground);
  const backgroundLuminance = luminance(background);
  return (
    (Math.max(foregroundLuminance, backgroundLuminance) + 0.05) /
    (Math.min(foregroundLuminance, backgroundLuminance) + 0.05)
  );
}

/** OKLab dE (euclidean in Oklab space) — perceptually uniform; org's separation metric. */
function oklabDeltaE(left: Rgba, right: Rgba): number {
  const to = (c: Rgba): readonly [number, number, number] => {
    const [r, g, b] = [srgbToLinear(c.red), srgbToLinear(c.green), srgbToLinear(c.blue)];
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ];
  };
  const [l1, a1, b1] = to(left);
  const [l2, a2, b2] = to(right);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}

function srgbToLinear(channel: number): number {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function color(tokens: Map<string, string>, name: string): Rgba {
  const value = tokens.get(name);
  expect(value, `${name} should be declared`).toBeDefined();

  const alias = value?.match(/^var\((--[\w-]+)\)$/);
  if (alias !== undefined && alias !== null) {
    return color(tokens, alias[1] as string);
  }

  const tint = value?.match(
    /^color-mix\(in srgb, var\((--[\w-]+)\) (\d+(?:\.\d+)?)%, transparent\)$/,
  );
  if (tint !== undefined && tint !== null) {
    const base = color(tokens, tint[1] as string);
    return { ...base, alpha: Number(tint[2]) / 100 };
  }

  const blend = value?.match(
    /^color-mix\(in srgb, var\((--[\w-]+)\) (\d+(?:\.\d+)?)%, var\((--[\w-]+)\)\)$/,
  );
  if (blend !== undefined && blend !== null) {
    return mix(color(tokens, blend[1] as string), color(tokens, blend[3] as string), Number(blend[2]) / 100);
  }

  return parseColor(value ?? "");
}

const MODES: readonly Mode[] = ["light", "dark"];
const HOST_SURFACES = ["--color-bg", "--color-bg-elevated"] as const;
const STATUS_NAMES = ["success", "warning", "error", "info"] as const;
const BADGE_NAMES = ["audio", "video", "written"] as const;
const VOICE_NAMES = ["parent", "studio", "tv", "records"] as const;
const PARENT_ACCENT_SEEDS = {
  // R2 value pass (org, 2026-08-14): light keeps the deep amber (gold cannot pass on paper);
  // dark is GLOW GOLD per the principal's R2 pick, on the cast60 indigo spine.
  light: {
    accent: "#A94900",
    hover: "#913E00",
    background: "#EEE2D6",
    subtle: "rgba(169, 73, 0, 0.16)",
    ink: "#FFFFFF",
    accent2: "#5B6B80",
    selectedBackground: "rgba(169, 73, 0, 0.08)",
  },
  dark: {
    accent: "#F5A623",
    hover: "#DE9012",
    background: "rgba(245, 166, 35, 0.14)",
    subtle: "rgba(245, 166, 35, 0.2)",
    ink: "#2A1603",
    accent2: "#5B6B80",
    selectedBackground: "rgba(245, 166, 35, 0.12)",
  },
} as const;
const PARENT_FAMILY_TOKEN_NAMES = [
  "--voice-parent-accent",
  "--voice-parent-accent-hover",
  "--voice-parent-accent-bg",
  "--voice-parent-accent-subtle",
  "--voice-parent-on-accent",
  "--voice-parent-accent2",
] as const;
// OKLab dE identity/status separation (org spec): the parent identity hue must not double as a
// status/warm-anchor hue. Tuned family holds dark >= .085 (copper nearest) and light >= .061
// (records-red nearest); .05 is the shared fail floor. The light ceiling is structural (paper
// AA caps amber-as-text at L~.53, the zone all warm anchors occupy) — context discipline
// (parent=grammar, copper=Studio content, warning=chip+icon+tint) carries what physics cannot.
const MIN_OKLAB_DE_IDENTITY_SEPARATION = 0.05;

// Org papyrus-pass pick (2026-08-14): light TV accent retuned for the warmer paper base
// (#00786E computed 4.43 on papyrus bg). #00695F holds 5.44/5.88 with improved separation
// vs every neighbor (incl. its own accent2 and success-green). Reference-updated org-side.
const LIGHT_TV_ACCENT_CONTRACT = "#00695F";

describe("brand token contrast matrix", () => {
  it.each(MODES)("keeps %s base foregrounds AA-safe on background and elevated", (mode) => {
    const tokens = tokensForMode(mode);

    for (const hostName of HOST_SURFACES) {
      const host = color(tokens, hostName);
      expect(contrast(color(tokens, "--color-text"), host), `text on ${hostName}`).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(color(tokens, "--color-text-muted"), host),
        `muted text on ${hostName}`,
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(MODES)("keeps %s hover and selected tint composites AA-safe on both hosts", (mode) => {
    const tokens = tokensForMode(mode);

    for (const hostName of HOST_SURFACES) {
      const host = color(tokens, hostName);
      for (const tintName of ["--color-hover-bg", "--color-selected-bg"] as const) {
        const compositeBackground = composite(color(tokens, tintName), host);
        expect(
          contrast(color(tokens, "--color-text"), compositeBackground),
          `text on ${tintName} over ${hostName}`,
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it.each(MODES)("computes %s disabled foregrounds on both hosts and the paired fill", (mode) => {
    const tokens = tokensForMode(mode);
    const disabled = color(tokens, "--color-disabled");

    // Inactive controls are exempt from WCAG 1.4.3; retain a modest visibility floor so a
    // placeholder value cannot accidentally collapse to an indistinguishable pair.
    for (const backgroundName of [...HOST_SURFACES, "--color-disabled-bg"] as const) {
      expect(
        contrast(disabled, color(tokens, backgroundName)),
        `disabled on ${backgroundName}`,
      ).toBeGreaterThanOrEqual(1.5);
    }
  });

  it.each(MODES)("keeps %s opaque status pairs AA-safe over both hosts and hover", (mode) => {
    const tokens = tokensForMode(mode);

    for (const hostName of HOST_SURFACES) {
      const host = color(tokens, hostName);
      for (const status of STATUS_NAMES) {
        const foreground = color(tokens, `--color-${status}`);
        const background = color(tokens, `--color-${status}-bg`);
        const hostedBackground = composite(background, host);
        const hoveredHost = composite(color(tokens, "--color-hover-bg"), host);
        const hoveredBackground = composite(background, hoveredHost);

        expect(background.alpha, `${status} background must be host-independent`).toBe(1);
        expect(
          contrast(foreground, hostedBackground),
          `${status} on ${hostName}`,
        ).toBeGreaterThanOrEqual(4.5);
        expect(
          contrast(foreground, hoveredBackground),
          `${status} hover on ${hostName}`,
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it.each(MODES)("keeps %s text-bearing badge tints AA-safe over both hosts and hover", (mode) => {
    const tokens = tokensForMode(mode);
    const foreground = color(tokens, "--color-text");

    for (const hostName of HOST_SURFACES) {
      const host = color(tokens, hostName);
      for (const badge of BADGE_NAMES) {
        const tint = color(tokens, `--color-badge-${badge}-tint`);
        const tintedBackground = composite(tint, host);
        const hoveredHost = composite(color(tokens, "--color-hover-bg"), host);
        const hoveredBackground = composite(tint, hoveredHost);

        expect(
          contrast(foreground, tintedBackground),
          `${badge} tint on ${hostName}`,
        ).toBeGreaterThanOrEqual(4.5);
        expect(
          contrast(foreground, hoveredBackground),
          `${badge} tint hover on ${hostName}`,
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it.each(MODES)("keeps %s input fill readable, its control edge visible, and disability distinct", (mode) => {
    const tokens = tokensForMode(mode);
    const inputFill = color(tokens, "--color-bg-input");

    // WCAG 1.4.11: the control edge clears 3:1 against the fill and every surface it sits on.
    for (const surfaceName of [...HOST_SURFACES, "--color-surface", "--color-bg-input"] as const) {
      expect(
        contrast(color(tokens, "--color-border-strong"), color(tokens, surfaceName)),
        `control edge on ${surfaceName}`,
      ).toBeGreaterThanOrEqual(3);
    }
    for (const inkName of ["--color-text", "--color-text-muted", "--color-text-caption"] as const) {
      expect(contrast(color(tokens, inkName), inputFill), `${inkName} on input fill`).toBeGreaterThanOrEqual(4.5);
    }
    // An editable field is raised paper and the disabled pair the recessed one, so the two never read alike.
    expect(luminance(inputFill)).toBeGreaterThan(luminance(color(tokens, "--color-disabled-bg")));
  });

  it.each(MODES)("keeps the %s selected-option edge warm and visible over its own tint", (mode) => {
    const tokens = tokensForMode(mode);
    const selectedInk = color(tokens, "--color-selected");

    // The selected state is one warm system: the same amber the tint is cut from, never the cool focus ring.
    expect(tokens.get("--color-selected")).toBe(PARENT_ACCENT_SEEDS[mode].accent);
    for (const hostName of HOST_SURFACES) {
      const host = color(tokens, hostName);
      const tinted = composite(color(tokens, "--color-selected-bg"), host);
      expect(contrast(selectedInk, tinted), `selected edge on tint over ${hostName}`).toBeGreaterThanOrEqual(3);
    }
  });

  it("lifts the dark Studio copper and Records coral link inks to AAA on canvas and cards", () => {
    const tokens = tokensForMode("dark");
    for (const voice of ["studio", "records"] as const) {
      // Both accents double as their route's text-link ink; thin serif links need the AAA floor.
      for (const hostName of HOST_SURFACES) {
        expect(
          contrast(color(tokens, `--voice-${voice}-accent`), color(tokens, hostName)),
          `${voice} link ink on ${hostName}`,
        ).toBeGreaterThanOrEqual(7);
        expect(
          contrast(color(tokens, `--voice-${voice}-accent-hover`), color(tokens, hostName)),
          `${voice} link hover on ${hostName}`,
        ).toBeGreaterThanOrEqual(4.5);
      }
    }

    const dark = modeDeclarations("voices/families.css", "dark");
    const fallback = noAttributeDarkDeclarations("voices/families.css");
    for (const token of [
      "--voice-studio-accent",
      "--voice-studio-accent-hover",
      "--voice-records-accent",
      "--voice-records-accent-hover",
    ]) {
      expect(fallback.get(token), token).toBe(dark.get(token));
    }
  });

  it.each(MODES)("keeps %s lead and caption inks AA-safe, with the dark lead never dimmer than body", (mode) => {
    const tokens = tokensForMode(mode);

    for (const inkName of ["--color-text-lead", "--color-text-caption"] as const) {
      for (const hostName of HOST_SURFACES) {
        expect(contrast(color(tokens, inkName), color(tokens, hostName)), `${inkName} on ${hostName}`).toBeGreaterThanOrEqual(4.5);
      }
    }
    if (mode === "dark") {
      expect(luminance(color(tokens, "--color-text-lead"))).toBeGreaterThanOrEqual(
        luminance(color(tokens, "--color-text")),
      );
      expect(luminance(color(tokens, "--color-text-caption"))).toBeGreaterThan(
        luminance(color(tokens, "--color-text-muted")),
      );
    }
  });

  it.each(MODES)("keeps every %s voice's actual identity consumer pairs safe", (mode) => {
    const tokens = tokensForMode(mode);
    const selected = color(tokens, "--color-selected-bg");

    for (const voice of VOICE_NAMES) {
      const foreground = color(tokens, `--voice-${voice}-on-accent`);
      for (const role of ["accent", "accent-hover"] as const) {
        const background = color(tokens, `--voice-${voice}-${role}`);
        expect(
          contrast(foreground, background),
          `${voice} on-accent on ${role}`,
        ).toBeGreaterThanOrEqual(4.5);
      }

      const accent = color(tokens, `--voice-${voice}-accent`);
      if (mode === "light" && voice === "tv") {
        // Pin the raw org-contract hex (parsed value comparison below covers behavior).
        expect(tokens.get("--voice-tv-accent")).toBe(LIGHT_TV_ACCENT_CONTRACT);
      }
      for (const hostName of HOST_SURFACES) {
        const host = color(tokens, hostName);
        expect(contrast(accent, host), `${voice} accent on ${hostName}`).toBeGreaterThanOrEqual(4.5);

        const selectedBackground = composite(selected, host);
        expect(
          contrast(accent, selectedBackground),
          `${voice} accent on selected over ${hostName}`,
        ).toBeGreaterThanOrEqual(3);

        const subtle = composite(color(tokens, `--voice-${voice}-accent-subtle`), host);
        expect(
          contrast(accent, subtle),
          `${voice} accent on subtle over ${hostName}`,
        ).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it.each(MODES)("keeps the %s parent amber seed safe as text and fill", (mode) => {
    const tokens = tokensForMode(mode);
    const seed = PARENT_ACCENT_SEEDS[mode];

    expect(tokens.get("--voice-parent-accent")).toBe(seed.accent);
    expect(tokens.get("--voice-parent-accent-hover")).toBe(seed.hover);
    expect(tokens.get("--voice-parent-accent-bg")).toBe(seed.background);
    expect(tokens.get("--voice-parent-accent-subtle")).toBe(seed.subtle);
    expect(tokens.get("--voice-parent-on-accent")).toBe(seed.ink);
    expect(tokens.get("--voice-parent-accent2")).toBe(seed.accent2);
    expect(tokens.get("--color-selected-bg")).toBe(seed.selectedBackground);

    for (const hostName of HOST_SURFACES) {
      expect(
        contrast(color(tokens, "--voice-parent-accent"), color(tokens, hostName)),
        `parent amber text on ${hostName}`,
      ).toBeGreaterThanOrEqual(4.5);
    }
    for (const fillName of ["--voice-parent-accent", "--voice-parent-accent-hover"] as const) {
      expect(
        contrast(color(tokens, "--voice-parent-on-accent"), color(tokens, fillName)),
        `parent on-accent on ${fillName}`,
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(MODES)("keeps the %s parent identity amber OKLab-separate from every warm anchor", (mode) => {
    const tokens = tokensForMode(mode);
    const anchors: readonly [string, Rgba][] = [
      ["warning", color(tokens, "--color-warning")],
      ["error", color(tokens, "--color-error")],
      ["success", color(tokens, "--color-success")],
      ["public-chart-gold", color(tokens, "--color-chart-2")],
      ["studio-copper", color(tokens, "--voice-studio-accent")],
      ["tv-cyan", color(tokens, "--voice-tv-accent")],
      ["records-red", color(tokens, "--voice-records-accent")],
    ];

    for (const [name, anchor] of anchors) {
      expect(
        oklabDeltaE(color(tokens, "--voice-parent-accent"), anchor),
        `parent/warm-anchor (${name}) OKLab dE must remain at least ${MIN_OKLAB_DE_IDENTITY_SEPARATION}`,
      ).toBeGreaterThanOrEqual(MIN_OKLAB_DE_IDENTITY_SEPARATION);
    }
  });

  it("keeps the no-attribute parent family pinned to the explicit dark family", () => {
    const dark = modeDeclarations("voices/families.css", "dark");
    const fallback = noAttributeDarkDeclarations("voices/families.css");

    for (const token of PARENT_FAMILY_TOKEN_NAMES) {
      expect(fallback.get(token), token).toBe(dark.get(token));
    }
  });

  it("keeps the no-attribute spine and state tokens pinned to the explicit dark block", () => {
    // A token added to the [data-theme="dark"] block but not the prefers-color-scheme fallback
    // (or vice versa) would leave the two dark paths drifting; each pair below must match verbatim.
    const parity: readonly (readonly [string, readonly string[]])[] = [
      ["color/spine.css", ["--color-border-strong", "--color-text-lead", "--color-text-caption"]],
      ["color/state.css", ["--color-selected"]],
      [
        "elevation.css",
        [
          "--surface-sheen-top",
          "--surface-bevel-top",
          "--surface-depth-drop",
          "--surface-depth-card",
          "--surface-depth-card-barred",
        ],
      ],
      ["color/creator.css", ["--creator-brand-ring"]],
    ];

    for (const [file, tokenNames] of parity) {
      const dark = modeDeclarations(file, "dark");
      const fallback = noAttributeDarkDeclarations(file);
      for (const token of tokenNames) {
        expect(dark.get(token), `${file} dark ${token}`).toBeDefined();
        expect(fallback.get(token), `${file} no-attribute dark ${token}`).toBe(dark.get(token));
      }
    }
  });

  it("keeps variant D item voice on punctuation, never titles or headings", () => {
    const headingSelector = /(?:^|[\s,>+~])\.[\w-]*(?:title|heading)[\w-]*/i;
    const itemVoiceColor = /(?:^|;)\s*color\s*:\s*[^;]*var\(\s*--item-unit-accent\b/i;

    for (const file of VARIANT_D_CSS_FILES) {
      const css = readFileSync(file, "utf-8");
      for (const match of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        const selector = (match[1] ?? "").trim();
        const body = match[2] ?? "";
        if (headingSelector.test(selector)) {
          expect(body, `${file}: ${selector} must keep heading ink neutral`).not.toMatch(
            itemVoiceColor,
          );
        }
      }
    }

    const contentCardCss = readFileSync(CONTENT_CARD_CSS_PATH, "utf-8");
    expect(cssRule(contentCardCss, ".showcaseItem:hover", CONTENT_CARD_CSS_PATH)).toContain(
      "border-color: var(--item-unit-accent, var(--color-accent))",
    );

    const eventCardPath = resolve(LANDING_CSS_DIR, "event-card.module.css");
    const eventCardCss = readFileSync(eventCardPath, "utf-8");
    // The event type badge is punctuation, not a title: since Wave 4 it carries the voice as a
    // solid accent under its paired on-accent ink (the accent/on-accent pairs the consumer test
    // above already holds AA-safe) instead of accent-colored text.
    expect(cssRule(eventCardCss, ".typeTag", eventCardPath)).toContain(
      "background: var(--item-unit-accent, var(--color-accent))",
    );
    expect(cssRule(eventCardCss, ".typeTag", eventCardPath)).toContain(
      "color: var(--item-unit-on-accent, var(--color-on-accent))",
    );
  });

  it.each(MODES)("keeps every %s voice signature chip AA-safe", (mode) => {
    const tokens = tokensForMode(mode);

    for (const voice of VOICE_NAMES) {
      const declarations = signatureChipDeclarations(voice);
      const backgroundToken = declarations.get("background")?.match(/^var\((--[\w-]+)\)$/)?.[1];
      const inkToken = declarations.get("color")?.match(/^var\((--[\w-]+)\)$/)?.[1];

      expect(backgroundToken).toBe(`--voice-${voice}-accent2`);
      expect(inkToken, `${voice} signature chip should use token ink`).toBeDefined();
      expect(
        contrast(color(tokens, inkToken ?? ""), color(tokens, backgroundToken ?? "")),
        `${voice} signature chip`,
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(MODES)("keeps %s fixed-media foreground roles safe over media black", (mode) => {
    const tokens = tokensForMode(mode);
    const mediaBackground = color(tokens, "--color-media-bg");

    expect(contrast(color(tokens, "--color-on-media"), mediaBackground)).toBeGreaterThanOrEqual(4.5);
    expect(
      contrast(composite(color(tokens, "--color-on-media-muted"), mediaBackground), mediaBackground),
    ).toBeGreaterThanOrEqual(4.5);
    expect(color(tokens, "--color-media-border").alpha).toBe(0.15);
  });

  it.each(MODES)("keeps %s creator-brand presets and route fallback paired", (mode) => {
    const tokens = tokensForMode(mode);
    const creator = new Map([
      ...tokens,
      ...rootDeclarations("color/creator.css"),
      ...modeDeclarations("color/creator.css", mode),
    ]);
    const curatedInk = color(creator, "--color-on-curated-creator-brand");

    for (const preset of CREATOR_BRAND_COLORS) {
      expect(contrast(curatedInk, parseColor(preset)), `curated creator preset ${preset}`).toBeGreaterThanOrEqual(
        4.5,
      );
    }

    expect(creator.get("--creator-brand")).toBe("var(--color-accent)");
    expect(creator.get("--color-on-creator-brand")).toBe("var(--color-on-accent)");
    for (const voice of VOICE_NAMES) {
      expect(
        contrast(
          color(tokens, `--voice-${voice}-on-accent`),
          color(tokens, `--voice-${voice}-accent`),
        ),
        `${voice} creator fallback`,
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(MODES)("keeps every %s public chart series distinguishable from chart hosts", (mode) => {
    const tokens = tokensForMode(mode);

    for (let series = 1; series <= 6; series += 1) {
      const seriesColor = color(tokens, `--color-chart-${series}`);
      for (const hostName of [...HOST_SURFACES, "--color-chart-tooltip-bg"] as const) {
        expect(
          contrast(seriesColor, color(tokens, hostName)),
          `chart ${series} on ${hostName}`,
        ).toBeGreaterThanOrEqual(3);
      }
    }

    expect(
      contrast(
        color(tokens, "--color-chart-tooltip-text"),
        color(tokens, "--color-chart-tooltip-bg"),
      ),
      "chart tooltip text",
    ).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps fixed output preview roles invariant across UI modes", () => {
    const preview = rootDeclarations("color/preview.css");
    const content = readTokenFile("color/preview.css");

    expect(content).not.toMatch(/data-theme|prefers-color-scheme/);
    expect(Object.fromEntries(preview)).toEqual({
      "--preview-light-paper": "#F6F0E7",
      "--preview-light-ink": "#1A1A2E",
      "--preview-dark-paper": "#171725",
      "--preview-dark-ink": "#DDD8CE",
    });
    for (const mode of MODES) {
      expect(Object.fromEntries(rootDeclarations("color/preview.css")), mode).toEqual(
        Object.fromEntries(preview),
      );
    }
  });

  it.each(MODES)("keeps every %s accent-border edge at 3:1 on both hosts and its own accent fill", (mode) => {
    const tokens = tokensForMode(mode);

    for (const voice of VOICE_NAMES) {
      const edge = color(tokens, `--voice-${voice}-accent-border`);
      for (const hostName of HOST_SURFACES) {
        expect(contrast(edge, color(tokens, hostName)), `${voice} edge on ${hostName}`).toBeGreaterThanOrEqual(3);
      }
      // The Studio icon well is the edge's tightest neighbour: its own accent-bg fill.
      const fill = composite(color(tokens, `--voice-${voice}-accent-bg`), color(tokens, "--color-bg-elevated"));
      expect(contrast(edge, fill), `${voice} edge on its accent-bg fill`).toBeGreaterThanOrEqual(3);
    }

    // The cut is a declared share of the accent into the border, one per mode: deep accents on
    // paper take more of the accent, light accents on cast60 less.
    const families = modeDeclarations("voices/families.css", mode);
    const fallback = noAttributeDarkDeclarations("voices/families.css");
    const share = mode === "light" ? 72 : 65;
    for (const voice of VOICE_NAMES) {
      const expected = `color-mix(in srgb, var(--voice-${voice}-accent) ${share}%, var(--color-border))`;
      expect(families.get(`--voice-${voice}-accent-border`), voice).toBe(expected);
      if (mode === "dark") expect(fallback.get(`--voice-${voice}-accent-border`), voice).toBe(expected);
    }
  });

  it.each(MODES)("composes the %s card depth from a sheen, a bevel and a drop, and bars the sheen", (mode) => {
    const depth = modeDeclarations("elevation.css", mode);

    expect(depth.get("--surface-depth-card")).toBe(
      "var(--surface-sheen-top), var(--surface-bevel-top), var(--surface-depth-drop)",
    );
    // The barred pair drops exactly the top sheen: nothing else in the stack may hide one.
    expect(depth.get("--surface-depth-card-barred")).toBe("var(--surface-bevel-top), var(--surface-depth-drop)");
    expect(depth.get("--surface-bevel-top")).not.toMatch(/inset 0 1px 0/);
    expect(depth.get("--surface-depth-drop")).not.toMatch(/\binset\b/);
  });

  it.each(MODES)("keeps the %s Studio brass chip and the route accent pair AA-safe as fills", (mode) => {
    const tokens = tokensForMode(mode);

    // The brass chip wears --color-accent under --color-on-accent, which on /studio is the copper
    // under its paired ink: the same solid pair as the page's primary CTA. The previous brass
    // fill under near-black read muddy on paper, so the small uppercase label now clears 6:1 in
    // both modes, well past AA.
    expect(
      contrast(color(tokens, "--voice-studio-on-accent"), color(tokens, "--voice-studio-accent")),
      "Studio brass chip",
    ).toBeGreaterThanOrEqual(6);
    // Solid imprint pills (showcase type badges, the channel card's playout pill) are the same
    // accent/on-accent pairs the voices already guarantee; restate it for the fallback pair too.
    for (const voice of VOICE_NAMES) {
      expect(
        contrast(color(tokens, `--voice-${voice}-on-accent`), color(tokens, `--voice-${voice}-accent`)),
        `${voice} solid pill`,
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(MODES)("keeps every %s creator-brand sleeve ring visible on both hosts", (mode) => {
    const creator = new Map([
      ...tokensForMode(mode),
      ...rootDeclarations("color/creator.css"),
      ...modeDeclarations("color/creator.css", mode),
    ]);

    // A curated preset drives --creator-brand; the ring must clear 3:1 on paper and cast60 alike.
    for (const preset of CREATOR_BRAND_COLORS) {
      const ring = color(new Map(creator).set("--creator-brand", preset), "--creator-brand-ring");
      for (const hostName of HOST_SURFACES) {
        expect(contrast(ring, color(creator, hostName)), `ring ${preset} on ${hostName}`).toBeGreaterThanOrEqual(3);
      }
    }
    // Without a preset the brand is the route accent, voice by voice.
    for (const voice of VOICE_NAMES) {
      const scoped = new Map(creator).set("--creator-brand", `var(--voice-${voice}-accent)`);
      const ring = color(scoped, "--creator-brand-ring");
      for (const hostName of HOST_SURFACES) {
        expect(contrast(ring, color(creator, hostName)), `${voice} sleeve ring on ${hostName}`).toBeGreaterThanOrEqual(3);
      }
    }
    // The halo is the ring at a quarter strength, never a second hue.
    expect(creator.get("--creator-brand-halo")).toBe(
      "color-mix(in srgb, var(--creator-brand-ring) 26%, transparent)",
    );
  });

  it("re-declares the sleeve ring and halo on the creator scope in every mode", () => {
    // A custom property resolves where it is declared, so a preset set on [data-creator-brand]
    // only reaches the ring and halo if the scope itself re-declares both, with the formulas the
    // root uses: the ring cut halfway into the ink on paper, the pure brand on cast60, and the halo
    // a quarter of whichever ring the scope resolved.
    const file = "color/creator.css";
    const css = readTokenFile(file);
    const halo = "color-mix(in srgb, var(--creator-brand-ring) 26%, transparent)";
    const lightScope = css.match(/(?:^|\n)\[data-creator-brand\]\s*\{([^}]*)\}/)?.[1];
    expect(lightScope, "light creator scope").toBeDefined();
    const scopes: readonly (readonly [name: string, scope: Map<string, string>, ring: string | undefined])[] = [
      [
        "light",
        declarations(lightScope ?? ""),
        modeDeclarations(file, "light").get("--creator-brand-ring"),
      ],
      [
        "explicit dark",
        declarations(cssRule(css, '[data-theme="dark"] [data-creator-brand]', file)),
        modeDeclarations(file, "dark").get("--creator-brand-ring"),
      ],
      [
        "system dark",
        declarations(cssRule(css, ":root:not([data-theme]) [data-creator-brand]", file)),
        noAttributeDarkDeclarations(file).get("--creator-brand-ring"),
      ],
    ];

    for (const [name, scope, rootRing] of scopes) {
      expect(rootRing, `${name} root ring`).toBeDefined();
      expect(scope.get("--creator-brand-ring"), `${name} scope ring`).toBe(rootRing);
      expect(scope.get("--creator-brand-halo"), `${name} scope halo`).toBe(halo);
    }
    // The light and explicit-dark scopes apply whatever the system prefers, so neither sits under
    // the system-dark query; the fallback scope only exists inside it.
    const systemDarkQuery = css.indexOf("@media (prefers-color-scheme: dark)");
    expect(css.indexOf('[data-theme="dark"] [data-creator-brand]')).toBeLessThan(systemDarkQuery);
    expect(css.indexOf("\n[data-creator-brand] {")).toBeLessThan(systemDarkQuery);
    expect(css.slice(systemDarkQuery)).toContain(":root:not([data-theme]) [data-creator-brand]");
  });

  it.each(MODES)("keeps the calendar view toggle active hover AA-safe in %s mode", (mode) => {
    const viewTogglePath = resolve(WEB_SRC_DIR, "components/calendar/view-toggle.module.css");
    const viewToggleCss = readFileSync(viewTogglePath, "utf-8");

    // Inactive hover must not override .toggleButtonActive's --color-on-accent ink.
    expect(viewToggleCss).not.toMatch(/\.toggleButton:hover\s*\{/);
    expect(cssRule(viewToggleCss, ".toggleButton:not(.toggleButtonActive):hover", viewTogglePath)).toContain(
      "color: var(--color-text)",
    );

    const activeHover = cssRule(viewToggleCss, ".toggleButtonActive:hover", viewTogglePath);
    expect(activeHover).toContain("background: var(--color-accent-hover)");
    expect(activeHover).toContain("color: var(--color-on-accent)");

    const tokens = tokensForMode(mode);
    for (const voice of VOICE_NAMES) {
      expect(
        contrast(
          color(tokens, `--voice-${voice}-on-accent`),
          color(tokens, `--voice-${voice}-accent-hover`),
        ),
        `${voice} active view toggle hover`,
      ).toBeGreaterThanOrEqual(4.5);
    }
  });
});
