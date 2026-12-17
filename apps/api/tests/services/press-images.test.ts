import { beforeEach, describe, expect, it, vi } from "vitest";

import { DraftPressConfigPatchSchema } from "@snc/shared";

const { mockCanUseAsset } = vi.hoisted(() => ({ mockCanUseAsset: vi.fn() }));

vi.mock("../../src/services/library.js", () => ({ canUseAsset: mockCanUseAsset }));

import { validateOwnedPressKeys } from "../../src/services/press-images.js";

describe("press image mutation admission", () => {
  beforeEach(() => {
    mockCanUseAsset.mockReset();
  });

  it.each([
    "creators/creator-1/press/vectors/job-1/cutpath.svg",
    "creators/creator-1/press/masks/asset-1.png",
    "creators/creator-1/press/treatments/job-1/active-mask.png",
    "creators/creator-1/press/treatments/job-1/ACTIVE-MASK.PNG",
    "creators/creator-1/press/treatments/job-1/manifest.json",
    "creators/creator-1/press//masks/asset-1.png",
    "creators/creator-1/press/./masks/asset-1.png",
  ])("rejects non-display press artifact %s without consulting the library", async (key) => {
    const patch = DraftPressConfigPatchSchema.parse({ banner: { key, alt: "Unsafe artifact" } });

    await expect(validateOwnedPressKeys(patch, { creatorId: "creator-1", isAdmin: true }))
      .rejects.toMatchObject({ code: "VALIDATION_ERROR", statusCode: 400 });
    expect(mockCanUseAsset).not.toHaveBeenCalled();
  });

  it("continues to admit a creator-owned display raster", async () => {
    const patch = DraftPressConfigPatchSchema.parse({
      banner: { key: "creators/creator-1/press/treatments/job-1/subject-cutout.png", alt: "Cutout" },
    });

    await expect(validateOwnedPressKeys(patch, { creatorId: "creator-1", isAdmin: false }))
      .resolves.toBeUndefined();
  });
});
