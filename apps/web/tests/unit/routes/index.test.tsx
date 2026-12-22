import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { makeMockFounderConfig } from "../../helpers/founder-fixtures.js";
import { makeMockPlan } from "../../helpers/subscription-fixtures.js";
import { createRouterMock } from "../../helpers/router-mock.js";

import { RECENT_CONTENT_LIMIT } from "../../../src/components/landing/recent-content.js";
import { extractRoute } from "../../helpers/route-test-utils.js";

// ── Hoisted Mocks ──

const { mockUseLoaderData, mockFetchApiServer } = vi.hoisted(() => ({
  mockUseLoaderData: vi.fn(),
  mockFetchApiServer: vi.fn(),
}));

vi.mock("@tanstack/react-router", () =>
  createRouterMock({ useLoaderData: mockUseLoaderData, useNavigate: () => vi.fn() }),
);

vi.mock("../../../src/lib/api-server.js", () => ({
  fetchApiServer: mockFetchApiServer,
}));

vi.mock("../../../src/lib/fetch-utils.js", () => ({
  apiMutate: vi.fn(),
}));

vi.mock("../../../src/hooks/use-platform-auth.js", () => ({
  usePlatformAuth: () => ({ isAuthenticated: false, isSubscribed: false }),
}));

vi.mock("../../../src/components/landing/hero-section.js", async () => {
  const React = await import("react");
  return {
    HeroSection: ({ founderConfig }: { founderConfig: { enabled: boolean } }) =>
      React.createElement(
        "section",
        { "data-testid": "hero-section", "data-founder-enabled": String(founderConfig.enabled) },
        "Hero",
      ),
  };
});

vi.mock("../../../src/components/landing/whats-on.js", async () => {
  const React = await import("react");
  return {
    WhatsOn: () =>
      React.createElement("section", { "data-testid": "whats-on" }, "What's On"),
  };
});

vi.mock("../../../src/components/landing/featured-creators.js", async () => {
  const React = await import("react");
  return {
    FeaturedCreators: () =>
      React.createElement(
        "section",
        { "data-testid": "featured-creators" },
        "Creators",
      ),
  };
});

vi.mock("../../../src/components/landing/recent-content.js", async (importOriginal) => {
  // The real module keeps owning RECENT_CONTENT_LIMIT, which the loader reads.
  const actual = await importOriginal<typeof import("../../../src/components/landing/recent-content.js")>();
  const React = await import("react");
  return {
    ...actual,
    RecentContent: () =>
      React.createElement(
        "section",
        { "data-testid": "recent-content" },
        "Content",
      ),
  };
});

vi.mock("../../../src/components/landing/coming-up.js", async () => {
  const React = await import("react");
  return {
    ComingUp: () =>
      React.createElement("section", { "data-testid": "coming-up" }, "Coming Up"),
  };
});

vi.mock("../../../src/components/landing/landing-pricing.js", async () => {
  const React = await import("react");
  return {
    LandingPricing: ({ founderConfig }: { founderConfig: { enabled: boolean } }) =>
      React.createElement(
        "section",
        { "data-testid": "landing-pricing", "data-founder-enabled": String(founderConfig.enabled) },
        "Pricing",
      ),
  };
});

// ── Component Under Test ──

const { component: LandingPage, route: RouteObject } = extractRoute(() => import("../../../src/routes/index.js"));

// ── Lifecycle ──

beforeEach(() => {
  mockUseLoaderData.mockReturnValue({
    creators: [],
    recentContent: [],
    plans: [],
    founderConfig: makeMockFounderConfig({ enabled: false }),
    channels: { channels: [], defaultChannelId: null },
    upcomingEvents: [],
  });
});

// ── Tests ──

