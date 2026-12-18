import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { NOTIFICATION_EVENT_TYPES, type NotificationPreference } from "@snc/shared";

import { extractRoute } from "../../helpers/route-test-utils.js";
import { createRouterMock } from "../../helpers/router-mock.js";

// ── Hoisted Mocks ──

const { mockUseLoaderData, mockApiMutate } = vi.hoisted(() => ({
  mockUseLoaderData: vi.fn(),
  mockApiMutate: vi.fn(),
}));

vi.mock("@tanstack/react-router", () =>
  createRouterMock({ useLoaderData: mockUseLoaderData, redirect: vi.fn() }),
);
vi.mock("../../../src/lib/api-server.js", () => ({
  fetchAuthStateServer: vi.fn(),
  fetchApiServer: vi.fn(),
}));
vi.mock("../../../src/lib/fetch-utils.js", () => ({
  apiMutate: mockApiMutate,
}));

const { component: NotificationPreferencesPage } = extractRoute(
  () => import("../../../src/routes/settings/notifications.js"),
);

const ALL_PREFS: NotificationPreference[] = NOTIFICATION_EVENT_TYPES.map((eventType) => ({
  eventType,
  channel: "email",
  enabled: true,
}));

beforeEach(() => {
  vi.clearAllMocks();
  mockUseLoaderData.mockReturnValue({ preferences: ALL_PREFS });
  mockApiMutate.mockResolvedValue({ ok: true });
});

describe("NotificationPreferencesPage", () => {
  it("renders human-readable labels for every notification event type including channel_go_live", () => {
    render(<NotificationPreferencesPage />);

    expect(screen.getByText("Creator goes live")).toBeInTheDocument();
    expect(screen.getByText("New content published")).toBeInTheDocument();
    expect(screen.getByText("Channel goes live")).toBeInTheDocument();
    expect(screen.queryByText("channel_go_live")).not.toBeInTheDocument();
    expect(screen.queryByText("go_live")).not.toBeInTheDocument();
    expect(screen.queryByText("new_content")).not.toBeInTheDocument();
  });

  it("toggles a preference and persists via PUT /api/me/notifications", async () => {
    render(<NotificationPreferencesPage />);

    const toggles = screen.getAllByRole("button");
    expect(toggles).toHaveLength(NOTIFICATION_EVENT_TYPES.length);
    const channelToggle = toggles[2]!;
    expect(channelToggle).toHaveAttribute("aria-pressed", "true");
    expect(channelToggle).toHaveTextContent("On");

    await userEvent.click(channelToggle);

    await waitFor(() =>
      expect(mockApiMutate).toHaveBeenCalledWith("/api/me/notifications", {
        method: "PUT",
        body: { eventType: "channel_go_live", channel: "email", enabled: false },
      }),
    );
    expect(channelToggle).toHaveAttribute("aria-pressed", "false");
    expect(channelToggle).toHaveTextContent("Off");
  });

  it("reverts toggle state when the mutation fails", async () => {
    mockApiMutate.mockRejectedValueOnce(new Error("Network error"));
    render(<NotificationPreferencesPage />);

    const firstToggle = screen.getAllByRole("button")[0]!;
    expect(firstToggle).toHaveAttribute("aria-pressed", "true");

    await userEvent.click(firstToggle);

    await waitFor(() => expect(firstToggle).toHaveAttribute("aria-pressed", "true"));
    expect(firstToggle).toHaveTextContent("On");
  });
});
