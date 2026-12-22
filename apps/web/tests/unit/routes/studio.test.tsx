import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";

import type { StudioConfigResponse } from "@snc/shared";

import { createRouterMock } from "../../helpers/router-mock.js";
import { extractRoute } from "../../helpers/route-test-utils.js";
import { RouteVoiceScope } from "../../../src/lib/route-voice/route-voice.js";
import { STUDIO_INQUIRY_COPY } from "../../../src/components/studio/studio-inquiry-copy.js";
import { STUDIO_HERO } from "../../../src/components/studio/studio-page-content.js";

// ── Hoisted Mocks ──

const { mockIsFeatureEnabled, mockUseLoaderData, mockFetchApiServer } = vi.hoisted(() => ({
  mockIsFeatureEnabled: vi.fn(),
  mockUseLoaderData: vi.fn(),
  mockFetchApiServer: vi.fn(),
}));

vi.mock("@tanstack/react-router", () =>
  createRouterMock({ useLoaderData: mockUseLoaderData }),
);

vi.mock("../../../src/lib/config.js", () => ({
  DEMO_MODE: false,
  features: {},
  isFeatureEnabled: mockIsFeatureEnabled,
  isMinimalLaunchMode: () => false,
}));

vi.mock("../../../src/lib/api-server.js", () => ({
  fetchApiServer: mockFetchApiServer,
}));

vi.mock("../../../src/lib/fetch-utils.js", () => ({
  apiMutate: vi.fn(),
  apiGet: vi.fn(),
  throwIfNotOk: vi.fn(),
}));

// ── Component Under Test ──

const { component: StudioPage, route } = extractRoute(
  () => import("../../../src/routes/studio.js"),
);

const loader = (): Promise<StudioConfigResponse> =>
  (route.loader as unknown as () => Promise<StudioConfigResponse>)();

// ── Test Lifecycle ──

beforeEach(() => {
  mockIsFeatureEnabled.mockReturnValue(true);
  mockUseLoaderData.mockReturnValue(undefined);
});

// ── Tests ──

describe("StudioPage", () => {
  it("preloads the Newsreader latin face it is set in, beside its canonical link", () => {
    const head = (route.head as unknown as () => { links: readonly Record<string, string>[] })();

    expect(head.links).toEqual(
      expect.arrayContaining([
        {
          rel: "preload",
          href: expect.stringContaining("newsreader-latin-wght-normal"),
          as: "font",
          type: "font/woff2",
          crossOrigin: "anonymous",
        },
        { rel: "canonical", href: "https://s-nc.org/studio" },
      ]),
    );
  });

  it("renders the studio hero heading when booking feature is enabled", () => {
    render(<StudioPage />);

    expect(
      screen.getByRole("heading", { level: 1, name: "S/NC Studio" }),
    ).toBeInTheDocument();
  });

  it("places a Submit a Studio inquiry link at both the top and the bottom of the page", () => {
    render(<StudioPage />);

    const links = screen.getAllByRole("link", { name: "Submit a Studio inquiry" });
    expect(links).toHaveLength(2);
    for (const link of links) {
      expect(link).toHaveAttribute("href", "/studio/inquire");
    }

    const hero = screen.getByRole("heading", { level: 1, name: "S/NC Studio" }).closest("section");
    expect(within(hero as HTMLElement).getByRole("link", { name: "Submit a Studio inquiry" })).toBe(
      links[0],
    );
    const bottomBand = screen
      .getByRole("heading", { level: 2, name: STUDIO_INQUIRY_COPY.heading })
      .closest("section");
    expect(within(bottomBand as HTMLElement).getByRole("link", { name: "Submit a Studio inquiry" })).toBe(
      links[1],
    );
    expect(hero!.compareDocumentPosition(bottomBand!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("highlights the free demo offer only while the studio config reports it is open", () => {
    mockUseLoaderData.mockReturnValue({ freeDemoEnabled: true } satisfies StudioConfigResponse);
    const { unmount } = render(<StudioPage />);
    expect(screen.getByText(STUDIO_HERO.freeDemoNote.text)).toBeInTheDocument();
    unmount();

    mockUseLoaderData.mockReturnValue({ freeDemoEnabled: false } satisfies StudioConfigResponse);
    render(<StudioPage />);
    expect(screen.queryByText(STUDIO_HERO.freeDemoNote.text)).not.toBeInTheDocument();
  });

  it("falls back to showing the free demo offer when loader data is unavailable", () => {
    mockUseLoaderData.mockReturnValue(undefined);

    render(<StudioPage />);

    expect(screen.getByText(STUDIO_HERO.freeDemoNote.text)).toBeInTheDocument();
  });

  it("renders the four service cards and no hourly rates or dollar figures", () => {
    const { container } = render(<StudioPage />);

    const cardTitles = [
      "Recording, Mixing & Mastering",
      "Audio & Podcast Production",
      "Live Field Recording",
      "Video, Photography & Release Support",
    ];
    for (const title of cardTitles) {
      expect(screen.getByRole("heading", { level: 3, name: title })).toBeInTheDocument();
    }
    expect(container.textContent).not.toMatch(/\$\s?\d/);
    expect(screen.getByRole("heading", { level: 3, name: "How pricing works" })).toBeInTheDocument();
  });

  it("composes the carousel, philosophy, session steps, selected work, gear list and team", () => {
    render(<StudioPage />);

    expect(
      screen.getByRole("region", { name: "S/NC Studio photos" }),
    ).toHaveAttribute("aria-roledescription", "carousel");
    expect(
      screen.getByRole("heading", { level: 2, name: "Audio Production Philosophy" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Draft / TBD")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "How a session works" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Selected Work" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Gear List" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Studio Team" })).toBeInTheDocument();
  });

  it("renders no em dash anywhere on the page", () => {
    const { container } = render(<StudioPage />);

    expect(container.textContent).not.toContain("\u2014");
  });

  it("links to the standalone inquiry page instead of embedding the form inline", () => {
    render(<StudioPage />);

    expect(
      screen.getByRole("heading", { level: 2, name: STUDIO_INQUIRY_COPY.heading }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: STUDIO_INQUIRY_COPY.submit })).not.toBeInTheDocument();
  });

  it("keeps the Coming Soon render inside the Studio route boundary", () => {
    mockIsFeatureEnabled.mockImplementation((flag: string) => flag !== "booking");

    render(
      <RouteVoiceScope routeDefault="studio">
        <StudioPage />
      </RouteVoiceScope>,
    );

    const heading = screen.getByRole("heading", { level: 1, name: "Studio — Coming Soon" });
    expect(heading).toBeInTheDocument();
    expect(heading.closest("[data-route]")).toHaveAttribute("data-route", "studio");
    expect(screen.getByRole("link", { name: "Submit a Studio inquiry" })).toHaveAttribute(
      "href",
      "/studio/inquire",
    );
    expect(screen.getByRole("link", { name: "Back to Home" })).toHaveAttribute("href", "/");
  });
});

describe("StudioPage loader", () => {
  it("loads the studio config from the API before the page renders", async () => {
    const config: StudioConfigResponse = { freeDemoEnabled: false };
    mockFetchApiServer.mockResolvedValue(config);

    await expect(loader()).resolves.toEqual(config);
    expect(mockFetchApiServer).toHaveBeenCalledWith({ data: "/api/studio/config" });
  });

  it("falls back to the free demo offer when the studio config cannot be loaded", async () => {
    mockFetchApiServer.mockRejectedValue(new Error("api unreachable"));

    await expect(loader()).resolves.toEqual({ freeDemoEnabled: true });
  });
});
