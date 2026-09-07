// @ts-expect-error Node's fs module is provided by the Vitest runtime for this substrate test.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import {
  PRESS_PRIMITIVES,
  parsePressPrimitiveSet,
  pointsToCssPixels,
  projectPressPrimitivesToCss,
  projectPressPrimitivesToIdml,
  projectPressPrimitivesToTypst,
} from "../src/press-primitives.js";

const generatedCssPath = new URL("../../../apps/web/src/styles/tokens/generated/press-primitives.css", import.meta.url);
const tokenIndexPath = new URL("../../../apps/web/src/styles/tokens/index.css", import.meta.url);
const templateAPath = new URL("../../../apps/web/src/components/press/press-template-a.module.css", import.meta.url);
const templateBPath = new URL("../../../apps/web/src/components/press/press-template-b.module.css", import.meta.url);

const clonePrimitives = (): Record<string, unknown> => JSON.parse(JSON.stringify(PRESS_PRIMITIVES)) as Record<string, unknown>;

const expectRejected = (input: unknown): void => {
  expect(() => parsePressPrimitiveSet(input)).toThrow(TypeError);
};

describe("press primitive source", () => {
  it("freezes the exact earned page and spacing values", () => {
    expect(PRESS_PRIMITIVES).toEqual({
      pages: {
        letter: { width: { valuePt: 612 }, height: { valuePt: 792 } },
        halfLetter: { width: { valuePt: 396 }, height: { valuePt: 612 } },
      },
      spacing: {
        baseline: { valuePt: 3 },
        inset: { valuePt: 36 },
        gutter: { valuePt: 9 },
        space1: { valuePt: 3 },
        space2: { valuePt: 6 },
        space3: { valuePt: 9 },
        space4: { valuePt: 12 },
        space6: { valuePt: 18 },
        space8: { valuePt: 24 },
      },
    });
    expect(Object.isFrozen(PRESS_PRIMITIVES)).toBe(true);
    expect(Object.isFrozen(PRESS_PRIMITIVES.pages)).toBe(true);
    expect(Object.isFrozen(PRESS_PRIMITIVES.spacing)).toBe(true);
  });

  it("parses only the exact point-valued shape", () => {
    const parsed = parsePressPrimitiveSet(clonePrimitives());
    expect(parsed).toEqual(PRESS_PRIMITIVES);
    expect(parsed).not.toBe(PRESS_PRIMITIVES);
    expect(Object.isFrozen(parsed.pages.letter.width)).toBe(true);
  });

  it.each([
    ["color", { color: "#fff" }],
    ["font", { font: "Archivo" }],
    ["version", { version: 1 }],
    ["unknown category", { metadata: {} }],
  ])("rejects %s fields", (_name, extra) => {
    const input = clonePrimitives();
    Object.assign(input, extra);
    expectRejected(input);
  });

  it("rejects unknown nested keys and unit-bearing values", () => {
    const unknownKey = clonePrimitives();
    const pages = unknownKey.pages as Record<string, unknown>;
    const letter = pages.letter as Record<string, unknown>;
    const width = letter.width as Record<string, unknown>;
    width.extra = true;
    expectRejected(unknownKey);

    const unitBearing = clonePrimitives();
    const unitPages = unitBearing.pages as Record<string, unknown>;
    const unitLetter = unitPages.letter as Record<string, unknown>;
    unitLetter.width = { value: 612, unit: "pt" };
    expectRejected(unitBearing);
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 0, -1])(
    "rejects non-finite and non-positive length %s",
    (valuePt) => {
      const input = clonePrimitives();
      const spacing = input.spacing as Record<string, unknown>;
      spacing.gutter = { valuePt };
      expectRejected(input);
    },
  );

  it("converts points rationally and rounds only final CSS output", () => {
    expect(pointsToCssPixels({ valuePt: 36 })).toBe(48);
    expect(pointsToCssPixels({ valuePt: 9 })).toBe(12);
    expect(pointsToCssPixels({ valuePt: 1.25 })).toBe(1.25 * 96 / 72);

    const input = clonePrimitives();
    const spacing = input.spacing as Record<string, unknown>;
    spacing.space1 = { valuePt: 1.25 };
    const css = projectPressPrimitivesToCss(input as never).text;
    expect(css).toContain("--print-space-1: 2px;");
  });
});

