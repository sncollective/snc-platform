import { describe, expect, it } from "vitest";

import { extractWorkerWorkingFrame } from "../../src/jobs/handlers/photo-treatment.js";
import { resolvePhotoWorkingFrame } from "../../src/services/photo-treatment.js";

const sha = "a".repeat(64);
const emptyBytes = new Uint8Array([1, 2, 3]);

describe("extractWorkerWorkingFrame", () => {
  it("extracts post-EXIF working-frame dimensions from active_mask first and falls back to subject_cutout", () => {
    const fromActive = extractWorkerWorkingFrame({
      artifacts: [
        {
          declaration: {
            kind: "subject_cutout",
            rel_path: "artifacts/cutout.png",
            sha256: sha,
            bytes: 3,
            width: 1200,
            height: 800,
          },
          bytes: emptyBytes,
        },
        {
          declaration: {
            kind: "active_mask",
            rel_path: "artifacts/active-mask.png",
            sha256: sha,
            bytes: 3,
            width: 1800,
            height: 1200,
          },
          bytes: emptyBytes,
        },
      ],
    });
    expect(fromActive).toEqual({ width: 1800, height: 1200 });

    const fromCutout = extractWorkerWorkingFrame({
      artifacts: [
        {
          declaration: {
            kind: "subject_cutout",
            rel_path: "artifacts/cutout.png",
            sha256: sha,
            bytes: 3,
            width: 1440,
            height: 960,
          },
          bytes: emptyBytes,
        },
      ],
    });
    expect(fromCutout).toEqual({ width: 1440, height: 960 });
  });

  it("returns undefined when no raster artifact declares positive dimensions", () => {
    expect(extractWorkerWorkingFrame({ artifacts: [] })).toBeUndefined();
    expect(extractWorkerWorkingFrame({
      artifacts: [
        {
          declaration: {
            kind: "candidates",
            rel_path: "artifacts/candidates.json",
            sha256: sha,
            bytes: 2,
          },
          bytes: emptyBytes,
        },
      ],
    })).toBeUndefined();
  });
});

describe("resolvePhotoWorkingFrame", () => {
  it("prefers a valid persisted worker workingFrame over source blob dimensions", () => {
    expect(resolvePhotoWorkingFrame(
      { workingFrame: { width: 1350, height: 1800 } },
      { width: 4000, height: 3000 },
    )).toEqual({ width: 1350, height: 1800 });
  });

  it("falls back to scaled source blob dimensions (max_px=1800) when no job frame exists or payload is invalid", () => {
    expect(resolvePhotoWorkingFrame(null, { width: 4000, height: 3000 })).toEqual({
      width: 1800,
      height: 1350,
    });
    expect(resolvePhotoWorkingFrame(
      { workingFrame: { width: -10, height: "bad" } },
      { width: 1200, height: 800 },
    )).toEqual({
      width: 1200,
      height: 800,
    });
  });

  it("returns null when neither a valid persisted frame nor positive source dimensions exist", () => {
    expect(resolvePhotoWorkingFrame(undefined, { width: null, height: null })).toBeNull();
    expect(resolvePhotoWorkingFrame({ workingFrame: { width: 0, height: 100 } }, { width: 0, height: 800 })).toBeNull();
  });
});
