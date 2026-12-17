import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { ContentAsset, PhotoMaskStateResponse } from "@snc/shared";

import { SubjectPickerDialog } from "../../../../src/components/photo-treatment/subject-picker-dialog.js";
import {
  clientPointerToWorkingFrame,
  deriveBrowserWorkingFrame,
  workingBoxToPercentRect,
} from "../../../../src/lib/photo-treatment.js";

const CREATOR_ID = "creator-uuid-1";
const ASSET_ID = "11111111-1111-4111-8111-111111111111";

const asset: ContentAsset = {
  id: ASSET_ID,
  creatorId: CREATOR_ID,
  blobSha256: "a".repeat(64),
  sharing: "private",
  originalFilename: "stage-4000x3000.jpg",
  createdAt: "2026-12-01T00:00:00.000Z",
  storageKey: `library/aa/${"a".repeat(64)}.jpg`,
  mimeType: "image/jpeg",
  size: 512000,
  width: 4000,
  height: 3000,
  canUse: true,
  useStatus: "own",
};

const populatedMaskState: PhotoMaskStateResponse = {
  override: {
    id: "44444444-4444-4444-8444-444444444444",
    maskKey: `creators/${CREATOR_ID}/press/masks/${ASSET_ID}.png`,
    maskSha256: "b".repeat(64),
    origin: "prompts",
    prompts: null,
    updatedAt: "2026-12-01T00:00:00.000Z",
  },
  segmentation: null,
  workingFrame: { width: 1800, height: 1350 },
  candidates: [
    { id: "cand-1", label: "person", score: 0.96, bbox_xyxy: [90, 135, 720, 1215], default_selected: true },
    { id: "cand-2", label: "guitar", score: 0.88, bbox_xyxy: [720, 405, 1080, 1080], default_selected: false },
    { id: "cand-3", label: "drums", score: 0.82, bbox_xyxy: [1080, 540, 1620, 1215], default_selected: false },
    { id: "cand-4", label: "cat", score: 0.77, bbox_xyxy: [180, 945, 360, 1215], default_selected: false },
  ],
};

describe("working-frame coordinate helpers", () => {
  it("scales high-resolution source dimensions (>1800px) to the worker's 1800px working frame", () => {
    const frame = deriveBrowserWorkingFrame(4000, 3000);
    expect(frame).toEqual({ width: 1800, height: 1350 });

    const rect = workingBoxToPercentRect([180, 135, 900, 675], frame!);
    expect(rect).toEqual({
      leftPct: 10,
      topPct: 10,
      widthPct: 40,
      heightPct: 40,
    });

    const point = clientPointerToWorkingFrame(0.5, 0.25, frame!);
    expect(point).toEqual([900, 337.5]);
  });

  it("preserves images already smaller than 1800px without upscaling", () => {
    expect(deriveBrowserWorkingFrame(1200, 800)).toEqual({ width: 1200, height: 800 });
    expect(deriveBrowserWorkingFrame(0, 800)).toBeNull();
  });
});

