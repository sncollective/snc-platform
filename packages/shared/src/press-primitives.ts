export interface PressLength {
  readonly valuePt: number;
}

export interface PressPageSize {
  readonly width: PressLength;
  readonly height: PressLength;
}

export interface PressSpacing {
  readonly baseline: PressLength;
  readonly inset: PressLength;
  readonly gutter: PressLength;
  readonly space1: PressLength;
  readonly space2: PressLength;
  readonly space3: PressLength;
  readonly space4: PressLength;
  readonly space6: PressLength;
  readonly space8: PressLength;
}

export interface PressPrimitiveSet {
  readonly pages: {
    readonly letter: PressPageSize;
    readonly halfLetter: PressPageSize;
  };
  readonly spacing: PressSpacing;
}

export interface CssProjection {
  readonly target: "css";
  readonly text: string;
}

export interface TypstProjection {
  readonly target: "typst";
  readonly text: string;
}

export interface IdmlValueProjection {
  readonly target: "idml";
  readonly pages: {
    readonly letter: { readonly widthPt: number; readonly heightPt: number };
    readonly halfLetter: { readonly widthPt: number; readonly heightPt: number };
  };
  readonly spacing: {
    readonly baselinePt: number;
    readonly insetPt: number;
    readonly gutterPt: number;
    readonly space1Pt: number;
    readonly space2Pt: number;
    readonly space3Pt: number;
    readonly space4Pt: number;
    readonly space6Pt: number;
    readonly space8Pt: number;
  };
}

type PrimitiveRecord = Record<string, unknown>;

const isPlainRecord = (value: unknown): value is PrimitiveRecord => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
};

const fail = (path: string): never => {
  throw new TypeError(`Invalid press primitive at ${path}`);
};

const hasExactKeys = (value: PrimitiveRecord, expected: readonly string[]): boolean => {
  const actual = Object.keys(value).sort();
  return actual.length === expected.length && actual.every((key, index) => key === expected[index]);
};

const parseLength = (input: unknown, path: string): PressLength => {
  const record = isPlainRecord(input) ? input : fail(path);
  if (!hasExactKeys(record, ["valuePt"])) fail(path);
  const valuePt = typeof record.valuePt === "number"
    && Number.isFinite(record.valuePt)
    && record.valuePt > 0
    ? record.valuePt
    : fail(`${path}.valuePt`);
  return Object.freeze({ valuePt });
};

const parsePageSize = (input: unknown, path: string): PressPageSize => {
  const record = isPlainRecord(input) ? input : fail(path);
  if (!hasExactKeys(record, ["height", "width"])) fail(path);
  return Object.freeze({
    width: parseLength(record.width, `${path}.width`),
    height: parseLength(record.height, `${path}.height`),
  });
};

const parseSpacing = (input: unknown): PressSpacing => {
  const keys = ["baseline", "gutter", "inset", "space1", "space2", "space3", "space4", "space6", "space8"] as const;
  const record = isPlainRecord(input) ? input : fail("spacing");
  if (!hasExactKeys(record, keys)) fail("spacing");
  return Object.freeze({
    baseline: parseLength(record.baseline, "spacing.baseline"),
    inset: parseLength(record.inset, "spacing.inset"),
    gutter: parseLength(record.gutter, "spacing.gutter"),
    space1: parseLength(record.space1, "spacing.space1"),
    space2: parseLength(record.space2, "spacing.space2"),
    space3: parseLength(record.space3, "spacing.space3"),
    space4: parseLength(record.space4, "spacing.space4"),
    space6: parseLength(record.space6, "spacing.space6"),
    space8: parseLength(record.space8, "spacing.space8"),
  });
};

export const PRESS_PRIMITIVES: PressPrimitiveSet = Object.freeze({
  pages: Object.freeze({
    letter: Object.freeze({
      width: Object.freeze({ valuePt: 612 }),
      height: Object.freeze({ valuePt: 792 }),
    }),
    halfLetter: Object.freeze({
      width: Object.freeze({ valuePt: 396 }),
      height: Object.freeze({ valuePt: 612 }),
    }),
  }),
  spacing: Object.freeze({
    baseline: Object.freeze({ valuePt: 3 }),
    inset: Object.freeze({ valuePt: 36 }),
    gutter: Object.freeze({ valuePt: 9 }),
    space1: Object.freeze({ valuePt: 3 }),
    space2: Object.freeze({ valuePt: 6 }),
    space3: Object.freeze({ valuePt: 9 }),
    space4: Object.freeze({ valuePt: 12 }),
    space6: Object.freeze({ valuePt: 18 }),
    space8: Object.freeze({ valuePt: 24 }),
  }),
});

