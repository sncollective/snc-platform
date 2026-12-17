import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PressImagePicker } from "../../../../src/components/press/press-image-picker.js";

const { mockFetchImages, mockUploadImage, mockFetchTreatmentJobs } = vi.hoisted(() => ({
  mockFetchImages: vi.fn(),
  mockUploadImage: vi.fn(),
  mockFetchTreatmentJobs: vi.fn(),
}));

vi.mock("../../../../src/lib/content-library.js", () => ({
  fetchContentLibraryImages: mockFetchImages,
  uploadContentLibraryImage: mockUploadImage,
  contentLibraryThumbnailUrl: (key: string) => `/raw/${key}`,
}));

vi.mock("../../../../src/lib/photo-treatment.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../../src/lib/photo-treatment.js")>();
  return {
    ...actual,
    fetchPhotoTreatmentJobs: mockFetchTreatmentJobs,
  };
});

vi.mock("../../../../src/components/press/press-crop-editor.js", () => ({
  PressCropEditor: ({ slot, onApply, onCancel }: {
    slot: string;
    onApply: (crop: { x: number; y: number; width: number; height: number }) => void;
    onCancel: () => void;
  }) => (
    <div role="dialog" aria-label={`${slot} crop mock`}>
      <button type="button" onClick={() => onApply({ x: 0.1, y: 0.2, width: 0.8, height: 0.6 })}>Confirm crop</button>
      <button type="button" onClick={onCancel}>Cancel crop</button>
    </div>
  ),
}));

const asset = (overrides: Record<string, unknown> = {}) => ({
  id: "00000000-0000-4000-a000-000000000001",
  creatorId: "creator-1",
  blobSha256: "a".repeat(64),
  sharing: "private",
  originalFilename: "own.jpg",
  createdAt: "2026-08-08T00:00:00.000Z",
  storageKey: `library/aa/${"a".repeat(64)}.jpg`,
  mimeType: "image/jpeg",
  size: 100,
  width: 1600,
  height: 1200,
  canUse: true,
  useStatus: "own",
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
  mockFetchImages.mockResolvedValue({ items: [asset()], nextCursor: null });
  mockFetchTreatmentJobs.mockResolvedValue([]);
});

