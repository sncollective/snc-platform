import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";

import { createRouterMock } from "../../helpers/router-mock.js";
import { extractRouteComponent } from "../../helpers/route-test-utils.js";
import { RouteVoiceScope } from "../../../src/lib/route-voice/route-voice.js";
import { STUDIO_INQUIRY_COPY } from "../../../src/components/studio/studio-inquiry-copy.js";

// ── Hoisted Mocks ──

const { mockIsFeatureEnabled } = vi.hoisted(() => ({
  mockIsFeatureEnabled: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => createRouterMock());

vi.mock("../../../src/lib/config.js", () => ({
  DEMO_MODE: false,
  features: {},
  isFeatureEnabled: mockIsFeatureEnabled,
  isMinimalLaunchMode: () => false,
}));

vi.mock("../../../src/lib/fetch-utils.js", () => ({
  apiMutate: vi.fn(),
  apiGet: vi.fn(),
  throwIfNotOk: vi.fn(),
}));

// ── Component Under Test ──

const StudioPage = extractRouteComponent(() => import("../../../src/routes/studio.js"));

// ── Test Lifecycle ──

beforeEach(() => {
  mockIsFeatureEnabled.mockReturnValue(true);
});

// ── Tests ──

describe("StudioPage", () => {
  it("renders the studio hero heading when booking feature is enabled", () => {
    render(<StudioPage />);

    expect(
      screen.getByRole("heading", { level: 1, name: "S/NC Studio" }),
    ).toBeInTheDocument();
  });

  it("renders all 3 studio service section headings when booking feature is enabled", () => {
    render(<StudioPage />);

    expect(
      screen.getByRole("heading", { level: 2, name: "Recording, Mixing & Mastering" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Audio & Podcast Production" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Live & Field Recording" }),
    ).toBeInTheDocument();
  });

  it("renders the Equipment section when booking feature is enabled", () => {
    render(<StudioPage />);

    expect(screen.getByRole("heading", { name: "Equipment" })).toBeInTheDocument();
  });

  it("links to the standalone inquiry page instead of embedding the form inline", () => {
    render(<StudioPage />);

    expect(
      screen.getByRole("heading", { level: 2, name: STUDIO_INQUIRY_COPY.heading }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Submit a Studio inquiry" }),
    ).toHaveAttribute("href", "/studio/inquire");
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
