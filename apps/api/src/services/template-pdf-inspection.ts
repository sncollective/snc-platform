import { PDFDocument } from "pdf-lib";

import { err, ok } from "@snc/shared";
import type { Result, TemplatePdfGeometry, TemplateRect } from "@snc/shared";

import { TemplateArtifactError } from "./template-artifact-error.js";

const failure = (reason: "LIMIT_EXCEEDED" | "PDF_INSPECTION_FAILED", message: string): Result<never, TemplateArtifactError> =>
  err(new TemplateArtifactError(reason, message));

const isPositiveInteger = (value: number): boolean =>
  Number.isSafeInteger(value) && value > 0;

const toRect = (box: unknown): TemplateRect | null => {
  if (typeof box !== "object" || box === null) return null;
  const candidate = box as Record<string, unknown>;
  const { x, y, width, height } = candidate;
  if (
    typeof x !== "number" ||
    typeof y !== "number" ||
    typeof width !== "number" ||
    typeof height !== "number" ||
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width < 0 ||
    height < 0
  ) {
    return null;
  }
  return { x, y, width, height };
};

const normalizeRotation = (angle: unknown): number | null => {
  if (typeof angle !== "number" || !Number.isFinite(angle) || !Number.isInteger(angle) || angle % 90 !== 0) {
    return null;
  }
  return ((angle % 360) + 360) % 360;
};

/**
 * Inspect the page geometry of a generated PDF.
 *
 * The byte and page checks are parser-entry acceptance bounds, not hard
 * resource-containment limits for an earlier producer or the in-process parser.
 */
export const inspectTemplatePdf = async (
  bytes: Uint8Array,
  limits: { maxOutputBytes: number; maxPdfPages: number },
): Promise<Result<TemplatePdfGeometry, TemplateArtifactError>> => {
  if (
    !Number.isSafeInteger(limits.maxOutputBytes) ||
    limits.maxOutputBytes <= 0 ||
    !Number.isSafeInteger(limits.maxPdfPages) ||
    limits.maxPdfPages <= 0
  ) {
    return failure("LIMIT_EXCEEDED", "PDF inspection limits are invalid");
  }

  // Check the caller's view before making any copy or entering pdf-lib.
  if (!(bytes instanceof Uint8Array) || bytes.byteLength === 0 || bytes.byteLength > limits.maxOutputBytes) {
    return failure("LIMIT_EXCEEDED", "PDF output exceeds the inspection byte limit");
  }

  let document: PDFDocument;
  try {
    document = await PDFDocument.load(bytes, {
      ignoreEncryption: false,
      throwOnInvalidObject: true,
      updateMetadata: false,
    });
  } catch {
    return failure("PDF_INSPECTION_FAILED", "PDF output could not be inspected");
  }

  try {
    const pageCount = document.getPageCount();
    if (!Number.isSafeInteger(pageCount) || pageCount < 1) {
      return failure("LIMIT_EXCEEDED", "PDF output must contain at least one page");
    }
    if (pageCount > limits.maxPdfPages) {
      return failure("LIMIT_EXCEEDED", "PDF output exceeds the page limit");
    }

    const pages = document.getPages();
    if (pages.length !== pageCount) {
      return failure("PDF_INSPECTION_FAILED", "PDF page count is inconsistent");
    }

    const geometryPages = pages.map((page, index) => {
      const mediaBox = toRect(page.getMediaBox());
      const cropBox = toRect(page.getCropBox());
      const rotationDegrees = normalizeRotation(page.getRotation().angle);
      if (mediaBox === null || cropBox === null || rotationDegrees === null) {
        throw new Error("Invalid PDF page geometry");
      }
      return { index, mediaBox, cropBox, rotationDegrees };
    });

    return ok({ pageCount, pages: geometryPages });
  } catch {
    return failure("PDF_INSPECTION_FAILED", "PDF page geometry is invalid");
  }
};