describe("press primitive CSS owner", () => {
  it("is byte-identical to a fresh projection", () => {
    expect(readFileSync(generatedCssPath, "utf8")).toBe(projectPressPrimitivesToCss(PRESS_PRIMITIVES).text);
  });

  it("has one generated owner and no template-local print declarations", () => {
    const generated = readFileSync(generatedCssPath, "utf8");
    const index = readFileSync(tokenIndexPath, "utf8");
    const templateA = readFileSync(templateAPath, "utf8");
    const templateB = readFileSync(templateBPath, "utf8");

    expect(index.match(/@import\s+"\.\/generated\/press-primitives\.css";/g)).toHaveLength(1);
    for (const name of [
      "--press-page-letter-width",
      "--press-page-letter-height",
      "--press-page-half-letter-width",
      "--press-page-half-letter-height",
      "--print-baseline",
      "--print-inset",
      "--print-gutter",
      "--print-space-1",
      "--print-space-2",
      "--print-space-3",
      "--print-space-4",
      "--print-space-6",
      "--print-space-8",
    ]) {
      expect(generated.match(new RegExp(`${name.replaceAll("-", "\\-")}\\s*:`, "g"))).toHaveLength(1);
    }
    expect(templateA).not.toMatch(/--print-[\w-]+\s*:/);
    expect(templateB).not.toMatch(/--print-[\w-]+\s*:/);
    expect(generated).not.toMatch(/--press-(?:space|baseline|inset|gutter)/);
  });
});

describe("Typst projection", () => {
  it("is deterministic and emits only the fixed ordered point definitions", () => {
    const first = projectPressPrimitivesToTypst();
    const second = projectPressPrimitivesToTypst();
    expect(first).toEqual(second);
    expect(first.target).toBe("typst");
    expect(first.text).toBe([
      "#let snc_page_letter_width = 612pt",
      "#let snc_page_letter_height = 792pt",
      "#let snc_page_half_letter_width = 396pt",
      "#let snc_page_half_letter_height = 612pt",
      "#let snc_print_baseline = 3pt",
      "#let snc_print_inset = 36pt",
      "#let snc_print_gutter = 9pt",
      "#let snc_print_space_1 = 3pt",
      "#let snc_print_space_2 = 6pt",
      "#let snc_print_space_3 = 9pt",
      "#let snc_print_space_4 = 12pt",
      "#let snc_print_space_6 = 18pt",
      "#let snc_print_space_8 = 24pt",
      "",
    ].join("\n"));
    expect(first.text).not.toMatch(/version|metadata|font|color|article|image|frame/i);
  });
});

describe("IDML value projection", () => {
  it("returns the exact deterministic point dictionary and nothing else", () => {
    const first = projectPressPrimitivesToIdml();
    const second = projectPressPrimitivesToIdml();
    expect(first).toEqual(second);
    expect(first).toEqual({
      target: "idml",
      pages: {
        letter: { widthPt: 612, heightPt: 792 },
        halfLetter: { widthPt: 396, heightPt: 612 },
      },
      spacing: {
        baselinePt: 3,
        insetPt: 36,
        gutterPt: 9,
        space1Pt: 3,
        space2Pt: 6,
        space3Pt: 9,
        space4Pt: 12,
        space6Pt: 18,
        space8Pt: 24,
      },
    });
    expect(Object.keys(first).sort()).toEqual(["pages", "spacing", "target"]);
  });

  it("rejects malformed source before producing values", () => {
    const malformed = clonePrimitives();
    const spacing = malformed.spacing as Record<string, unknown>;
    spacing.space8 = { value: 24, unit: "pt" };
    expect(() => projectPressPrimitivesToIdml(malformed as never)).toThrow(TypeError);
  });
});

describe("CSS projection", () => {
  it("is deterministic and has the fixed declaration order", () => {
    const first = projectPressPrimitivesToCss();
    const second = projectPressPrimitivesToCss();
    expect(first).toEqual(second);
    expect(first.target).toBe("css");
    expect(first.text).not.toMatch(/version|metadata|font|color/i);
    expect([...first.text.matchAll(/--[\w-]+\s*:/g)].map((match) => match[0].replace(/\s*:\s*$/, ""))).toEqual([
      "--press-page-letter-width",
      "--press-page-letter-height",
      "--press-page-half-letter-width",
      "--press-page-half-letter-height",
      "--print-baseline",
      "--print-inset",
      "--print-gutter",
      "--print-space-1",
      "--print-space-2",
      "--print-space-3",
      "--print-space-4",
      "--print-space-6",
      "--print-space-8",
    ]);
  });
});
