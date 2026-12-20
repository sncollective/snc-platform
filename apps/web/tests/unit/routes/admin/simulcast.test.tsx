import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";

import type { SimulcastDestination } from "@snc/shared";

import { createRouterMock } from "../../../helpers/router-mock.js";
import { extractRouteComponent } from "../../../helpers/route-test-utils.js";

// ── Hoisted Mocks ──

const { mockApiGet } = vi.hoisted(() => ({ mockApiGet: vi.fn() }));

vi.mock("@tanstack/react-router", () => createRouterMock());

vi.mock("../../../../src/lib/fetch-utils.js", () => ({
  apiGet: mockApiGet,
  apiMutate: vi.fn(),
}));

// Class names stand in for the real ones so the test can tell which element carries which
// module class (the processed modules hash their names).
vi.mock("../../../../src/styles/page-heading.module.css", () => ({
  default: { heading: "page-heading" },
}));

vi.mock("../../../../src/routes/admin/simulcast.module.css", () => ({
  default: { page: "page", pageHeader: "page-header", subtitle: "subtitle" },
}));

// ── Component Under Test ──

const SimulcastPage = extractRouteComponent(
  () => import("../../../../src/routes/admin/simulcast.js"),
);

// ── Fixtures ──

function makeDestination(overrides: Partial<SimulcastDestination> = {}): SimulcastDestination {
  return {
    id: "dest-1",
    platform: "twitch",
    label: "S/NC TV on Twitch",
    rtmpUrl: "rtmp://live.twitch.tv/app/snc-key-fragment",
    streamKeyPrefix: "live_sk",
    isActive: true,
    creatorId: null,
    createdAt: "2026-03-01T00:00:00.000Z",
    updatedAt: "2026-03-01T00:00:00.000Z",
    ...overrides,
  };
}

// ── Test Lifecycle ──

beforeEach(() => {
  mockApiGet.mockReset().mockResolvedValue({ destinations: [] });
});

// ── Tests ──

describe("AdminSimulcastPage", () => {
  it("carries the page heading on the h1 alone, with a body-size subtitle beneath it", () => {
    render(<SimulcastPage />);

    const heading = screen.getByRole("heading", { level: 1, name: "Simulcast" });
    // The sibling admin pages put the display type on the h1 itself; wrapping both the
    // title and the subtitle in it is what blew the subtitle up to heading scale.
    expect(heading).toHaveClass("page-heading");
    const subtitle = screen.getByText("Manage external RTMP destinations for S/NC TV simulcasting.");
    expect(subtitle.tagName).toBe("P");
    expect(subtitle).toHaveClass("subtitle");
    expect(subtitle).not.toHaveClass("page-heading");
    expect(heading.parentElement).toContainElement(subtitle);
    expect(heading.nextElementSibling).toBe(subtitle);
  });

  it("states that platform destinations take effect on the live stream at once", async () => {
    render(<SimulcastPage />);

    expect(
      await screen.findByText("Changes to active destinations take effect immediately on the live stream."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Changes apply the next time you start streaming/)).toBeNull();
  });

  it("lists platform destinations with their RTMP URL in the card view as well as the table", async () => {
    mockApiGet.mockResolvedValue({ destinations: [makeDestination()] });

    render(<SimulcastPage />);

    const cards = await screen.findByRole("list", { name: "Simulcast destinations" });
    const card = within(cards).getByRole("listitem", { name: "S/NC TV on Twitch" });
    expect(within(card).getByText("RTMP URL")).toBeInTheDocument();
    expect(within(card).getByText("rtmp://live.twitch.tv/app/snc-key-fragment")).toBeInTheDocument();

    const table = screen.getByRole("table", { name: "Simulcast destinations" });
    expect(within(table).getByText("rtmp://live.twitch.tv/app/snc-key-fragment")).toBeInTheDocument();
  });
});
