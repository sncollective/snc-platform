import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act, render, screen, within } from "@testing-library/react";
import type React from "react";
import { renderToString } from "react-dom/server";
import { hydrateRoot } from "react-dom/client";
import type { ErrorComponentProps } from "@tanstack/react-router";

import { createRouterMock } from "../../helpers/router-mock.js";
import { logClientError } from "../../../src/lib/client-logger.js";
import type { GlobalPlayerState } from "../../../src/contexts/global-player-context.js";

// ── Hoisted Mocks ──

vi.mock("@tanstack/react-router", () =>
  createRouterMock({
    rootRoute: true,
    outlet: true,
    extras: {
      HeadContent: () => null,
      Scripts: () => null,
    },
  }),
);

vi.mock("../../../src/components/layout/nav-bar.js", () => ({
  NavBar: () => null,
}));

vi.mock("../../../src/components/layout/footer.js", () => ({
  Footer: () => <div data-testid="shell-footer">Footer</div>,
}));

vi.mock("../../../src/components/layout/demo-banner.js", () => ({
  DemoBanner: () => null,
}));

vi.mock("../../../src/contexts/audio-player-context.js", async () => {
  const React = await import("react");
  return {
    AudioPlayerProvider: ({ children }: { children: React.ReactNode }) =>
      React.createElement(React.Fragment, null, children),
  };
});

const { mockUseGlobalPlayer } = vi.hoisted(() => ({ mockUseGlobalPlayer: vi.fn() }));

vi.mock("../../../src/contexts/global-player-context.js", async () => {
  const React = await import("react");
  return {
    GlobalPlayerProvider: ({ children }: { children: React.ReactNode }) =>
      React.createElement(React.Fragment, null, children),
    useGlobalPlayer: mockUseGlobalPlayer,
  };
});

vi.mock("../../../src/contexts/upload-context.js", async () => {
  const React = await import("react");
  return {
    UploadProvider: ({ children }: { children: React.ReactNode }) =>
      React.createElement(React.Fragment, null, children),
  };
});


vi.mock("../../../src/components/upload/mini-upload-indicator.js", () => ({
  MiniUploadIndicator: () => null,
}));

vi.mock("../../../src/components/media/global-player.js", () => ({
  GlobalPlayer: () => <div data-testid="global-player">Player</div>,
}));

vi.mock("../../../src/routes/__root.module.css", () => ({
  default: {
    outletColumn: "outlet-column",
    chatPortal: "chat-portal",
    chatPortalHidden: "chat-portal-hidden",
    liveGrid: "live-grid",
    liveGridTheater: "live-grid-theater",
    liveGridChatCollapsed: "live-grid-chat-collapsed",
    liveGridMobileChat: "live-grid-mobile-chat",
    liveGridFooter: "live-grid-footer",
  },
}));

vi.mock("../../../src/lib/config.js", () => ({
  DEMO_MODE: false,
}));

vi.mock("../../../src/hooks/use-route-announcer.js", () => ({
  useRouteAnnouncer: vi.fn(),
}));

vi.mock("../../../src/lib/api-server.js", () => ({
  fetchAuthStateServer: vi.fn().mockResolvedValue({ user: null, roles: [] }),
}));

vi.mock("../../../src/lib/client-logger.js", () => ({
  logClientError: vi.fn(),
}));

vi.mock("../../../src/styles/global.css?url", () => ({
  default: "global.css",
}));

// ── Global player state ──

/** The live page's layout signals as the root shell reads them. */
function playerState(overrides: Partial<GlobalPlayerState> = {}): GlobalPlayerState {
  return {
    media: null,
    activeDetailId: null,
    shouldAutoPlay: false,
    liveLayout: null,
    chatCollapsed: false,
    liveMobileChatOpen: false,
    liveBadgeHidden: false,
    ...overrides,
  };
}

// ── Component Under Test ──

let RootLayout: () => React.ReactElement;
let RootDocument: React.ComponentType<Readonly<{ children: React.ReactNode }>>;
let RootErrorFallback: React.ComponentType<ErrorComponentProps>;

beforeAll(async () => {
  const mod = await import("../../../src/routes/__root.js");
  RootLayout = mod.RootLayout;
  RootDocument = mod.RootDocument;
  // The mocked createRootRoute hands back the route options as a plain object.
  RootErrorFallback = (mod.Route as unknown as {
    errorComponent: React.ComponentType<ErrorComponentProps>;
  }).errorComponent;
});

// ── Tests ──

