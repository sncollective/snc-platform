import { describe, expect, it } from "vitest";
import { degrees, PDFDocument } from "pdf-lib";

import type { TemplateRect } from "@snc/shared";

import { inspectTemplatePdf } from "../../src/services/template-pdf-inspection.js";

type PageFixture = {
  readonly mediaBox: TemplateRect;
  readonly cropBox?: TemplateRect;
  readonly rotation: number;
};

const limits = { maxOutputBytes: 16 * 1024 * 1024, maxPdfPages: 100 };

const makePdf = async (fixtures: readonly PageFixture[]): Promise<Uint8Array> => {
  const document = await PDFDocument.create();
  for (const fixture of fixtures) {
    const page = document.addPage([fixture.mediaBox.width, fixture.mediaBox.height]);
    page.setMediaBox(
      fixture.mediaBox.x,
      fixture.mediaBox.y,
      fixture.mediaBox.width,
      fixture.mediaBox.height,
    );
    if (fixture.cropBox) {
      page.setCropBox(
        fixture.cropBox.x,
        fixture.cropBox.y,
        fixture.cropBox.width,
        fixture.cropBox.height,
      );
    }
    page.setRotation(degrees(fixture.rotation));
  }
  return new Uint8Array(await document.save({ useObjectStreams: false }));
};

const findLast = (bytes: Uint8Array, needle: Uint8Array): number => {
  for (let index = bytes.byteLength - needle.byteLength; index >= 0; index -= 1) {
    let matches = true;
    for (let offset = 0; offset < needle.byteLength; offset += 1) {
      if (bytes[index + offset] !== needle[offset]) {
        matches = false;
        break;
      }
    }
    if (matches) return index;
  }
  return -1;
};

/** Add an encryption entry to a generated document without a second parser. */
const markAsEncrypted = (bytes: Uint8Array): Uint8Array => {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder("latin1");
  const rootMarker = encoder.encode("/Root ");
  const infoMarker = encoder.encode("/Info");
  const rootStart = findLast(bytes, rootMarker);
  const infoStart = findLast(bytes, infoMarker);
  if (rootStart < 0 || infoStart <= rootStart) throw new Error("Generated fixture has no trailer root");

  const rootReference = decoder.decode(bytes.slice(rootStart + rootMarker.byteLength, infoStart)).trim();
  const replacement = encoder.encode(`/Root ${rootReference}\n/Encrypt ${rootReference}\n`);
  const result = new Uint8Array(bytes.byteLength - (infoStart - rootStart) + replacement.byteLength);
  result.set(bytes.slice(0, rootStart));
  result.set(replacement, rootStart);
  result.set(bytes.slice(infoStart), rootStart + replacement.byteLength);
  return result;
};

const replaceAscii = (bytes: Uint8Array, from: string, to: string): Uint8Array => {
  const encoder = new TextEncoder();
  const source = encoder.encode(from);
  const replacement = encoder.encode(to);
  if (source.byteLength !== replacement.byteLength) throw new Error("Fixture replacement changed byte length");
  const result = new Uint8Array(bytes);
  const offset = findLast(result, source);
  if (offset < 0) throw new Error(`Fixture does not contain ${from}`);
  result.set(replacement, offset);
  return result;
};

const reasonOf = (result: { readonly ok: boolean; readonly error?: { readonly reason: string } }): string | undefined =>
  result.ok ? undefined : result.error?.reason;

