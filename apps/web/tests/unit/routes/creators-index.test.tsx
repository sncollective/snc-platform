import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { CreatorListResponse } from "@snc/shared";

import { createRouterMock } from "../../helpers/router-mock.js";
import { extractRoute } from "../../helpers/route-test-utils.js";
import { makeMockCreatorListItem } from "../../helpers/creator-fixtures.js";
import {
  CREATORS_VIEW_MODE_COOKIE,
  serializeCreatorsViewModeCookie,
  type CreatorsViewMode,
} from "../../../src/lib/creators-view-mode.js";

const {
  mockUseLoaderData,
  mockFetchApiServer,
  mockGetCreatorsViewModeServer,
  mockFetchAuthState,
  mockNavigate,
} = vi.hoisted(() => ({
  mockUseLoaderData: vi.fn(),
  mockFetchApiServer: vi.fn(),
  mockGetCreatorsViewModeServer: vi.fn(),
  mockFetchAuthState: vi.fn(),
  mockNavigate: vi.fn(),
}));

vi.mock("@tanstack/react-router", () =>
  createRouterMock({
    useLoaderData: mockUseLoaderData,
    useNavigate: () => mockNavigate,
  }),
);

vi.mock("../../../src/lib/api-server.js", () => ({
  fetchApiServer: mockFetchApiServer,
}));

vi.mock("../../../src/lib/creators-view-mode.server.js", () => ({
  getCreatorsViewModeServer: mockGetCreatorsViewModeServer,
}));

vi.mock("../../../src/lib/auth.js", () => ({
  fetchAuthState: mockFetchAuthState,
}));

const { component: CreatorsPage, route: creatorsRoute } = extractRoute(
  () => import("../../../src/routes/creators/index.js"),
);

type CreatorsLoaderData = CreatorListResponse & {
  readonly initialViewMode: CreatorsViewMode;
};
type CreatorsLoader = () => Promise<CreatorsLoaderData>;

function clearViewModeCookie(): void {
  document.cookie = `${CREATORS_VIEW_MODE_COOKIE}=; path=/; max-age=0`;
}

beforeEach(() => {
  vi.clearAllMocks();
  clearViewModeCookie();
  localStorage.removeItem(CREATORS_VIEW_MODE_COOKIE);
  mockUseLoaderData.mockReturnValue({
    items: [makeMockCreatorListItem({ id: "creator-1" })],
    nextCursor: null,
    initialViewMode: "grid",
  });
  mockFetchApiServer.mockResolvedValue({ items: [], nextCursor: null });
  mockGetCreatorsViewModeServer.mockResolvedValue("grid");
  mockFetchAuthState.mockResolvedValue({
    user: { id: "user-1" },
    roles: ["stakeholder"],
    isPatron: false,
  });
});

describe("creators route loader view mode", () => {
  it("returns the creators and the server-resolved initial view mode", async () => {
    const items = [makeMockCreatorListItem({ id: "creator-1" })];
    mockFetchApiServer.mockResolvedValue({ items, nextCursor: "next-page" });
    mockGetCreatorsViewModeServer.mockResolvedValue("list");
    const loader = creatorsRoute.loader as CreatorsLoader;

    await expect(loader()).resolves.toEqual({
      items,
      nextCursor: "next-page",
      initialViewMode: "list",
    });
    expect(mockFetchApiServer).toHaveBeenCalledWith({
      data: "/api/creators?limit=24",
    });
    expect(mockGetCreatorsViewModeServer).toHaveBeenCalledOnce();
  });

  it("retains the initial view mode when the creators request fails", async () => {
    mockFetchApiServer.mockRejectedValue(new Error("API unavailable"));
    mockGetCreatorsViewModeServer.mockResolvedValue("list");
    const loader = creatorsRoute.loader as CreatorsLoader;

    await expect(loader()).resolves.toEqual({
      items: [],
      nextCursor: null,
      initialViewMode: "list",
    });
  });
});

describe("CreatorsPage view mode", () => {
  it("renders loader-provided list mode without reading localStorage", () => {
    mockUseLoaderData.mockReturnValue({
      items: [makeMockCreatorListItem({ id: "creator-1" })],
      nextCursor: null,
      initialViewMode: "list",
    });
    const getItem = vi.spyOn(window.localStorage, "getItem");

    render(<CreatorsPage />);

    expect(document.querySelector('[class*="listLayout"]')).not.toBeNull();
    expect(document.querySelector(".content-grid")).toBeNull();
    expect(getItem).not.toHaveBeenCalled();
  });

  it("keeps loader-provided grid mode authoritative over stale localStorage", () => {
    document.cookie = serializeCreatorsViewModeCookie("grid");
    localStorage.setItem(CREATORS_VIEW_MODE_COOKIE, "list");
    const getItem = vi.spyOn(window.localStorage, "getItem");

    render(<CreatorsPage />);

    expect(document.querySelector(".content-grid")).not.toBeNull();
    expect(document.querySelector('[class*="listLayout"]')).toBeNull();
    expect(getItem).not.toHaveBeenCalled();
  });

  it("persists a toggled view mode to both cookie and localStorage", async () => {
    const user = userEvent.setup();
    render(<CreatorsPage />);

    await user.click(await screen.findByRole("button", { name: "List view" }));

    expect(document.cookie).toContain(`${CREATORS_VIEW_MODE_COOKIE}=list`);
    expect(localStorage.getItem(CREATORS_VIEW_MODE_COOKIE)).toBe("list");
    expect(document.querySelector('[class*="listLayout"]')).not.toBeNull();
  });

  it("migrates a legacy localStorage-only list preference after hydration", async () => {
    localStorage.setItem(CREATORS_VIEW_MODE_COOKIE, "list");

    render(<CreatorsPage />);

    await waitFor(() => {
      expect(document.querySelector('[class*="listLayout"]')).not.toBeNull();
    });
    expect(document.cookie).toContain(`${CREATORS_VIEW_MODE_COOKIE}=list`);
    expect(localStorage.getItem(CREATORS_VIEW_MODE_COOKIE)).toBe("list");
  });
});
