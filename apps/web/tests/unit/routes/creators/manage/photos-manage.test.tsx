import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createRouterMock } from "../../../../helpers/router-mock.js";
import { extractRouteComponent } from "../../../../helpers/route-test-utils.js";

const { mockNavigate, mockUseSearch, mockUseParentLoaderData } = vi.hoisted(() => ({
  mockNavigate: vi.fn(),
  mockUseSearch: vi.fn(() => ({} as { assetId?: string })),
  mockUseParentLoaderData: vi.fn(() => ({
    creator: { id: "creator-uuid-42", displayName: "Animal Future", handle: "animal-future" },
    memberRole: "editor" as "owner" | "editor" | "viewer",
    isAdmin: false,
    userId: "user-1",
  })),
}));

vi.mock("@tanstack/react-router", () => {
  const base = createRouterMock({
    useNavigate: () => mockNavigate,
    getRouteApi: () => ({
      useLoaderData: mockUseParentLoaderData,
    }),
  });
  base.createFileRoute = () => (routeOptions: Record<string, unknown>) => ({
    ...routeOptions,
    useParams: () => ({ creatorId: "animal-future" }),
    useSearch: mockUseSearch,
  });
  return base;
});

vi.mock("../../../../../src/components/photo-treatment/photo-treatment-studio.js", () => ({
  PhotoTreatmentStudio: ({
    canonicalCreatorId,
    creatorName,
    canEdit,
    initialAssetId,
    onAttachToPress,
  }: {
    canonicalCreatorId: string;
    creatorName: string;
    canEdit: boolean;
    initialAssetId?: string;
    onAttachToPress: (key: string, slot: "banner" | "about" | "gallery") => void;
  }) => (
    <div>
      <span data-testid="studio-creator-id">{canonicalCreatorId}</span>
      <span data-testid="studio-creator-name">{creatorName}</span>
      <span data-testid="studio-can-edit">{String(canEdit)}</span>
      <span data-testid="studio-initial-asset">{initialAssetId ?? ""}</span>
      <button
        type="button"
        onClick={() => onAttachToPress("creators/creator-uuid-42/press/treated/job-1/subject_cutout.png", "gallery")}
      >
        Trigger attach
      </button>
    </div>
  ),
}));

const ManagePhotosPage = extractRouteComponent(
  () => import("../../../../../src/routes/creators/$creatorId/manage/photos.js"),
);

beforeEach(() => {
  vi.clearAllMocks();
  mockUseSearch.mockReturnValue({});
  mockUseParentLoaderData.mockReturnValue({
    creator: { id: "creator-uuid-42", displayName: "Animal Future", handle: "animal-future" },
    memberRole: "editor",
    isAdmin: false,
    userId: "user-1",
  });
});

describe("ManagePhotosPage route", () => {
  it("passes canonical creator.id (not handle) into PhotoTreatmentStudio and navigates explicit press attach with handle slug", async () => {
    const user = userEvent.setup();
    mockUseSearch.mockReturnValue({ assetId: "11111111-1111-4111-8111-111111111111" });
    render(<ManagePhotosPage />);

    expect(screen.getByTestId("studio-creator-id")).toHaveTextContent("creator-uuid-42");
    expect(screen.getByTestId("studio-creator-name")).toHaveTextContent("Animal Future");
    expect(screen.getByTestId("studio-can-edit")).toHaveTextContent("true");
    expect(screen.getByTestId("studio-initial-asset")).toHaveTextContent("11111111-1111-4111-8111-111111111111");

    await user.click(screen.getByRole("button", { name: "Trigger attach" }));
    expect(mockNavigate).toHaveBeenCalledWith({
      to: "/creators/$creatorId/manage/press",
      params: { creatorId: "animal-future" },
      search: {
        attachKey: "creators/creator-uuid-42/press/treated/job-1/subject_cutout.png",
        attachSlot: "gallery",
      },
    });
  });

  it("denies canEdit for viewer role unless platform admin", () => {
    mockUseParentLoaderData.mockReturnValueOnce({
      creator: { id: "creator-uuid-42", displayName: "Animal Future", handle: "animal-future" },
      memberRole: "viewer",
      isAdmin: false,
      userId: "user-2",
    });

    const { rerender } = render(<ManagePhotosPage />);
    expect(screen.getByTestId("studio-can-edit")).toHaveTextContent("false");

    mockUseParentLoaderData.mockReturnValueOnce({
      creator: { id: "creator-uuid-42", displayName: "Animal Future", handle: "animal-future" },
      memberRole: "viewer",
      isAdmin: true,
      userId: "admin-1",
    });
    rerender(<ManagePhotosPage />);
    expect(screen.getByTestId("studio-can-edit")).toHaveTextContent("true");
  });
});
