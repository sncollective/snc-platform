import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";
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

vi.mock("../../../src/lib/creators-view-mode-server.js", () => ({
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

// CSS-module class names are hashed under test, so the list layout is matched
// by substring; the grid layout is the global `content-grid` class.
const LAYOUT_SELECTORS: Record<CreatorsViewMode, string> = {
  grid: ".content-grid",
  list: '[class*="listLayout"]',
};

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
  // jsdom resolves `localStorage.getItem` through `Storage.prototype`; a spy
  // on the `localStorage` instance itself is never invoked.
  let getItem: MockInstance<Storage["getItem"]>;

  beforeEach(() => {
    getItem = vi.spyOn(Storage.prototype, "getItem");
  });

  afterEach(() => {
    getItem.mockRestore();
  });

  it("renders loader-provided list mode without reading localStorage", () => {
    mockUseLoaderData.mockReturnValue({
      items: [makeMockCreatorListItem({ id: "creator-1" })],
      nextCursor: null,
      initialViewMode: "list",
    });

    render(<CreatorsPage />);

    expect(document.querySelector(LAYOUT_SELECTORS.list)).not.toBeNull();
    expect(document.querySelector(LAYOUT_SELECTORS.grid)).toBeNull();
    expect(getItem).not.toHaveBeenCalled();
  });

  it("keeps loader-provided grid mode authoritative over stale localStorage", () => {
    document.cookie = serializeCreatorsViewModeCookie("grid");
    localStorage.setItem(CREATORS_VIEW_MODE_COOKIE, "list");

    render(<CreatorsPage />);

    expect(document.querySelector(LAYOUT_SELECTORS.grid)).not.toBeNull();
    expect(document.querySelector(LAYOUT_SELECTORS.list)).toBeNull();
    expect(getItem).not.toHaveBeenCalled();
  });

  it("server-renders grid for a legacy localStorage-only visitor without touching storage", () => {
    localStorage.setItem(CREATORS_VIEW_MODE_COOKIE, "list");

    // Effects never run under renderToString, and jsdom keeps `window`
    // defined, so this exposes every render-phase storage read, including
    // one guarded for the client.
    const html = renderToString(<CreatorsPage />);

    expect(html).toContain("content-grid");
    expect(html).not.toContain("listLayout");
    expect(getItem).not.toHaveBeenCalled();
    expect(document.cookie).not.toContain(CREATORS_VIEW_MODE_COOKIE);
  });

  it("migrates a legacy localStorage-only list preference to list and the cookie in an effect after mount", async () => {
    localStorage.setItem(CREATORS_VIEW_MODE_COOKIE, "list");

    render(<CreatorsPage />);

    await waitFor(() => {
      expect(document.querySelector(LAYOUT_SELECTORS.list)).not.toBeNull();
    });
    expect(getItem).toHaveBeenCalledWith(CREATORS_VIEW_MODE_COOKIE);
    expect(document.cookie).toContain(`${CREATORS_VIEW_MODE_COOKIE}=list`);
    expect(localStorage.getItem(CREATORS_VIEW_MODE_COOKIE)).toBe("list");
  });

  it("keeps a visitor with no stored preference on grid without writing a cookie", async () => {
    render(<CreatorsPage />);

    await waitFor(() => {
      expect(getItem).toHaveBeenCalledWith(CREATORS_VIEW_MODE_COOKIE);
    });
    expect(document.querySelector(LAYOUT_SELECTORS.grid)).not.toBeNull();
    expect(document.querySelector(LAYOUT_SELECTORS.list)).toBeNull();
    expect(document.cookie).not.toContain(CREATORS_VIEW_MODE_COOKIE);
  });

  it.each([
    ["grid", "list", "List view"],
    ["list", "grid", "Grid view"],
  ] as Array<[CreatorsViewMode, CreatorsViewMode, string]>)(
    "persists a toggle from %s to %s in both cookie and localStorage",
    async (from, to, button) => {
      const user = userEvent.setup();
      mockUseLoaderData.mockReturnValue({
        items: [makeMockCreatorListItem({ id: "creator-1" })],
        nextCursor: null,
        initialViewMode: from,
      });

      render(<CreatorsPage />);
      await user.click(await screen.findByRole("button", { name: button }));

      expect(document.cookie).toContain(`${CREATORS_VIEW_MODE_COOKIE}=${to}`);
      expect(localStorage.getItem(CREATORS_VIEW_MODE_COOKIE)).toBe(to);
      expect(document.querySelector(LAYOUT_SELECTORS[to])).not.toBeNull();
      expect(document.querySelector(LAYOUT_SELECTORS[from])).toBeNull();
    },
  );
});
