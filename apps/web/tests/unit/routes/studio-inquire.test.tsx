import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";

import { createRouterMock } from "../../helpers/router-mock.js";
import { extractRoute } from "../../helpers/route-test-utils.js";
import { STUDIO_INQUIRY_COPY } from "../../../src/components/studio/studio-inquiry-copy.js";

// ── Hoisted Mocks ──

const { mockUseLoaderData, mockIsMinimalLaunchMode } = vi.hoisted(() => ({
  mockUseLoaderData: vi.fn(),
  mockIsMinimalLaunchMode: vi.fn(),
}));

vi.mock("@tanstack/react-router", () =>
  createRouterMock({ useLoaderData: mockUseLoaderData }),
);

vi.mock("../../../src/lib/config.js", () => ({
  DEMO_MODE: false,
  features: {},
  isFeatureEnabled: vi.fn(() => true),
  isMinimalLaunchMode: mockIsMinimalLaunchMode,
}));

vi.mock("../../../src/lib/api-server.js", () => ({
  fetchApiServer: vi.fn(),
}));

vi.mock("../../../src/lib/fetch-utils.js", () => ({
  apiMutate: vi.fn(),
  apiGet: vi.fn(),
  throwIfNotOk: vi.fn(),
}));

// ── Component Under Test ──

const { component: StudioInquirePage, route } = extractRoute(
  () => import("../../../src/routes/studio_.inquire.js"),
);

// ── Test Lifecycle ──

beforeEach(() => {
  mockUseLoaderData.mockReturnValue({ freeDemoEnabled: true });
  mockIsMinimalLaunchMode.mockReturnValue(false);
});

// ── Tests ──

describe("StudioInquirePage", () => {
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
        { rel: "canonical", href: "https://s-nc.org/studio/inquire" },
      ]),
    );
  });

  it("leads with a back link to the Studio page above the heading", () => {
    render(<StudioInquirePage />);

    const backLink = screen.getByRole("link", { name: "← Back to S/NC Studio" });
    expect(backLink).toHaveAttribute("href", "/studio");
    const heading = screen.getByRole("heading", { level: 1, name: STUDIO_INQUIRY_COPY.page.heading });
    expect(
      backLink.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("omits the back link on the minimal launch surface, which has no Studio page", () => {
    mockIsMinimalLaunchMode.mockReturnValue(true);

    render(<StudioInquirePage />);

    expect(screen.queryByRole("link", { name: /Back to S\/NC Studio/ })).toBeNull();
    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
  });

  it("renders no em dash anywhere on the page", () => {
    const { container } = render(<StudioInquirePage />);

    expect(container.textContent).not.toContain("\u2014");
  });
});