beforeEach(() => {
  mockUseGlobalPlayer.mockReset();
  mockUseGlobalPlayer.mockReturnValue({
    state: playerState(),
    presentation: "hidden",
    actions: {
      play: () => {},
      clear: () => {},
      setActiveDetail: () => {},
      setLiveLayout: () => {},
      setChatCollapsed: () => {},
      setLiveMobileChatOpen: () => {},
      setLiveBadgeHidden: () => {},
    },
    chatPortalRef: { current: null },
    playerChrome: null,
    setPlayerChrome: () => {},
  });
});

describe("RootLayout", () => {
  describe("skip-to-content link", () => {
    it("renders a skip-to-content link in the DOM", () => {
      render(<RootLayout />);
      const skipLink = screen.getByText("Skip to main content");
      expect(skipLink).toBeInTheDocument();
      expect(skipLink.tagName).toBe("A");
    });

    it("skip-to-content link has href targeting #main-content", () => {
      render(<RootLayout />);
      const skipLink = screen.getByText("Skip to main content");
      expect(skipLink).toHaveAttribute("href", "#main-content");
    });

    it("skip-to-content link has the skip-link CSS class", () => {
      render(<RootLayout />);
      const skipLink = screen.getByText("Skip to main content");
      expect(skipLink).toHaveClass("skip-link");
    });

    it("skip-to-content link is the first focusable element in the document", () => {
      const { container } = render(<RootLayout />);
      const allFocusable = container.querySelectorAll(
        'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])',
      );
      expect(allFocusable.length).toBeGreaterThan(0);
      expect(allFocusable[0]).toHaveTextContent("Skip to main content");
    });
  });

  describe("main content landmark", () => {
    it("main element has id='main-content'", () => {
      render(<RootLayout />);
      const main = screen.getByRole("main");
      expect(main).toHaveAttribute("id", "main-content");
    });

    it("main element retains the main-content CSS class", () => {
      render(<RootLayout />);
      const main = screen.getByRole("main");
      expect(main).toHaveClass("main-content");
    });

    it("outlet content renders inside main", () => {
      render(<RootLayout />);
      const main = screen.getByRole("main");
      expect(main).toHaveTextContent("Page content");
    });

    it("contains route voice on only the outlet boundary", () => {
      const { container } = render(<RootLayout />);
      const boundary = container.querySelector("[data-route]");
      const player = screen.getByTestId("global-player");
      const footer = screen.getByTestId("shell-footer");
      const chatTarget = container.querySelector<HTMLElement>(".chat-portal-hidden");

      expect(boundary).toHaveAttribute("data-route", "parent");
      expect(boundary).toHaveStyle({ display: "contents" });
      expect(boundary).toContainElement(screen.getByTestId("outlet"));
      expect(player).not.toHaveAttribute("data-route");
      expect(footer).not.toHaveAttribute("data-route");
      expect(chatTarget).not.toHaveAttribute("data-route");
      expect(boundary).not.toContainElement(player);
      expect(boundary).not.toContainElement(footer);
      expect(boundary).not.toContainElement(chatTarget);
    });
  });

  describe("live layout", () => {
    const shellWith = (overrides: Partial<GlobalPlayerState>) => {
      mockUseGlobalPlayer.mockReturnValue({
        state: playerState(overrides),
        presentation: "hidden",
        actions: {},
        chatPortalRef: { current: null },
        playerChrome: null,
        setPlayerChrome: () => {},
      });
      return render(<RootLayout />).container;
    };

    it("switches <main> to the live grid only while the live page asks for it", () => {
      expect(within(shellWith({})).getByRole("main")).not.toHaveClass("live-grid");

      const container = shellWith({ liveLayout: "default" });
      const main = within(container).getByRole("main");
      expect(main).toHaveClass("live-grid");
      expect(main).not.toHaveClass("live-grid-theater");
      expect(main).not.toHaveClass("live-grid-chat-collapsed");
      expect(main).not.toHaveClass("live-grid-mobile-chat");
      expect(container.querySelector(".chat-portal")).not.toBeNull();
      expect(container.querySelector(".chat-portal-hidden")).toBeNull();
    });

    it("marks theater, a collapsed chat rail and the mobile chat tab as the page signals them", () => {
      const theater = within(shellWith({ liveLayout: "theater" })).getByRole("main");
      expect(theater).toHaveClass("live-grid", "live-grid-theater");

      const collapsed = within(
        shellWith({ liveLayout: "default", chatCollapsed: true }),
      ).getByRole("main");
      expect(collapsed).toHaveClass("live-grid-chat-collapsed");

      const mobileChat = within(
        shellWith({ liveLayout: "default", liveMobileChatOpen: true }),
      ).getByRole("main");
      expect(mobileChat).toHaveClass("live-grid-mobile-chat");
    });

    it("gives the footer a grid cell of its own inside <main>, outside the scrolling column", () => {
      const container = shellWith({ liveLayout: "default" });
      const main = within(container).getByRole("main");
      const footer = within(container).getByTestId("shell-footer");
      const cell = footer.parentElement;

      expect(cell).toHaveClass("live-grid-footer");
      expect(main).toContainElement(footer);
      expect(main.querySelector(".outlet-column")).not.toContainElement(footer);
      // The outlet column stays the route's own cell.
      expect(main.querySelector(".outlet-column")).toContainElement(
        within(container).getByTestId("outlet"),
      );
    });

    it("renders no footer in theater mode", () => {
      const container = shellWith({ liveLayout: "theater" });
      expect(within(container).queryByTestId("shell-footer")).toBeNull();
    });

    it("keeps the footer after <main> outside the live layout", () => {
      const { container } = render(<RootLayout />);
      const main = within(container).getByRole("main");
      const footer = within(container).getByTestId("shell-footer");
      expect(main).not.toContainElement(footer);
      expect(footer.parentElement).not.toHaveClass("live-grid-footer");
    });
  });

  it("preserves bootstrap-owned appearance attributes through hydration", async () => {
    localStorage.setItem("snc.appearance.theme", "dark");
    const app = (
      <RootDocument>
        <div id="hydration-probe">Hydrated</div>
      </RootDocument>
    );
    const markup = renderToString(app);

    document.open();
    document.write(`<!DOCTYPE html>${markup}`);
    document.close();
    document.documentElement.setAttribute("data-theme-preference", "dark");
    document.documentElement.setAttribute("data-theme", "dark");

    const root = hydrateRoot(document, app);
    await act(async () => {});

    expect(document.documentElement).toHaveAttribute("data-theme-preference", "dark");
    expect(document.documentElement).toHaveAttribute("data-theme", "dark");

    await act(async () => root.unmount());
    localStorage.removeItem("snc.appearance.theme");
  });
});

