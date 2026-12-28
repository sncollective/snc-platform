import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act, render, screen, within } from "@testing-library/react";
import type React from "react";
import { renderToString } from "react-dom/server";
import { hydrateRoot } from "react-dom/client";
import type { ErrorComponentProps } from "@tanstack/react-router";

import { createAuthMock } from "../../helpers/auth-mock.js";
import { makeMockUser } from "../../helpers/auth-fixtures.js";
import { createRouterMock } from "../../helpers/router-mock.js";
import { logClientError } from "../../../src/lib/client-logger.js";
import { fetchAuthStateServer } from "../../../src/lib/api-server.js";
import type { AuthState } from "../../../src/lib/auth.js";
import type { GlobalPlayerState } from "../../../src/contexts/global-player-context.js";

// ── Hoisted Mocks ──

const { mockUseLoaderData, mockUseRouteContext, mockUseRouter, mockUseRouterState } = vi.hoisted(() => ({
  mockUseLoaderData: vi.fn(),
  mockUseRouteContext: vi.fn(),
  mockUseRouter: vi.fn(),
  mockUseRouterState: vi.fn(),
}));

vi.mock("@tanstack/react-router", () =>
  createRouterMock({
    rootRoute: true,
    outlet: true,
    useLoaderData: mockUseLoaderData,
    useRouteContext: mockUseRouteContext,
    useRouter: mockUseRouter,
    useRouterState: mockUseRouterState,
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
  // Forwards the route voice the shell hands the player, so tests can read it off the stub.
  GlobalPlayer: (props: { routeVoiceAttributes?: { "data-route": string } }) => (
    <div
      data-testid="global-player"
      {...(props.routeVoiceAttributes !== undefined ? { "data-route": props.routeVoiceAttributes["data-route"] } : {})}
    >
      Player
    </div>
  ),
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

const { mockIsMinimalLaunchMode } = vi.hoisted(() => ({
  mockIsMinimalLaunchMode: vi.fn(() => false),
}));

vi.mock("../../../src/lib/config.js", () => ({
  DEMO_MODE: false,
  isMinimalLaunchMode: () => mockIsMinimalLaunchMode(),
}));

vi.mock("../../../src/hooks/use-route-announcer.js", () => ({
  useRouteAnnouncer: vi.fn(),
}));

vi.mock("../../../src/lib/api-server.js", () => ({
  fetchAuthStateServer: vi.fn().mockResolvedValue({ user: null, roles: [] }),
}));

const { mockUseSession, mockAuthProviderProps, mockNotificationProps } = vi.hoisted(() => ({
  mockUseSession: vi.fn(),
  mockAuthProviderProps: vi.fn(),
  mockNotificationProps: vi.fn(),
}));

// The shell's providers read the live session; the tests drive it as a signed-out visitor.
vi.mock("../../../src/lib/auth.js", () =>
  createAuthMock({ useSession: mockUseSession }),
);

vi.mock("../../../src/contexts/auth-extras-context.js", () => ({
  AuthExtrasProvider: (props: { children?: React.ReactNode; serverAuth?: unknown }) => {
    mockAuthProviderProps(props);
    return props.children;
  },
  useAuthExtras: () => ({ roles: [], isPatron: false, isFounder: false, founderSince: null }),
}));

vi.mock("../../../src/contexts/notification-context.js", () => ({
  NotificationProvider: (props: { children?: React.ReactNode; serverUserId: string | null }) => {
    mockNotificationProps(props);
    return props.children;
  },
  useNotificationCount: () => null,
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
/** The root route's options, as the mocked `createRootRoute` hands them back. */
let rootOptions: {
  errorComponent: React.ComponentType<ErrorComponentProps>;
  beforeLoad: () => Promise<unknown>;
  loader: (ctx: { context: unknown }) => unknown;
  headers?: (ctx: { ssr?: { nonce?: string } }) => Record<string, string> | undefined;
};

beforeAll(async () => {
  const mod = await import("../../../src/routes/__root.js");
  RootLayout = mod.RootLayout;
  RootDocument = mod.RootDocument;
  rootOptions = mod.Route as unknown as typeof rootOptions;
  RootErrorFallback = rootOptions.errorComponent;
});

// ── Tests ──

/** What the root route's `beforeLoad` resolves for a signed-in visitor. */
const SERVER_AUTH: AuthState = {
  user: makeMockUser({ id: "user_1", name: "Server User" }),
  roles: [],
  isPatron: false,
  isFounder: false,
  founderSince: null,
  adminMfaRequired: false,
};

beforeEach(() => {
  mockUseSession.mockReturnValue({ data: null, isPending: true, error: null });
  mockUseLoaderData.mockReturnValue({ authState: SERVER_AUTH });
  mockUseRouteContext.mockReturnValue({ authState: SERVER_AUTH });
  mockUseRouter.mockReturnValue({ options: { ssr: {} } });
  mockUseRouterState.mockImplementation((options?: { select?: (state: unknown) => unknown }) =>
    options?.select ? options.select({ location: { pathname: "/" } }) : { location: { pathname: "/" } },
  );
  mockAuthProviderProps.mockReset();
  mockNotificationProps.mockReset();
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
  it("seeds the shell's auth providers with the auth state the root route resolved", () => {
    render(<RootLayout />);

    // The root resolves `GET /api/me` in beforeLoad and forwards it as loader data, which the
    // shell reads back: that is the copy the router restores onto the match before anything renders
    // on the client, so the server's user never arrives late and gets mistaken for a fresh sign-in
    // (which would invalidate every route on load).
    expect(mockUseLoaderData).toHaveBeenCalled();
    expect(mockUseRouteContext).not.toHaveBeenCalled();
    expect(mockAuthProviderProps).toHaveBeenCalledWith(expect.objectContaining({ serverAuth: SERVER_AUTH }));
    expect(mockNotificationProps).toHaveBeenCalledWith(expect.objectContaining({ serverUserId: "user_1" }));
  });

  it("forwards a signed-out server as a visitor: no user for notifications, no roles to seed", () => {
    const guest = { user: null, roles: [], isPatron: false };
    mockUseLoaderData.mockReturnValue({ authState: guest });
    render(<RootLayout />);

    expect(mockNotificationProps).toHaveBeenCalledWith(expect.objectContaining({ serverUserId: null }));
    expect(mockAuthProviderProps).toHaveBeenCalledWith(expect.objectContaining({ serverAuth: guest }));
  });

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

    it("seats the player inside the live route's voice, so its frame takes that route's radius", () => {
      mockUseRouterState.mockImplementation((options?: { select?: (state: unknown) => unknown }) =>
        options?.select ? options.select({ location: { pathname: "/live" } }) : { location: { pathname: "/live" } },
      );
      const live = shellWith({ liveLayout: "default" });
      expect(within(live).getByTestId("global-player")).toHaveAttribute("data-route", "tv");

      // Outside the live layout the player keeps no route voice, whatever the pathname.
      mockUseGlobalPlayer.mockReturnValue({
        state: playerState(),
        presentation: "hidden",
        actions: {},
        chatPortalRef: { current: null },
        playerChrome: null,
        setPlayerChrome: () => {},
      });
      const { container, unmount } = render(<RootLayout />);
      expect(within(container).getByTestId("global-player")).not.toHaveAttribute("data-route");
      unmount();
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

  describe("launch mode", () => {
    beforeEach(() => {
      mockIsMinimalLaunchMode.mockReturnValue(false);
    });

    const tabBar = (): HTMLElement | null =>
      screen.queryByRole("navigation", { name: "Primary navigation" });
    /** The wrapper div that carries the shell's custom properties. */
    const shell = (container: HTMLElement): HTMLElement | null =>
      container.firstElementChild as HTMLElement | null;

    it("renders the bottom tab bar on the full platform, inside the tab-bar clearance", () => {
      const { container } = render(<RootLayout />);

      expect(tabBar()).not.toBeNull();
      // The shell leaves the token at its default so the footer and main reserve room for the bar.
      expect(shell(container)?.style.getPropertyValue("--tab-bar-height")).toBe("");
    });

    it("renders no bottom tab bar on the minimal launch surface and zeroes its clearance", () => {
      mockIsMinimalLaunchMode.mockReturnValue(true);
      const { container } = render(<RootLayout />);

      expect(tabBar()).toBeNull();
      // Every tab-bar clearance (main, footer, player) resolves this property from the shell.
      expect(shell(container)?.style.getPropertyValue("--tab-bar-height")).toBe("0px");
    });
  });

  it("uses the request nonce on both the CSP and first-paint bootstrap script", () => {
    const nonce = "test-request-nonce";
    mockUseRouter.mockReturnValue({ options: { ssr: { nonce } } });

    const headers = rootOptions.headers?.({ ssr: { nonce } });
    const markup = renderToString(<RootDocument><div>Page</div></RootDocument>);

    expect(headers?.["Content-Security-Policy"]).toContain(`'nonce-${nonce}'`);
    expect(markup).toContain(`<script nonce="${nonce}">`);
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

describe("root route auth contract", () => {
  it("resolves the auth state once, in beforeLoad, for the child guards to read as context", async () => {
    vi.mocked(fetchAuthStateServer).mockClear();
    vi.mocked(fetchAuthStateServer).mockResolvedValueOnce(SERVER_AUTH);

    expect(await rootOptions.beforeLoad()).toEqual({ authState: SERVER_AUTH });
    expect(fetchAuthStateServer).toHaveBeenCalledTimes(1);
  });

  it("forwards `context.authState` into loader data by reference, with no request of its own", () => {
    vi.mocked(fetchAuthStateServer).mockClear();

    const data = rootOptions.loader({ context: { authState: SERVER_AUTH } }) as { authState: unknown };

    // The very object beforeLoad resolved, so SSR dehydration hands the shell the server's answer
    // on the client's first render, before the live session settles.
    expect(data).toEqual({ authState: SERVER_AUTH });
    expect(data.authState).toBe(SERVER_AUTH);
    expect(fetchAuthStateServer).not.toHaveBeenCalled();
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

describe("launch mode share card", () => {
  type Head = () => { meta: Record<string, string>[] };

  // `defaultOgImageUrl` is resolved when the module loads, so each surface is a fresh import
  // under its own config; the module mocks above still apply to that import.
  const importRootInMode = async (minimal: boolean): Promise<Head> => {
    vi.resetModules();
    vi.doMock("../../../src/lib/config.js", () => ({
      DEMO_MODE: false,
      isMinimalLaunchMode: () => minimal,
    }));
    const mod = await import("../../../src/routes/__root.js");
    return (mod.Route as unknown as { head: Head }).head;
  };

  afterEach(() => {
    vi.doUnmock("../../../src/lib/config.js");
    vi.resetModules();
  });

  it("shares the claim-free launch card on the minimal launch surface", async () => {
    const { meta } = (await importRootInMode(true))();

    expect(meta).toEqual(
      expect.arrayContaining([
        { property: "og:image", content: "https://s-nc.org/og/launch.png" },
        { name: "twitter:image", content: "https://s-nc.org/og/launch.png" },
      ]),
    );
    expect(meta).not.toContainEqual(
      expect.objectContaining({ content: "https://s-nc.org/og/default.png" }),
    );
  });

  it("keeps the default card on the full platform", async () => {
    const { meta } = (await importRootInMode(false))();

    expect(meta).toContainEqual({ property: "og:image", content: "https://s-nc.org/og/default.png" });
    expect(meta).not.toContainEqual(
      expect.objectContaining({ content: "https://s-nc.org/og/launch.png" }),
    );
  });
});
