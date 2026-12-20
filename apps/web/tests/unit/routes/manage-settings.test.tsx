import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { makeMockCreatorProfileResponse } from "../../helpers/creator-fixtures.js";
import { createRouterMock } from "../../helpers/router-mock.js";
import { extractRouteComponent } from "../../helpers/route-test-utils.js";

// ── Hoisted Mocks ──

const {
  mockUseLoaderData,
  mockFetchCreatorProfile,
  mockUpdateCreatorProfile,
  mockIsFeatureEnabled,
} = vi.hoisted(() => ({
  mockUseLoaderData: vi.fn(),
  mockFetchCreatorProfile: vi.fn(),
  mockUpdateCreatorProfile: vi.fn(),
  mockIsFeatureEnabled: vi.fn(),
}));

vi.mock("@tanstack/react-router", () =>
  createRouterMock({
    getRouteApi: () => ({
      useLoaderData: mockUseLoaderData,
      useParams: () => ({}),
      useRouteContext: () => ({}),
    }),
  }),
);

vi.mock("../../../src/lib/creator.js", () => ({
  fetchCreatorProfile: mockFetchCreatorProfile,
  updateCreatorProfile: mockUpdateCreatorProfile,
  uploadCreatorAvatar: vi.fn(),
  uploadCreatorBanner: vi.fn(),
}));

vi.mock("../../../src/lib/config.js", () => ({
  DEMO_MODE: false,
  features: {},
  isFeatureEnabled: mockIsFeatureEnabled,
}));

// ── Component Under Test ──

const ManageSettingsPage = extractRouteComponent(
  () => import("../../../src/routes/creators/$creatorId/manage/settings.js"),
);

// ── Test Lifecycle ──

/** The manage layout's loader data for `creator`. */
const layoutDataFor = (creator: ReturnType<typeof makeMockCreatorProfileResponse>) => ({
  creator,
  memberRole: "owner",
  isAdmin: false,
  userId: "user-1",
});

const MAYA = makeMockCreatorProfileResponse({
  id: "creator-maya",
  displayName: "Maya",
  handle: "maya",
  bio: "Drummer.",
  socialLinks: [{ platform: "bandcamp", url: "https://maya.bandcamp.com" }],
});
const NOAH = makeMockCreatorProfileResponse({
  id: "creator-noah",
  displayName: "Noah",
  handle: "noah",
  bio: "Bassist.",
});

beforeEach(() => {
  mockIsFeatureEnabled.mockReturnValue(false);
  mockUseLoaderData.mockReturnValue(layoutDataFor(MAYA));
  mockUpdateCreatorProfile.mockResolvedValue(MAYA);
});

// ── Tests ──

describe("ManageSettingsPage", () => {
  it("seeds the form from the manage layout's creator without fetching the profile again", async () => {
    render(<ManageSettingsPage />);

    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1, name: "Settings" })).toBeInTheDocument();
    expect(screen.getByLabelText("Display Name")).toHaveValue("Maya");
    expect(screen.getByLabelText("Handle")).toHaveValue("maya");
    expect(screen.getByLabelText("Bio")).toHaveValue("Drummer.");
    expect(screen.getByText("https://maya.bandcamp.com")).toBeInTheDocument();
    expect(mockFetchCreatorProfile).not.toHaveBeenCalled();
  });

  it("starts over from the new creator when the layout moves to another creator", () => {
    const { rerender } = render(<ManageSettingsPage />);
    expect(screen.getByLabelText("Display Name")).toHaveValue("Maya");

    mockUseLoaderData.mockReturnValue(layoutDataFor(NOAH));
    rerender(<ManageSettingsPage />);

    expect(screen.getByLabelText("Display Name")).toHaveValue("Noah");
    expect(screen.getByLabelText("Bio")).toHaveValue("Bassist.");
    expect(mockFetchCreatorProfile).not.toHaveBeenCalled();
  });

  it("saves the edited fields against the layout's creator", async () => {
    const user = userEvent.setup();
    render(<ManageSettingsPage />);

    await user.clear(screen.getByLabelText("Display Name"));
    await user.type(screen.getByLabelText("Display Name"), "Maya Reyes");
    await user.click(screen.getByRole("button", { name: "Save Changes" }));

    await waitFor(() => {
      expect(mockUpdateCreatorProfile).toHaveBeenCalledWith(
        "creator-maya",
        expect.objectContaining({ displayName: "Maya Reyes", handle: "maya", bio: "Drummer." }),
      );
    });
    expect(await screen.findByRole("status")).toHaveTextContent("Changes saved successfully");
  });
});