describe("LandingPage", () => {
  it("renders the HeroSection", () => {
    render(<LandingPage />);
    expect(screen.getByTestId("hero-section")).toBeInTheDocument();
  });

  it("renders the FeaturedCreators section", () => {
    render(<LandingPage />);
    expect(screen.getByTestId("featured-creators")).toBeInTheDocument();
  });

  it("renders the RecentContent section", () => {
    render(<LandingPage />);
    expect(screen.getByTestId("recent-content")).toBeInTheDocument();
  });

  it("renders the LandingPricing section", () => {
    render(<LandingPage />);
    expect(screen.getByTestId("landing-pricing")).toBeInTheDocument();
  });

  it("renders all sections in correct order", () => {
    const { container } = render(<LandingPage />);
    const sections = container.querySelectorAll("section");

    expect(sections).toHaveLength(6);
    expect(sections[0]).toHaveAttribute("data-testid", "hero-section");
    expect(sections[1]).toHaveAttribute("data-testid", "whats-on");
    expect(sections[2]).toHaveAttribute("data-testid", "recent-content");
    expect(sections[3]).toHaveAttribute("data-testid", "coming-up");
    expect(sections[4]).toHaveAttribute("data-testid", "featured-creators");
    expect(sections[5]).toHaveAttribute("data-testid", "landing-pricing");
  });

  it("does not render a <main> tag (root layout provides it)", () => {
    const { container } = render(<LandingPage />);
    expect(container.querySelector("main")).toBeNull();
  });

  it("does not render placeholder content", () => {
    render(<LandingPage />);
    expect(
      screen.queryByText("Welcome to S/NC — a worker-cooperative content platform."),
    ).toBeNull();
  });

  it("is accessible without authentication (no beforeLoad guard)", () => {
    expect(RouteObject).not.toHaveProperty("beforeLoad");
  });

  it("has a loader that pre-fetches landing data", () => {
    expect(RouteObject).toHaveProperty("loader");
  });

  it("passes the loader's Founder config through to the hero and the pricing section", () => {
    mockUseLoaderData.mockReturnValue({
      creators: [],
      recentContent: [],
      plans: [],
      founderConfig: makeMockFounderConfig({ enabled: true }),
      channels: { channels: [], defaultChannelId: null },
      upcomingEvents: [],
    });

    render(<LandingPage />);

    expect(screen.getByTestId("hero-section")).toHaveAttribute("data-founder-enabled", "true");
    expect(screen.getByTestId("landing-pricing")).toHaveAttribute("data-founder-enabled", "true");
  });
});

describe("landing loader", () => {
  interface LandingLoaderData {
    readonly plans: unknown[];
    readonly founderConfig: { readonly enabled: boolean; readonly preferenceOptions: unknown[] };
  }

  const load = (): Promise<LandingLoaderData> =>
    (RouteObject.loader as unknown as () => Promise<LandingLoaderData>)();

  beforeEach(() => {
    mockFetchApiServer.mockReset();
    mockFetchApiServer.mockImplementation(async ({ data }: { data: string }) => {
      if (data === "/api/subscriptions/founder/config") return makeMockFounderConfig({ enabled: true });
      if (data === "/api/subscriptions/plans?type=platform") return { plans: [makeMockPlan()] };
      if (data === "/api/streaming/status") return { channels: [], defaultChannelId: null };
      if (data === "/api/creators?limit=8") return { items: [] };
      if (data === "/api/events/upcoming?limit=5") return { items: [] };
      return { items: [] };
    });
  });

  it("asks Fresh Drops for the featured card plus its whole supporting row", async () => {
    await load();

    expect(mockFetchApiServer).toHaveBeenCalledWith({ data: `/api/content?limit=${RECENT_CONTENT_LIMIT}` });
    expect(RECENT_CONTENT_LIMIT).toBe(5);
  });

  it("fetches the Founder config alongside the plans", async () => {
    const data = await load();

    expect(mockFetchApiServer).toHaveBeenCalledWith({ data: "/api/subscriptions/founder/config" });
    expect(data.founderConfig.enabled).toBe(true);
    expect(data.founderConfig.preferenceOptions.length).toBeGreaterThan(0);
    expect(data.plans).toHaveLength(1);
  });

  it("falls back to a disabled Founder config when that endpoint fails, keeping the rest", async () => {
    mockFetchApiServer.mockImplementation(async ({ data }: { data: string }) => {
      if (data === "/api/subscriptions/founder/config") throw new Error("503");
      if (data === "/api/subscriptions/plans?type=platform") return { plans: [makeMockPlan()] };
      if (data === "/api/streaming/status") return { channels: [], defaultChannelId: null };
      return { items: [] };
    });

    const data = await load();

    expect(data.founderConfig.enabled).toBe(false);
    expect(data.plans).toHaveLength(1);
  });

  it("falls back to a disabled Founder config when the payload is malformed", async () => {
    mockFetchApiServer.mockImplementation(async ({ data }: { data: string }) => {
      if (data === "/api/subscriptions/founder/config") return { enabled: "yes" };
      if (data === "/api/streaming/status") return { channels: [], defaultChannelId: null };
      return { items: [] };
    });

    const data = await load();

    expect(data.founderConfig.enabled).toBe(false);
  });
});
