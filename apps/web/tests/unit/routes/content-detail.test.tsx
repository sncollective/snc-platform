import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";

import { makeMockFeedItem } from "../../helpers/content-fixtures.js";
import { ApiServerError } from "../../../src/lib/errors.js";
import { createRouterMock } from "../../helpers/router-mock.js";
import { extractRoute } from "../../helpers/route-test-utils.js";

// ── Hoisted Mocks ──

const {
  mockUseLoaderData, mockUseSearch, mockIsFeatureEnabled, mockContentDetail, mockFetchApiServer,
} = vi.hoisted(() => ({
  mockUseLoaderData: vi.fn(),
  mockUseSearch: vi.fn(),
  mockIsFeatureEnabled: vi.fn(),
  mockContentDetail: vi.fn(),
  mockFetchApiServer: vi.fn(),
}));

vi.mock("@tanstack/react-router", () =>
  createRouterMock({ useLoaderData: mockUseLoaderData, useSearch: mockUseSearch }),
);

vi.mock("../../../src/lib/api-server.js", () => ({
  fetchApiServer: mockFetchApiServer,
}));

vi.mock("../../../src/lib/config.js", () => ({
  DEMO_MODE: false,
  features: {},
  isFeatureEnabled: mockIsFeatureEnabled,
}));

vi.mock("../../../src/components/content/content-detail.js", async () => {
  const React = await import("react");
  return {
    ContentDetail: (props: Record<string, unknown>) => {
      mockContentDetail(props);
      const item = props.item as { title: string };
      return React.createElement("div", { "data-testid": "content-detail" }, item.title);
    },
  };
});

// ── Component Under Test ──

const { component: ContentDetailPage, route: RouteObject } = extractRoute(
  () => import("../../../src/routes/content/$contentId.js"),
);

// ── Test Lifecycle ──

beforeEach(() => {
  mockIsFeatureEnabled.mockReturnValue(true);
  mockUseSearch.mockReturnValue({ edit: false });
  mockUseLoaderData.mockReturnValue({
    item: makeMockFeedItem({ id: "c1", title: "Test Post" }),
    plans: [],
    canManage: false,
  });
});

// ── Tests ──

describe("ContentDetailPage", () => {
  it("renders ContentDetail component with loader data", () => {
    render(<ContentDetailPage />);

    expect(screen.getByTestId("content-detail")).toBeInTheDocument();
    expect(screen.getByText("Test Post")).toBeInTheDocument();
  });
});

describe("content/$contentId loader", () => {
  const load = (contentId: string): Promise<unknown> => {
    const loader = RouteObject.loader as (ctx: {
      params: { contentId: string };
    }) => Promise<unknown>;
    return loader({ params: { contentId } });
  };

  it("converts a 404 ApiServerError into notFound()", async () => {
    mockFetchApiServer.mockRejectedValueOnce(new ApiServerError("Content not found", 404));

    await expect(load("00000000-0000-0000-0000-000000000000")).rejects.toMatchObject({
      isNotFound: true,
    });
    expect(mockFetchApiServer).toHaveBeenCalledWith({
      data: "/api/content/00000000-0000-0000-0000-000000000000",
    });
  });

  it("treats a non-UUID id (API 400) as not found too", async () => {
    mockFetchApiServer.mockRejectedValueOnce(new ApiServerError("Request validation failed", 400));

    await expect(load("not-a-content-id")).rejects.toMatchObject({ isNotFound: true });
  });

  it("renders an unpublished item as not found instead of leaking the draft", async () => {
    mockFetchApiServer.mockResolvedValueOnce(
      makeMockFeedItem({ id: "c1", publishedAt: null }),
    );

    await expect(load("c1")).rejects.toMatchObject({ isNotFound: true });
  });

  it("rethrows non-404 errors unchanged", async () => {
    const boom = new ApiServerError("Upstream failure", 502);
    mockFetchApiServer.mockRejectedValueOnce(boom);

    await expect(load("c1")).rejects.toBe(boom);
  });
});