describe("inspectTemplatePdf", () => {
  it("reports actual media/crop boxes, origins, page indexes, and normalized rotations", async () => {
    const bytes = await makePdf([
      {
        mediaBox: { x: 12, y: 24, width: 612, height: 792 },
        cropBox: { x: 18, y: 30, width: 600, height: 780 },
        rotation: 0,
      },
      {
        mediaBox: { x: -10, y: 8, width: 396, height: 612 },
        cropBox: { x: -4, y: 14, width: 380, height: 590 },
        rotation: 90,
      },
      {
        mediaBox: { x: 2, y: -6, width: 500, height: 700 },
        cropBox: { x: 6, y: 0, width: 488, height: 688 },
        rotation: 180,
      },
      {
        mediaBox: { x: 0, y: 0, width: 300, height: 400 },
        cropBox: { x: 5, y: 7, width: 290, height: 380 },
        rotation: -90,
      },
    ]);

    const result = await inspectTemplatePdf(bytes, limits);

    expect(result).toEqual({
      ok: true,
      value: {
        pageCount: 4,
        pages: [
          {
            index: 0,
            mediaBox: { x: 12, y: 24, width: 612, height: 792 },
            cropBox: { x: 18, y: 30, width: 600, height: 780 },
            rotationDegrees: 0,
          },
          {
            index: 1,
            mediaBox: { x: -10, y: 8, width: 396, height: 612 },
            cropBox: { x: -4, y: 14, width: 380, height: 590 },
            rotationDegrees: 90,
          },
          {
            index: 2,
            mediaBox: { x: 2, y: -6, width: 500, height: 700 },
            cropBox: { x: 6, y: 0, width: 488, height: 688 },
            rotationDegrees: 180,
          },
          {
            index: 3,
            mediaBox: { x: 0, y: 0, width: 300, height: 400 },
            cropBox: { x: 5, y: 7, width: 290, height: 380 },
            rotationDegrees: 270,
          },
        ],
      },
    });
  });

  it("reports the effective media box when CropBox is not declared", async () => {
    const mediaBox = { x: 9, y: 11, width: 320, height: 480 };
    const bytes = await makePdf([{ mediaBox, rotation: 0 }]);

    const result = await inspectTemplatePdf(bytes, limits);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.pages[0]?.cropBox).toEqual(mediaBox);
  });

  it("rejects malformed and truncated bytes as PDF inspection failures", async () => {
    const malformed = await inspectTemplatePdf(new TextEncoder().encode("not a PDF"), limits);
    const valid = await makePdf([{ mediaBox: { x: 0, y: 0, width: 100, height: 100 }, rotation: 0 }]);
    const truncated = await inspectTemplatePdf(valid.slice(0, 24), limits);

    expect(reasonOf(malformed)).toBe("PDF_INSPECTION_FAILED");
    expect(reasonOf(truncated)).toBe("PDF_INSPECTION_FAILED");
  });

  it("rejects oversized bytes before entering the PDF parser", async () => {
    const bytes = await makePdf([{ mediaBox: { x: 0, y: 0, width: 100, height: 100 }, rotation: 0 }]);

    const result = await inspectTemplatePdf(bytes, { ...limits, maxOutputBytes: bytes.byteLength - 1 });

    expect(reasonOf(result)).toBe("LIMIT_EXCEEDED");
  });

  it("rejects page counts over the configured bound", async () => {
    const bytes = await makePdf([
      { mediaBox: { x: 0, y: 0, width: 100, height: 100 }, rotation: 0 },
      { mediaBox: { x: 0, y: 0, width: 100, height: 100 }, rotation: 0 },
    ]);

    const result = await inspectTemplatePdf(bytes, { ...limits, maxPdfPages: 1 });

    expect(reasonOf(result)).toBe("LIMIT_EXCEEDED");
  });

  it("rejects encrypted input without attempting to inspect it", async () => {
    const bytes = await makePdf([{ mediaBox: { x: 0, y: 0, width: 100, height: 100 }, rotation: 0 }]);

    const result = await inspectTemplatePdf(markAsEncrypted(bytes), limits);

    expect(reasonOf(result)).toBe("PDF_INSPECTION_FAILED");
    if (result.ok) return;
    expect(result.error.message).not.toContain("/Root");
  });

  it("rejects negative boxes and non-quarter-turn rotations", async () => {
    const negativeBox = await makePdf([{ mediaBox: { x: 0, y: 0, width: -1, height: 100 }, rotation: 0 }]);
    const invalidRotation = replaceAscii(
      await makePdf([{ mediaBox: { x: 0, y: 0, width: 100, height: 100 }, rotation: 90 }]),
      "/Rotate 90",
      "/Rotate 45",
    );

    const negativeResult = await inspectTemplatePdf(negativeBox, limits);
    const rotationResult = await inspectTemplatePdf(invalidRotation, limits);

    expect(reasonOf(negativeResult)).toBe("PDF_INSPECTION_FAILED");
    expect(reasonOf(rotationResult)).toBe("PDF_INSPECTION_FAILED");
  });
});
