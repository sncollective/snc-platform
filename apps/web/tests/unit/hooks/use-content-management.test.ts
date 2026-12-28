import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";

import { makeMockFeedItem } from "../../helpers/content-fixtures.js";
import { createRouterMock } from "../../helpers/router-mock.js";

// ── Hoisted Mocks ──

const {
  mockNavigate,
  mockInvalidate,
  mockUpdateContent,
  mockDeleteContent,
  mockPublishContent,
  mockUnpublishContent,
  mockStartUpload,
} = vi.hoisted(() => ({
  mockNavigate: vi.fn(),
  mockInvalidate: vi.fn(),
  mockUpdateContent: vi.fn(),
  mockDeleteContent: vi.fn(),
  mockPublishContent: vi.fn(),
  mockUnpublishContent: vi.fn(),
  mockStartUpload: vi.fn(),
}));

vi.mock("@tanstack/react-router", () =>
  createRouterMock({
    useNavigate: () => mockNavigate,
    useRouter: () => ({ invalidate: mockInvalidate }),
  }),
);

vi.mock("../../../src/lib/content.js", () => ({
  updateContent: mockUpdateContent,
  deleteContent: mockDeleteContent,
  publishContent: mockPublishContent,
  unpublishContent: mockUnpublishContent,
}));

vi.mock("../../../src/contexts/upload-context.js", () => ({
  useUpload: () => ({
    state: { activeUploads: [], isUploading: false, isExpanded: false },
    actions: {
      startUpload: mockStartUpload,
      cancelUpload: vi.fn(),
      cancelAll: vi.fn(),
      dismissCompleted: vi.fn(),
      toggleExpanded: vi.fn(),
    },
  }),
}));

// ── Hook Under Test ──

import { useContentManagement } from "../../../src/hooks/use-content-management.js";

// ── Lifecycle ──

beforeEach(() => {
  vi.clearAllMocks();
  mockNavigate.mockResolvedValue(undefined);
  mockInvalidate.mockResolvedValue(undefined);
});

// ── Tests ──

describe("useContentManagement", () => {
  it("replaces the edit URL with the new slug when a rename changes the slug", async () => {
    const item = makeMockFeedItem({
      id: "content-uuid-1",
      creatorId: "creator-uuid-1",
      creatorHandle: "maya-chen",
      type: "written",
      title: "Untitled Written Post",
      slug: "untitled-written-post",
      body: "",
      publishedAt: null,
    });
    mockUpdateContent.mockResolvedValue({
      ...item,
      title: "Renamed Essay",
      slug: "renamed-essay",
      body: "Updated body text",
    });

    const { result } = renderHook(() => useContentManagement(item, true));

    act(() => {
      result.current.editCallbacks?.onTitleChange("Renamed Essay");
      result.current.editCallbacks?.onBodyChange?.("Updated body text");
    });

    await act(async () => {
      await result.current.save();
    });

    expect(mockUpdateContent).toHaveBeenCalledWith("content-uuid-1", {
      title: "Renamed Essay",
      description: item.description,
      visibility: item.visibility,
      body: "Updated body text",
    });
    expect(mockNavigate).toHaveBeenCalledWith({
      to: "/creators/$creatorId/manage/content/$contentId",
      params: {
        creatorId: "maya-chen",
        contentId: "renamed-essay",
      },
      replace: true,
    });
    expect(mockInvalidate).not.toHaveBeenCalled();
    expect(result.current.isEditing).toBe(true);
  });

  it("invalidates the current route without navigating when the slug is unchanged", async () => {
    const item = makeMockFeedItem({
      id: "content-uuid-1",
      creatorId: "creator-uuid-1",
      creatorHandle: "maya-chen",
      type: "written",
      title: "Stable Title",
      slug: "stable-title",
      body: "Initial body",
      publishedAt: null,
    });
    mockUpdateContent.mockResolvedValue({
      ...item,
      body: "Edited body",
    });

    const { result } = renderHook(() => useContentManagement(item, true));

    act(() => {
      result.current.editCallbacks?.onBodyChange?.("Edited body");
    });

    await act(async () => {
      await result.current.save();
    });

    expect(mockInvalidate).toHaveBeenCalledOnce();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it("exits edit mode on save when initialEdit is false", async () => {
    const item = makeMockFeedItem({
      id: "content-uuid-1",
      slug: "stable-title",
      title: "Stable Title",
    });
    mockUpdateContent.mockResolvedValue(item);

    const { result } = renderHook(() => useContentManagement(item, false));

    act(() => {
      result.current.startEditing();
    });
    expect(result.current.isEditing).toBe(true);

    await act(async () => {
      await result.current.save();
    });

    expect(result.current.isEditing).toBe(false);
  });

  it("persists the selected caption language before starting a caption upload", async () => {
    const item = makeMockFeedItem({
      id: "video-1",
      type: "video",
      captionsLanguage: "en",
    });
    mockUpdateContent.mockResolvedValue({ ...item, captionsLanguage: "es" });
    const file = new File(["WEBVTT\n"], "captions.vtt", { type: "text/vtt" });
    const { result } = renderHook(() => useContentManagement(item, true));

    act(() => result.current.editCallbacks?.onCaptionsLanguageChange?.("es"));
    await act(async () => {
      result.current.editCallbacks?.onCaptionsUpload?.(file);
      await Promise.resolve();
    });

    expect(mockUpdateContent).toHaveBeenCalledWith("video-1", { captionsLanguage: "es" });
    expect(mockStartUpload).toHaveBeenCalledWith(expect.objectContaining({
      file,
      purpose: "content-captions",
      resourceId: "video-1",
    }));
  });

  it("clears captions through the content update contract", async () => {
    const item = makeMockFeedItem({
      id: "video-1",
      type: "video",
      captionsUrl: "/api/content/video-1/captions",
      captionsLanguage: "en",
    });
    mockUpdateContent.mockResolvedValue({ ...item, captionsUrl: null, captionsLanguage: null });
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const { result } = renderHook(() => useContentManagement(item, true));

    await act(async () => {
      await result.current.editCallbacks?.onCaptionsRemove?.();
    });

    expect(mockUpdateContent).toHaveBeenCalledWith("video-1", { clearCaptions: true });
    expect(mockInvalidate).toHaveBeenCalledOnce();
  });

  it("records the error message when save fails", async () => {
    const item = makeMockFeedItem({ id: "content-uuid-1" });
    mockUpdateContent.mockRejectedValue(new Error("Save failed"));

    const { result } = renderHook(() => useContentManagement(item, true));

    await act(async () => {
      await result.current.save();
    });

    expect(result.current.error).toBe("Save failed");
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(mockInvalidate).not.toHaveBeenCalled();
  });
});
