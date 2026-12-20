import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { STARTER_BAND_PALETTE } from "@snc/shared";
import type { ContentAsset, CreatorBandPaletteResponse, PhotoMaskStateResponse, PhotoTreatmentJobResponse } from "@snc/shared";

import { PhotoTreatmentStudio } from "../../../../src/components/photo-treatment/photo-treatment-studio.js";
import { ApiServerError } from "../../../../src/lib/errors.js";

const {
  mockFetchImages,
  mockUploadImage,
  mockFetchPalettes,
  mockCreateStarterPalette,
  mockFetchMaskState,
  mockFetchJobs,
  mockDispatchTreatment,
  mockDispatchCandidates,
  mockDispatchPrompts,
  mockUploadMask,
  mockDeleteMask,
  mockUpdatePressConfig,
} = vi.hoisted(() => ({
  mockFetchImages: vi.fn(),
  mockUploadImage: vi.fn(),
  mockFetchPalettes: vi.fn(),
  mockCreateStarterPalette: vi.fn(),
  mockFetchMaskState: vi.fn(),
  mockFetchJobs: vi.fn(),
  mockDispatchTreatment: vi.fn(),
  mockDispatchCandidates: vi.fn(),
  mockDispatchPrompts: vi.fn(),
  mockUploadMask: vi.fn(),
  mockDeleteMask: vi.fn(),
  mockUpdatePressConfig: vi.fn(),
}));

vi.mock("../../../../src/lib/content-library.js", () => ({
  fetchContentLibraryImages: mockFetchImages,
  uploadContentLibraryImage: mockUploadImage,
  contentLibraryThumbnailUrl: (key: string) => `/thumb/${key}`,
}));

vi.mock("../../../../src/lib/press.js", () => ({
  updatePressConfig: mockUpdatePressConfig,
}));

vi.mock("../../../../src/lib/photo-treatment.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../../src/lib/photo-treatment.js")>();
  return {
    ...actual,
    fetchCreatorBandPalettes: mockFetchPalettes,
    createStarterBandPalette: mockCreateStarterPalette,
    fetchPhotoMaskState: mockFetchMaskState,
    fetchPhotoTreatmentJobs: mockFetchJobs,
    dispatchPhotoTreatmentJob: mockDispatchTreatment,
    dispatchPhotoCandidates: mockDispatchCandidates,
    dispatchPhotoPrompts: mockDispatchPrompts,
    uploadPhotoMaskOverride: mockUploadMask,
    deletePhotoMaskOverride: mockDeleteMask,
  };
});

const ASSET_ID = "11111111-1111-4111-8111-111111111111";
const PALETTE_ID = "22222222-2222-4222-8222-222222222222";
const JOB_ID = "33333333-3333-4333-8333-333333333333";
const OVERRIDE_ID = "44444444-4444-4444-8444-444444444444";
const CANONICAL_CREATOR_ID = "creator-uuid-1";

const makeAsset = (overrides: Partial<ContentAsset> = {}): ContentAsset => ({
  id: ASSET_ID,
  creatorId: CANONICAL_CREATOR_ID,
  blobSha256: "a".repeat(64),
  sharing: "private",
  originalFilename: "band-stage.jpg",
  createdAt: "2026-12-01T00:00:00.000Z",
  storageKey: `library/aa/${"a".repeat(64)}.jpg`,
  mimeType: "image/jpeg",
  size: 204800,
  width: 3000,
  height: 2000,
  canUse: true,
  useStatus: "own",
  ...overrides,
});

const makePalette = (): CreatorBandPaletteResponse => ({
  id: PALETTE_ID,
  creatorId: CANONICAL_CREATOR_ID,
  slug: STARTER_BAND_PALETTE.id,
  label: STARTER_BAND_PALETTE.label,
  palette: STARTER_BAND_PALETTE,
  isDefault: true,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
});

const emptyMaskState: PhotoMaskStateResponse = {
  override: null,
  segmentation: null,
  candidates: [],
  workingFrame: null,
};

const makeJob = (overrides: Partial<PhotoTreatmentJobResponse> = {}): PhotoTreatmentJobResponse => ({
  id: JOB_ID,
  creatorId: CANONICAL_CREATOR_ID,
  assetId: ASSET_ID,
  sourceSha256: "a".repeat(64),
  paletteId: PALETTE_ID,
  segmentationId: null,
  maskOverrideId: null,
  op: "treat",
  status: "completed",
  requestPayload: {
    recipe: {
      medium: "riso-poster",
      cut_mode: "scissor",
      tier: "print_promo_hero",
      recipe_id: "riso-poster-scissor-print-promo-hero",
    },
  },
  resolvedCutProfile: "stage",
  resolvedMaskSource: "rembg",
  resolvedMediumEngine: "numpy",
  candidates: null,
  artifacts: [
    {
      kind: "subject_cutout",
      key: `creators/${CANONICAL_CREATOR_ID}/press/treated/${JOB_ID}/subject_cutout.png`,
      fileName: "subject_cutout.png",
      contentType: "image/png",
      sha256: "b".repeat(64),
      bytes: 16384,
      width: 2400,
      height: 1600,
    },
  ],
  errorCode: null,
  errorMessage: null,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
  completedAt: "2026-12-01T00:01:00.000Z",
  ...overrides,
});