describe("RootErrorFallback", () => {
  it("renders fixed copy with retry, logging the message instead", () => {
    vi.mocked(logClientError).mockClear();
    const error = new Error("connect ECONNREFUSED 10.0.0.5:5432");

    // The root fallback replaces the whole document, so it is read as markup.
    const markup = renderToString(<RootErrorFallback error={error} reset={vi.fn()} />);

    expect(markup).toContain("Something went wrong");
    expect(markup).toContain("An unexpected error occurred. Please try again.");
    expect(markup).toContain("Try again");
    expect(markup).not.toContain("ECONNREFUSED");
    expect(logClientError).toHaveBeenCalledTimes(1);
    expect(logClientError).toHaveBeenCalledWith(
      expect.objectContaining({
        source: "error-boundary",
        location: "RootErrorFallback",
        error: "connect ECONNREFUSED 10.0.0.5:5432",
        errorType: "Error",
      }),
    );
  });

  it("shows fallback copy for non-Error throws", () => {
    const markup = renderToString(
      <RootErrorFallback error={"string error" as unknown as Error} reset={vi.fn()} />,
    );

    expect(markup).toContain("An unexpected error occurred. Please try again.");
  });
});

describe("open-graph metadata merge contract", () => {
  // Regression (identity-assets review 2026-08-15): TanStack dedups og properties
  // independently, so global og:image dimensions survived route-level image overrides
  // and misdescribed arbitrary-size media. The root must not declare dimensions.
  it("root og metadata carries the default image but no dimension properties", () => {
    const source = readFileSync(
      resolve(import.meta.dirname, "../../../src/routes/__root.tsx"),
      "utf-8",
    );

    expect(source).toContain('{ property: "og:image", content: defaultOgImageUrl }');
    expect(source).not.toContain("og:image:width");
    expect(source).not.toContain("og:image:height");
    expect(source).toContain('name: "twitter:card"');
  });

  it("route og:image overrides do not declare stale dimensions", () => {
    const routeFiles = [
      "creators/$creatorId.tsx",
      "creators/$creatorId/press.tsx",
      "creators/$creatorId/press/releases/$releaseSlug.tsx",
      "content/$contentId.tsx",
      "content/$creatorSlug/$contentSlug.tsx",
    ];
    for (const file of routeFiles) {
      const source = readFileSync(
        resolve(import.meta.dirname, "../../../src/routes", file),
        "utf-8",
      );
      expect(source, `${file} must not pin og:image dimensions`).not.toContain(
        "og:image:width",
      );
    }
  });
});