export function parsePressPrimitiveSet(input: unknown): PressPrimitiveSet {
  const record = isPlainRecord(input) ? input : fail("root");
  if (!hasExactKeys(record, ["pages", "spacing"])) fail("root");
  const pages = isPlainRecord(record.pages) ? record.pages : fail("pages");
  if (!hasExactKeys(pages, ["halfLetter", "letter"])) fail("pages");
  return Object.freeze({
    pages: Object.freeze({
      letter: parsePageSize(pages.letter, "pages.letter"),
      halfLetter: parsePageSize(pages.halfLetter, "pages.halfLetter"),
    }),
    spacing: parseSpacing(record.spacing),
  });
}

export function pointsToCssPixels(length: PressLength): number {
  return parseLength(length, "length").valuePt * 96 / 72;
}

const sourceForProjection = (source: PressPrimitiveSet | undefined): PressPrimitiveSet =>
  source === undefined ? PRESS_PRIMITIVES : parsePressPrimitiveSet(source);

const cssPixels = (length: PressLength): string => `${Math.round(pointsToCssPixels(length))}px`;
const pointValue = (length: PressLength): string => `${length.valuePt}pt`;

export function projectPressPrimitivesToCss(source?: PressPrimitiveSet): CssProjection {
  const primitives = sourceForProjection(source);
  const { pages, spacing } = primitives;
  const text = [
    ":root {",
    `  --press-page-letter-width: ${pointValue(pages.letter.width)};`,
    `  --press-page-letter-height: ${pointValue(pages.letter.height)};`,
    `  --press-page-half-letter-width: ${pointValue(pages.halfLetter.width)};`,
    `  --press-page-half-letter-height: ${pointValue(pages.halfLetter.height)};`,
    `  --print-baseline: ${cssPixels(spacing.baseline)};`,
    `  --print-inset: ${cssPixels(spacing.inset)};`,
    `  --print-gutter: ${cssPixels(spacing.gutter)};`,
    `  --print-space-1: ${cssPixels(spacing.space1)};`,
    `  --print-space-2: ${cssPixels(spacing.space2)};`,
    `  --print-space-3: ${cssPixels(spacing.space3)};`,
    `  --print-space-4: ${cssPixels(spacing.space4)};`,
    `  --print-space-6: ${cssPixels(spacing.space6)};`,
    `  --print-space-8: ${cssPixels(spacing.space8)};`,
    "}",
    "",
  ].join("\n");
  return { target: "css", text };
}

export function projectPressPrimitivesToTypst(source?: PressPrimitiveSet): TypstProjection {
  const primitives = sourceForProjection(source);
  const { pages, spacing } = primitives;
  const text = [
    `#let snc_page_letter_width = ${pointValue(pages.letter.width)}`,
    `#let snc_page_letter_height = ${pointValue(pages.letter.height)}`,
    `#let snc_page_half_letter_width = ${pointValue(pages.halfLetter.width)}`,
    `#let snc_page_half_letter_height = ${pointValue(pages.halfLetter.height)}`,
    `#let snc_print_baseline = ${pointValue(spacing.baseline)}`,
    `#let snc_print_inset = ${pointValue(spacing.inset)}`,
    `#let snc_print_gutter = ${pointValue(spacing.gutter)}`,
    `#let snc_print_space_1 = ${pointValue(spacing.space1)}`,
    `#let snc_print_space_2 = ${pointValue(spacing.space2)}`,
    `#let snc_print_space_3 = ${pointValue(spacing.space3)}`,
    `#let snc_print_space_4 = ${pointValue(spacing.space4)}`,
    `#let snc_print_space_6 = ${pointValue(spacing.space6)}`,
    `#let snc_print_space_8 = ${pointValue(spacing.space8)}`,
    "",
  ].join("\n");
  return { target: "typst", text };
}

export function projectPressPrimitivesToIdml(source?: PressPrimitiveSet): IdmlValueProjection {
  const primitives = sourceForProjection(source);
  const { pages, spacing } = primitives;
  return Object.freeze({
    target: "idml",
    pages: Object.freeze({
      letter: Object.freeze({
        widthPt: pages.letter.width.valuePt,
        heightPt: pages.letter.height.valuePt,
      }),
      halfLetter: Object.freeze({
        widthPt: pages.halfLetter.width.valuePt,
        heightPt: pages.halfLetter.height.valuePt,
      }),
    }),
    spacing: Object.freeze({
      baselinePt: spacing.baseline.valuePt,
      insetPt: spacing.inset.valuePt,
      gutterPt: spacing.gutter.valuePt,
      space1Pt: spacing.space1.valuePt,
      space2Pt: spacing.space2.valuePt,
      space3Pt: spacing.space3.valuePt,
      space4Pt: spacing.space4.valuePt,
      space6Pt: spacing.space6.valuePt,
      space8Pt: spacing.space8.valuePt,
    }),
  });
}