afterEach(() => {
  vi.useRealTimers();
});

beforeEach(() => {
  vi.clearAllMocks();
  mockFetchImages.mockResolvedValue({ items: [makeAsset()], nextCursor: null });
  mockFetchPalettes.mockResolvedValue([makePalette()]);
  mockCreateStarterPalette.mockResolvedValue(makePalette());
  mockFetchMaskState.mockResolvedValue(emptyMaskState);
  mockFetchJobs.mockResolvedValue([]);
  mockDispatchTreatment.mockResolvedValue(makeJob({ status: "queued", artifacts: [], completedAt: null }));
});

describe("PhotoTreatmentStudio", () => {
  it("denies mutation controls when canEdit is false (viewer role)", () => {
    render(
      <PhotoTreatmentStudio
        canonicalCreatorId={CANONICAL_CREATOR_ID}
        creatorName="Animal Future"
        canEdit={false}
        onAttachToPress={vi.fn()}
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent(/owner or editor permissions/i);
    expect(screen.queryByRole("button", { name: /Run treatment/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Adjust Cutout/i })).not.toBeInTheDocument();
    expect(mockFetchImages).not.toHaveBeenCalled();
  });

  it("bootstraps a default starter band palette when the creator has none", async () => {
    mockFetchPalettes.mockResolvedValueOnce([]);
    const user = userEvent.setup();
    render(
      <PhotoTreatmentStudio
        canonicalCreatorId={CANONICAL_CREATOR_ID}
        creatorName="Animal Future"
        canEdit={true}
        onAttachToPress={vi.fn()}
      />,
    );

    const createBtn = await screen.findByRole("button", { name: /Create starter palette/i });
    await user.click(createBtn);

    expect(mockCreateStarterPalette).toHaveBeenCalledWith(CANONICAL_CREATOR_ID);
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(/Created starter palette/i);
    });
  });

  it("enforces web_safe_fallback for web_responsive halftone mediums and dispatches once chosen without mutating press config", async () => {
    const user = userEvent.setup();
    render(
      <PhotoTreatmentStudio
        canonicalCreatorId={CANONICAL_CREATOR_ID}
        creatorName="Animal Future"
        canEdit={true}
        onAttachToPress={vi.fn()}
      />,
    );

    await screen.findByRole("button", { name: /Run photo treatment/i });
    await user.selectOptions(screen.getByLabelText("Surface tier"), "web_responsive");
    await user.click(screen.getByRole("button", { name: /Run photo treatment/i }));

    expect(screen.getByRole("alert")).toHaveTextContent(/continuous-tone web-safe fallback/i);
    expect(mockDispatchTreatment).not.toHaveBeenCalled();

    await user.selectOptions(screen.getByLabelText("Fallback medium"), "brand-photo");
    await user.click(screen.getByRole("button", { name: /Run photo treatment/i }));

    await waitFor(() => {
      expect(mockDispatchTreatment).toHaveBeenCalledWith(
        CANONICAL_CREATOR_ID,
        expect.objectContaining({
          assetId: ASSET_ID,
          paletteId: PALETTE_ID,
          recipe: expect.objectContaining({
            tier: "web_responsive",
            medium: "riso-poster",
            web_safe_fallback: { medium: "brand-photo", medium_color: "auto" },
          }),
        }),
      );
    });
    expect(mockUpdatePressConfig).not.toHaveBeenCalled();
  });

  it("reuses active maskOverrideId on treatment submission and refreshes mask state on stale 404 override", async () => {
    mockFetchMaskState
      .mockResolvedValueOnce({
        override: {
          id: OVERRIDE_ID,
          maskKey: `creators/${CANONICAL_CREATOR_ID}/press/masks/${ASSET_ID}.png`,
          maskSha256: "f".repeat(64),
          origin: "prompts",
          prompts: { include_boxes: [[10, 10, 200, 200]], exclude_boxes: [], positive_points: [], negative_points: [] },
          updatedAt: "2026-12-01T00:00:00.000Z",
        },
        segmentation: null,
        candidates: [],
        workingFrame: { width: 1800, height: 1200 },
      })
      .mockResolvedValueOnce(emptyMaskState);
    mockDispatchTreatment.mockRejectedValueOnce(
      new ApiServerError("Mask override not found", 404, "NOT_FOUND"),
    );

    const user = userEvent.setup();
    render(
      <PhotoTreatmentStudio
        canonicalCreatorId={CANONICAL_CREATOR_ID}
        creatorName="Animal Future"
        canEdit={true}
        onAttachToPress={vi.fn()}
      />,
    );

    expect(await screen.findByText(/Using your confirmed cutout mask/i)).toBeVisible();
    await user.click(screen.getByRole("button", { name: /Run photo treatment/i }));

    expect(mockDispatchTreatment).toHaveBeenCalledWith(
      CANONICAL_CREATOR_ID,
      expect.objectContaining({ maskOverrideId: OVERRIDE_ID }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(/Mask state has been refreshed/i);
    expect(mockFetchMaskState).toHaveBeenCalledTimes(2);
  });

  it("maps 503 worker-unavailable and 429 in-flight-limit errors into actionable messages", async () => {
    mockDispatchTreatment
      .mockRejectedValueOnce(new ApiServerError("Not configured", 503, "PHOTO_TREATMENT_NOT_CONFIGURED"))
      .mockRejectedValueOnce(new ApiServerError("Too many jobs", 429, "PHOTO_TREATMENT_IN_FLIGHT_LIMIT"));

    const user = userEvent.setup();
    render(
      <PhotoTreatmentStudio
        canonicalCreatorId={CANONICAL_CREATOR_ID}
        creatorName="Animal Future"
        canEdit={true}
        onAttachToPress={vi.fn()}
      />,
    );

    const submitBtn = await screen.findByRole("button", { name: /Run photo treatment/i });
    await user.click(submitBtn);
    expect(await screen.findByRole("alert")).toHaveTextContent(/worker is not configured or temporarily unavailable/i);

    await user.click(submitBtn);
    expect(await screen.findByRole("alert")).toHaveTextContent(/maximum 3 in flight/i);
  });

  it("polls single-list jobs every 4000ms while active, refreshes mask state on treat completion, and stops once idle", async () => {
    vi.useFakeTimers();
    const runningJob = makeJob({ status: "running", artifacts: [], completedAt: null });
    const completedJob = makeJob({ status: "completed" });
    const cachedMaskState: PhotoMaskStateResponse = {
      override: null,
      segmentation: {
        id: "55555555-5555-4555-8555-555555555555",
        modelProfile: "fast-union",
        segmentationProvider: "rembg",
        requestedCutProfile: "auto",
        resolvedCutProfile: "stage",
        activeMaskKey: "photo-cache/masks/cached.png",
        createdAt: "2026-12-01T00:01:00.000Z",
      },
      candidates: [],
      workingFrame: { width: 1800, height: 1200 },
    };

    mockFetchJobs
      .mockResolvedValueOnce([runningJob])
      .mockResolvedValueOnce([completedJob]);
    mockFetchMaskState
      .mockResolvedValueOnce(emptyMaskState)
      .mockResolvedValueOnce(cachedMaskState);

    render(
      <PhotoTreatmentStudio
        canonicalCreatorId={CANONICAL_CREATOR_ID}
        creatorName="Animal Future"
        canEdit={true}
        onAttachToPress={vi.fn()}
      />,
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(mockFetchJobs).toHaveBeenCalledTimes(1);
    expect(mockFetchMaskState).toHaveBeenCalledTimes(1);

    // Advance 4000ms: poll runs, sees treat job completed, refreshes mask state
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4000);
    });
    expect(mockFetchJobs).toHaveBeenCalledTimes(2);
    expect(mockFetchMaskState).toHaveBeenCalledTimes(2);
    expect(screen.getByText(/Active cutout: cached segmentation/i)).toBeVisible();

    // Advancing another 8000ms does not poll again now that no active jobs remain
    await act(async () => {
      await vi.advanceTimersByTimeAsync(8000);
    });
    expect(mockFetchJobs).toHaveBeenCalledTimes(2);
  });

  it("halts polling and surfaces an error banner when polling receives 401/403", async () => {
    vi.useFakeTimers();
    mockFetchJobs
      .mockResolvedValueOnce([makeJob({ status: "running", artifacts: [], completedAt: null })])
      .mockRejectedValueOnce(new ApiServerError("Session expired", 401, "UNAUTHORIZED"));

    render(
      <PhotoTreatmentStudio
        canonicalCreatorId={CANONICAL_CREATOR_ID}
        creatorName="Animal Future"
        canEdit={true}
        onAttachToPress={vi.fn()}
      />,
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4000);
    });

    expect(screen.getByRole("alert")).toHaveTextContent(/Session expired/i);
    expect(mockFetchJobs).toHaveBeenCalledTimes(2);

    // Further ticks must not continue hammering the endpoint after auth failure
    await act(async () => {
      await vi.advanceTimersByTimeAsync(12000);
    });
    expect(mockFetchJobs).toHaveBeenCalledTimes(2);
  });

  it("uses plain user-facing copy instead of internal engineering jargon", async () => {
    mockFetchPalettes.mockResolvedValueOnce([]);
    render(
      <PhotoTreatmentStudio
        canonicalCreatorId={CANONICAL_CREATOR_ID}
        creatorName="Animal Future"
        canEdit={true}
        onAttachToPress={vi.fn()}
      />,
    );

    await screen.findByRole("button", { name: /Create starter palette/i });
    const bodyText = document.body.textContent ?? "";
    expect(bodyText).not.toMatch(/W3C DTCG/i);
    expect(bodyText).not.toMatch(/Stage 1/i);
    expect(bodyText).not.toMatch(/fast-union/i);
    expect(bodyText).not.toMatch(/served strictly as an attachment download/i);
  });
});