describe("PressImagePicker", () => {
  it("selects an own asset, requires alt, and applies per-reference credit and crop", async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();
    render(
      <PressImagePicker creatorId="creator-1" slot="gallery" onApply={onApply} onCancel={vi.fn()} />,
    );

    await user.click(await screen.findByRole("button", { name: "Use own.jpg" }));
    expect(screen.getByRole("dialog", { name: "gallery crop mock" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Confirm crop" }));
    await user.click(screen.getByRole("button", { name: "Apply image" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Alternative text is required");

    await user.type(screen.getByLabelText(/Alternative text/), "  Live at the venue  ");
    await user.type(screen.getByLabelText("Photo credit (optional)"), "  Alex Photo  ");
    await user.click(screen.getByRole("button", { name: "Apply image" }));

    expect(onApply).toHaveBeenCalledWith({
      key: `library/aa/${"a".repeat(64)}.jpg`,
      alt: "Live at the venue",
      credit: "Alex Photo",
      crop: { x: 0.1, y: 0.2, width: 0.8, height: 0.6 },
    });
  });

  it("shows shared use status and disables requestable assets without grants", async () => {
    const user = userEvent.setup();
    mockFetchImages.mockResolvedValue({
      items: [
        asset({
          id: "00000000-0000-4000-a000-000000000002",
          creatorId: "creator-2",
          originalFilename: "open.jpg",
          sharing: "open",
          useStatus: "open",
        }),
        asset({
          id: "00000000-0000-4000-a000-000000000003",
          creatorId: "creator-3",
          originalFilename: "granted.jpg",
          sharing: "requestable",
          useStatus: "granted",
        }),
        asset({
          id: "00000000-0000-4000-a000-000000000004",
          creatorId: "creator-4",
          originalFilename: "requestable.jpg",
          sharing: "requestable",
          canUse: false,
          useStatus: "requestable-needs-grant",
        }),
      ],
      nextCursor: null,
    });
    render(
      <PressImagePicker creatorId="creator-1" slot="banner" onApply={vi.fn()} onCancel={vi.fn()} />,
    );

    await user.click(await screen.findByRole("tab", { name: "Shared pool" }));
    expect(screen.getByRole("button", { name: "Use open.jpg" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Use granted.jpg" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Cannot use requestable.jpg" })).toBeDisabled();
    expect(screen.getByText("Access requests are not available yet.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Request access in library" })).not.toBeInTheDocument();
  });

  it("places foreign admin-visible assets in the shared pool", async () => {
    const user = userEvent.setup();
    mockFetchImages.mockResolvedValue({
      items: [
        asset(),
        asset({
          id: "00000000-0000-4000-a000-000000000006",
          creatorId: "creator-2",
          originalFilename: "admin-visible.jpg",
          useStatus: "admin",
        }),
      ],
      nextCursor: null,
    });
    render(
      <PressImagePicker creatorId="creator-1" slot="gallery" onApply={vi.fn()} onCancel={vi.fn()} />,
    );

    expect(await screen.findByRole("button", { name: "Use own.jpg" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Use admin-visible.jpg" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Shared pool" }));
    expect(screen.getByRole("button", { name: "Use admin-visible.jpg" })).toBeEnabled();
  });

  it("uploads to the library and uses the returned storage key", async () => {
    const user = userEvent.setup();
    const uploaded = asset({
      storageKey: `library/bb/${"b".repeat(64)}.png`,
      originalFilename: "new.png",
      mimeType: "image/png",
      deduped: false,
    });
    mockUploadImage.mockResolvedValue(uploaded);
    const onApply = vi.fn();
    render(
      <PressImagePicker creatorId="creator-1" slot="cover" onApply={onApply} onCancel={vi.fn()} />,
    );

    await user.upload(screen.getByLabelText("Upload new image"), new File(["bytes"], "new.png", { type: "image/png" }));
    await user.click(await screen.findByRole("button", { name: "Confirm crop" }));
    await user.type(screen.getByLabelText(/Alternative text/), "Cover art");
    await user.click(screen.getByRole("button", { name: "Apply image" }));

    expect(mockUploadImage).toHaveBeenCalledWith("creator-1", expect.objectContaining({ name: "new.png" }));
    expect(onApply.mock.calls[0]![0].key).toBe(`library/bb/${"b".repeat(64)}.png`);
    expect(onApply.mock.calls[0]![0].key).not.toContain("/press/");
  });

  it("recovers from load errors and paginates without duplicating assets", async () => {
    const user = userEvent.setup();
    mockFetchImages
      .mockRejectedValueOnce(new Error("Library offline"))
      .mockResolvedValueOnce({ items: [asset()], nextCursor: "cursor-2" })
      .mockResolvedValueOnce({
        items: [asset(), asset({
          id: "00000000-0000-4000-a000-000000000005",
          originalFilename: "second.jpg",
        })],
        nextCursor: null,
      });
    render(
      <PressImagePicker creatorId="creator-1" slot="about" onApply={vi.fn()} onCancel={vi.fn()} />,
    );

    expect(await screen.findByRole("alert")).toHaveTextContent("Library offline");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: "Use own.jpg" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Load more" }));
    expect(await screen.findByRole("button", { name: "Use second.jpg" })).toBeVisible();
    expect(screen.getAllByRole("button", { name: "Use own.jpg" })).toHaveLength(1);
    expect(mockFetchImages).toHaveBeenLastCalledWith("creator-1", "cursor-2", undefined);
  });

  it("lists attachable creator-owned treated outputs on the Treated tab and routes selection through crop and alt", async () => {
    const user = userEvent.setup();
    const treatedKey = "creators/creator-1/press/treated/job-1/subject_cutout.png";
    mockFetchTreatmentJobs.mockResolvedValueOnce([
      {
        id: "33333333-3333-4333-8333-333333333333",
        creatorId: "creator-1",
        assetId: "00000000-0000-4000-a000-000000000001",
        sourceSha256: "a".repeat(64),
        paletteId: null,
        segmentationId: null,
        maskOverrideId: null,
        op: "treat",
        status: "completed",
        requestPayload: {},
        resolvedCutProfile: "stage",
        resolvedMaskSource: "rembg",
        resolvedMediumEngine: "numpy",
        candidates: null,
        artifacts: [
          {
            kind: "subject_cutout",
            key: treatedKey,
            fileName: "riso-cutout.png",
            contentType: "image/png",
            sha256: "b".repeat(64),
            bytes: 12000,
            width: 1800,
            height: 1200,
          },
          {
            kind: "active_mask",
            key: "creators/creator-1/press/treated/job-1/active_mask.png",
            fileName: "active_mask.png",
            contentType: "image/png",
            sha256: "c".repeat(64),
            bytes: 4000,
          },
          {
            kind: "cutout_svg",
            key: "creators/creator-1/press/vectors/job-1/cutpath.svg",
            fileName: "cutpath.svg",
            contentType: "image/svg+xml",
            sha256: "d".repeat(64),
            bytes: 1200,
          },
          {
            kind: "subject_cutout",
            key: "creators/other-creator/press/treated/job-1/foreign.png",
            fileName: "foreign.png",
            contentType: "image/png",
            sha256: "e".repeat(64),
            bytes: 9000,
          },
        ],
        errorCode: null,
        errorMessage: null,
        createdAt: "2026-08-08T00:00:00.000Z",
        updatedAt: "2026-08-08T00:00:00.000Z",
        completedAt: "2026-08-08T00:01:00.000Z",
      },
    ]);

    const onApply = vi.fn();
    render(
      <PressImagePicker creatorId="creator-1" slot="banner" onApply={onApply} onCancel={vi.fn()} />,
    );

    await user.click(await screen.findByRole("tab", { name: "Treated" }));
    expect(mockFetchTreatmentJobs).toHaveBeenCalledWith(
      "creator-1",
      { status: "completed", op: "treat", limit: 24, offset: 0 },
      expect.any(AbortSignal),
    );

    expect(await screen.findByRole("button", { name: "Use riso-cutout.png" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Use active_mask.png" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Use cutpath.svg" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Use foreign.png" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Use riso-cutout.png" }));
    await user.click(screen.getByRole("button", { name: "Confirm crop" }));
    await user.type(screen.getByLabelText(/Alternative text/), "Riso treated band hero");
    await user.click(screen.getByRole("button", { name: "Apply image" }));

    expect(onApply).toHaveBeenCalledWith({
      key: treatedKey,
      alt: "Riso treated band hero",
      credit: null,
      crop: { x: 0.1, y: 0.2, width: 0.8, height: 0.6 },
    });
  });

  it("opens directly at crop when initialKey is provided from Photo Studio", async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();
    const stagedKey = "creators/creator-1/press/treated/job-2/subject_cutout.png";

    render(
      <PressImagePicker
        creatorId="creator-1"
        slot="about"
        initialKey={stagedKey}
        onApply={onApply}
        onCancel={vi.fn()}
      />,
    );

    expect(screen.getByRole("dialog", { name: "about crop mock" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Confirm crop" }));
    await user.type(screen.getByLabelText(/Alternative text/), "Staged cutout photo");
    await user.click(screen.getByRole("button", { name: "Apply image" }));

    expect(onApply).toHaveBeenCalledWith({
      key: stagedKey,
      alt: "Staged cutout photo",
      credit: null,
      crop: { x: 0.1, y: 0.2, width: 0.8, height: 0.6 },
    });
  });
});