describe("SubjectPickerDialog", () => {
  it("dispatches Detect subjects with includeInstruments toggle and renders empty state after detection", async () => {
    const user = userEvent.setup();
    const onDetectCandidates = vi.fn().mockResolvedValue(undefined);

    render(
      <SubjectPickerDialog
        canonicalCreatorId={CREATOR_ID}
        asset={asset}
        maskState={{ override: null, segmentation: null, candidates: [], workingFrame: null }}
        isDetecting={false}
        isApplyingPrompts={false}
        isUploadingMask={false}
        statusMessage=""
        errorMessage=""
        hasDetectedOnce={true}
        onDetectCandidates={onDetectCandidates}
        onApplyPrompts={vi.fn()}
        onUploadMask={vi.fn()}
        onResetOverride={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText(/No subjects detected in this photo/i)).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Detect subjects" }));
    expect(onDetectCandidates).toHaveBeenCalledWith(true);

    await user.click(screen.getByLabelText("Include instruments & props"));
    await user.click(screen.getByRole("button", { name: "Detect subjects" }));
    expect(onDetectCandidates).toHaveBeenLastCalledWith(false);
  });

  it("toggles detected candidates, enforces >= 1 include box or positive point, places +/- points, and dispatches working-frame prompts", async () => {
    const user = userEvent.setup();
    const onApplyPrompts = vi.fn().mockResolvedValue(undefined);

    render(
      <SubjectPickerDialog
        canonicalCreatorId={CREATOR_ID}
        asset={asset}
        maskState={populatedMaskState}
        isDetecting={false}
        isApplyingPrompts={false}
        isUploadingMask={false}
        statusMessage=""
        errorMessage=""
        hasDetectedOnce={true}
        onDetectCandidates={vi.fn()}
        onApplyPrompts={onApplyPrompts}
        onUploadMask={vi.fn()}
        onResetOverride={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    // Unchecking the sole default-selected candidate disables Apply cutout
    const personCheckbox = screen.getByRole("checkbox", { name: /person/i });
    expect(personCheckbox).toBeChecked();
    await user.click(personCheckbox);
    expect(screen.getByRole("button", { name: "Apply cutout" })).toBeDisabled();

    // Re-include person + guitar
    await user.click(personCheckbox);
    await user.click(screen.getByRole("checkbox", { name: /guitar/i }));
    expect(screen.getByRole("button", { name: "Apply cutout" })).toBeEnabled();

    // Place a positive point and a negative point on the 900x675 rendered canvas (0.5 scale of 1800x1350)
    const canvas = screen.getByTestId("subject-picker-canvas");
    vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      width: 900,
      height: 675,
      right: 900,
      bottom: 675,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    await user.click(screen.getByRole("button", { name: "Include (+) point" }));
    fireEvent.click(canvas, { clientX: 450, clientY: 337.5 });

    await user.click(screen.getByRole("button", { name: "Exclude (−) point" }));
    fireEvent.click(canvas, { clientX: 225, clientY: 168.75 });

    await user.click(screen.getByRole("button", { name: "Apply cutout" }));
    expect(onApplyPrompts).toHaveBeenCalledWith({
      include_boxes: [
        [90, 135, 720, 1215],
        [720, 405, 1080, 1080],
      ],
      exclude_boxes: [],
      positive_points: [[900, 675]],
      negative_points: [[450, 337.5]],
    });
  });

  it("exposes active_mask.png download link, validates and uploads edited PNG masks, and resets overrides", async () => {
    const user = userEvent.setup({ applyAccept: false });
    const onUploadMask = vi.fn().mockResolvedValue(undefined);
    const onResetOverride = vi.fn().mockResolvedValue(undefined);

    render(
      <SubjectPickerDialog
        canonicalCreatorId={CREATOR_ID}
        asset={asset}
        maskState={populatedMaskState}
        isDetecting={false}
        isApplyingPrompts={false}
        isUploadingMask={false}
        statusMessage=""
        errorMessage=""
        hasDetectedOnce={true}
        onDetectCandidates={vi.fn()}
        onApplyPrompts={vi.fn()}
        onUploadMask={onUploadMask}
        onResetOverride={onResetOverride}
        onClose={vi.fn()}
      />,
    );

    const downloadLink = screen.getByRole("link", { name: "Download active_mask.png" });
    expect(downloadLink).toHaveAttribute(
      "href",
      expect.stringContaining(`/api/creators/${CREATOR_ID}/photo-treatments/assets/${ASSET_ID}/mask/download`),
    );
    expect(downloadLink).toHaveAttribute("download", "active_mask.png");

    // Non-PNG upload rejected client-side
    const input = screen.getByLabelText(/Upload edited mask/i);
    await user.upload(input, new File(["jpg"], "bad.jpg", { type: "image/jpeg" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/must be a PNG file/i);
    expect(onUploadMask).not.toHaveBeenCalled();

    // Valid PNG mask uploaded
    const validPng = new File(["png-bytes"], "edited_mask.png", { type: "image/png" });
    await user.upload(input, validPng);
    expect(onUploadMask).toHaveBeenCalledWith(validPng);

    // Override reset
    await user.click(screen.getByRole("button", { name: "Reset mask override" }));
    expect(onResetOverride).toHaveBeenCalledTimes(1);
  });
});
