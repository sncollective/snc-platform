import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { PhotoTreatmentJobResponse } from "@snc/shared";

import { TreatmentOutputInspector } from "../../../../src/components/photo-treatment/treatment-output-inspector.js";

const { mockFetchManifest } = vi.hoisted(() => ({
  mockFetchManifest: vi.fn(),
}));

vi.mock("../../../../src/lib/photo-treatment.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../../src/lib/photo-treatment.js")>();
  return {
    ...actual,
    fetchPhotoTreatmentManifest: mockFetchManifest,
  };
});

const CANONICAL_CREATOR_ID = "creator-uuid-1";
const JOB_ID = "33333333-3333-4333-8333-333333333333";

const completedJob: PhotoTreatmentJobResponse = {
  id: JOB_ID,
  creatorId: CANONICAL_CREATOR_ID,
  assetId: "11111111-1111-4111-8111-111111111111",
  sourceSha256: "a".repeat(64),
  paletteId: "22222222-2222-4222-8222-222222222222",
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
  resolvedMaskSource: "override",
  resolvedMediumEngine: "numpy",
  candidates: null,
  artifacts: [
    {
      kind: "subject_cutout",
      key: `creators/${CANONICAL_CREATOR_ID}/press/treated/${JOB_ID}/subject_cutout.png`,
      fileName: "subject_cutout.png",
      contentType: "image/png",
      sha256: "b".repeat(64),
      bytes: 24576,
      width: 2400,
      height: 1600,
    },
    {
      kind: "silhouette_halo",
      key: `creators/${CANONICAL_CREATOR_ID}/press/treated/${JOB_ID}/silhouette_halo.png`,
      fileName: "silhouette_halo.png",
      contentType: "image/png",
      sha256: "c".repeat(64),
      bytes: 12288,
      width: 2400,
      height: 1600,
    },
    {
      kind: "paper_box",
      key: `creators/${CANONICAL_CREATOR_ID}/press/treated/${JOB_ID}/paper_box.png`,
      fileName: "paper_box.png",
      contentType: "image/png",
      sha256: "d".repeat(64),
      bytes: 10240,
      width: 2400,
      height: 1600,
    },
    {
      kind: "active_mask",
      key: `creators/${CANONICAL_CREATOR_ID}/press/treated/${JOB_ID}/active_mask.png`,
      fileName: "active_mask.png",
      contentType: "image/png",
      sha256: "e".repeat(64),
      bytes: 8192,
      width: 2400,
      height: 1600,
    },
    {
      kind: "cutout_svg",
      key: `creators/${CANONICAL_CREATOR_ID}/press/vectors/${JOB_ID}/cutpath.svg`,
      fileName: "cutpath.svg",
      contentType: "image/svg+xml",
      sha256: "f".repeat(64),
      bytes: 2048,
    },
    {
      kind: "manifest",
      key: `creators/${CANONICAL_CREATOR_ID}/press/treated/${JOB_ID}/manifest.json`,
      fileName: "manifest.json",
      contentType: "application/json",
      sha256: "0".repeat(64),
      bytes: 1024,
    },
  ],
  errorCode: null,
  errorMessage: null,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
  completedAt: "2026-12-01T00:01:00.000Z",
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("TreatmentOutputInspector", () => {
  it("renders composable raster layers, strictly attachment-only SVG download links with zero inline SVG, and explicit press attach for owned press keys only", async () => {
    const user = userEvent.setup();
    const onAttachToPress = vi.fn();

    const { container } = render(
      <TreatmentOutputInspector
        canonicalCreatorId={CANONICAL_CREATOR_ID}
        jobs={[completedJob]}
        selectedJobId={JOB_ID}
        onSelectJobId={vi.fn()}
        onAttachToPress={onAttachToPress}
      />,
    );

    // Raster previews include subject_cutout, silhouette_halo, paper_box, active_mask
    const layerList = screen.getByRole("list", { name: "Composable raster layers" });
    expect(within(layerList).getAllByRole("img")).toHaveLength(4);
    // Attach button shown for subject_cutout, silhouette_halo, paper_box — NOT active_mask
    const attachButtons = within(layerList).getAllByRole("button", { name: "Attach to press kit…" });
    expect(attachButtons).toHaveLength(3);

    // SVG is rendered strictly as a download link — zero inline <svg> and zero <img src*=".svg">
    expect(container.querySelector("svg")).toBeNull();
    const allImages = container.querySelectorAll("img");
    for (const img of allImages) {
      expect(img.getAttribute("src") ?? "").not.toMatch(/\.svg($|\?)/i);
    }
    const svgLink = screen.getByRole("link", { name: "Download SVG" });
    expect(svgLink).toHaveAttribute(
      "href",
      `/api/creators/${CANONICAL_CREATOR_ID}/photo-treatments/jobs/${JOB_ID}/artifacts/4`,
    );
    expect(svgLink).toHaveAttribute("download", "cutpath.svg");

    // Explicit slot selection + attach callback
    await user.selectOptions(screen.getByLabelText("Attach target slot:"), "about");
    await user.click(attachButtons[0]!);
    expect(onAttachToPress).toHaveBeenCalledWith(
      `creators/${CANONICAL_CREATOR_ID}/press/treated/${JOB_ID}/subject_cutout.png`,
      "about",
    );
  });

  it("hides attach controls when canonicalCreatorId does not own the artifact key", () => {
    render(
      <TreatmentOutputInspector
        canonicalCreatorId="different-creator-or-handle"
        jobs={[completedJob]}
        selectedJobId={JOB_ID}
        onSelectJobId={vi.fn()}
        onAttachToPress={vi.fn()}
      />,
    );

    expect(screen.queryByRole("button", { name: "Attach to press kit…" })).not.toBeInTheDocument();
  });

  it("fetches and displays manifest JSON details on request and shows actionable diagnostics on failed jobs", async () => {
    const user = userEvent.setup();
    mockFetchManifest.mockResolvedValueOnce({
      schema: "snc.photo-treatment-artifact/v1",
      source_sha256: "a".repeat(64),
      effective_seed: `v1|1|${"a".repeat(64)}|riso-poster-scissor-print-promo-hero`,
      resolved_cut_profile: "stage",
      resolved_mask_source: "override",
      resolved_medium_engine: "numpy",
      resolvedMatteColor: "#E8D7C7",
      trimBox: [0, 0, 2400, 1600],
      recipe: {
        schema: "snc.look-recipe/v1",
        recipe_id: "riso-poster-scissor-print-promo-hero",
      },
      artifacts: [],
    });

    const failedJob: PhotoTreatmentJobResponse = {
      ...completedJob,
      id: "99999999-9999-4999-8999-999999999999",
      status: "failed",
      artifacts: [],
      errorCode: "MASK_NEAR_EMPTY",
      errorMessage: "Mask area below threshold",
      completedAt: null,
    };

    const onSelectJobId = vi.fn();
    const { rerender } = render(
      <TreatmentOutputInspector
        canonicalCreatorId={CANONICAL_CREATOR_ID}
        jobs={[completedJob, failedJob]}
        selectedJobId={JOB_ID}
        onSelectJobId={onSelectJobId}
        onAttachToPress={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Inspect manifest.json" }));
    expect(mockFetchManifest).toHaveBeenCalledWith(CANONICAL_CREATOR_ID, JOB_ID, 5);
    expect(await screen.findByText(/snc\.photo-treatment-artifact\/v1/)).toBeVisible();
    expect(screen.getByText(/Matte: #E8D7C7/)).toBeVisible();

    rerender(
      <TreatmentOutputInspector
        canonicalCreatorId={CANONICAL_CREATOR_ID}
        jobs={[completedJob, failedJob]}
        selectedJobId={failedJob.id}
        onSelectJobId={onSelectJobId}
        onAttachToPress={vi.fn()}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(/less than 1% of the image/i);
  });
});
