import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { createRouterMock } from "../../helpers/router-mock.js";
import { extractRouteComponent } from "../../helpers/route-test-utils.js";

// ── Hoisted Mocks ──

const {
  mockUseLoaderData,
  mockNavigate,
  mockCreateContent,
} = vi.hoisted(() => ({
  mockUseLoaderData: vi.fn(),
  mockNavigate: vi.fn(),
  mockCreateContent: vi.fn(),
}));

vi.mock("@tanstack/react-router", () =>
  createRouterMock({
    useNavigate: () => mockNavigate,
    getRouteApi: () => ({
      useLoaderData: mockUseLoaderData,
      useParams: () => ({}),
      useRouteContext: () => ({}),
    }),
  }),
);

vi.mock("../../../src/lib/content.js", () => ({
  createContent: mockCreateContent,
  deleteContent: vi.fn(),
}));

vi.mock("../../../src/components/content/content-management-list.js", () => ({
  ContentManagementList: ({
    creatorId,
    refreshKey,
  }: {
    creatorId: string;
    creatorSlug: string;
    refreshKey: number;
    onDeleted: () => void;
  }) => (
    <div
      data-testid="content-management-list"
      data-creator-id={creatorId}
      data-refresh-key={refreshKey}
    />
  ),
}));

// ── Component Under Test ──

const ManageContentPage = extractRouteComponent(
  () => import("../../../src/routes/creators/$creatorId/manage/content/index.js"),
);

// ── Lifecycle ──

beforeEach(() => {
  vi.clearAllMocks();
  mockUseLoaderData.mockReturnValue({
    creator: { id: "creator-uuid-123", displayName: "Test Creator", handle: "test-creator" },
    memberRole: "owner",
    isAdmin: false,
    userId: "user-1",
  });
});

// ── Tests ──

describe("ManageContentPage", () => {
  it("renders Content heading as a single level-1 heading", () => {
    render(<ManageContentPage />);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1, name: "Content" })).toBeInTheDocument();
  });

  it("renders ContentManagementList instead of DraftContentList and MyContentList", () => {
    render(<ManageContentPage />);
    expect(screen.getByTestId("content-management-list")).toBeInTheDocument();
  });

  it("shows Create New button initially", () => {
    render(<ManageContentPage />);
    expect(screen.getByRole("button", { name: "Create New" })).toBeInTheDocument();
  });

  it("shows type selector dropdown on Create New click", async () => {
    const user = userEvent.setup();
    render(<ManageContentPage />);
    await user.click(screen.getByRole("button", { name: "Create New" }));
    expect(await screen.findByRole("menuitem", { name: "Video" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Audio" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Written Post" })).toBeInTheDocument();
  });

  it("creates draft and navigates on type selection", async () => {
    mockCreateContent.mockResolvedValue({
      id: "new-draft-id",
      slug: "untitled-video",
    });

    const user = userEvent.setup();
    render(<ManageContentPage />);
    await user.click(screen.getByRole("button", { name: "Create New" }));
    const videoItem = await screen.findByRole("menuitem", { name: "Video" });
    await user.click(videoItem);

    await vi.waitFor(() => {
      expect(mockCreateContent).toHaveBeenCalledWith(
        expect.objectContaining({
          creatorId: "creator-uuid-123",
          type: "video",
          title: "Untitled Video",
        }),
      );
    });

    await vi.waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith(
        expect.objectContaining({
          to: "/creators/$creatorId/manage/content/$contentId",
          params: expect.objectContaining({
            creatorId: "test-creator",
            contentId: "untitled-video",
          }),
        }),
      );
    });
  });

  it("creates written post draft and navigates to the editor", async () => {
    mockCreateContent.mockResolvedValue({
      id: "new-written-id",
      slug: "untitled-written-post",
    });

    const user = userEvent.setup();
    render(<ManageContentPage />);
    await user.click(screen.getByRole("button", { name: "Create New" }));
    const writtenItem = await screen.findByRole("menuitem", { name: "Written Post" });
    await user.click(writtenItem);

    await vi.waitFor(() => {
      expect(mockCreateContent).toHaveBeenCalledWith(
        expect.objectContaining({
          creatorId: "creator-uuid-123",
          type: "written",
          title: "Untitled Written Post",
        }),
      );
    });

    await vi.waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith(
        expect.objectContaining({
          to: "/creators/$creatorId/manage/content/$contentId",
          params: expect.objectContaining({
            creatorId: "test-creator",
            contentId: "untitled-written-post",
          }),
        }),
      );
    });
  });

  it("surfaces API errors visibly when draft creation fails", async () => {
    mockCreateContent.mockRejectedValue(new Error("Body is required for written content"));

    const user = userEvent.setup();
    render(<ManageContentPage />);
    await user.click(screen.getByRole("button", { name: "Create New" }));
    const writtenItem = await screen.findByRole("menuitem", { name: "Written Post" });
    await user.click(writtenItem);

    expect(await screen.findByRole("alert")).toHaveTextContent("Body is required for written content");
    expect(screen.getByRole("button", { name: "Create New" })).not.toBeDisabled();
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});
