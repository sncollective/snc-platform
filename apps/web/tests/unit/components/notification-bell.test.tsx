import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

import type { useNotifications as realUseNotifications } from "../../../src/hooks/use-notifications.js";

// ── Hoisted Mocks ──

const { mockUseNotificationCount, mockUseNotifications } = vi.hoisted(() => ({
  mockUseNotificationCount: vi.fn(),
  mockUseNotifications: vi.fn(),
}));

vi.mock("../../../src/contexts/notification-context.js", () => ({
  useNotificationCount: mockUseNotificationCount,
}));

vi.mock("../../../src/hooks/use-notifications.js", () => ({
  useNotifications: mockUseNotifications,
}));

// ── Component under test (after mocks) ──

import { NotificationBell } from "../../../src/components/notification-bell.js";

// ── Fixtures ──

const restSeeded = (initialCount: number): ReturnType<typeof realUseNotifications> => ({
  notifications: [],
  isLoading: false,
  initialCount,
  fetchNotifications: vi.fn(async () => {}),
  markRead: vi.fn(async () => {}),
  markAllRead: vi.fn(async () => {}),
});

const badge = (): HTMLElement | null =>
  screen.queryByRole("button", { name: /Notifications/ })?.querySelector("span[aria-hidden='true']") ?? null;

beforeEach(() => {
  vi.clearAllMocks();
  mockUseNotifications.mockReturnValue(restSeeded(0));
  mockUseNotificationCount.mockReturnValue(null);
});

describe("NotificationBell", () => {
  it("shows no badge for a user with nothing unread", () => {
    render(<NotificationBell />);

    expect(screen.getByRole("button", { name: "Notifications" })).toBeInTheDocument();
    expect(badge()).toBeNull();
  });

  it("falls back to the REST-seeded count while the socket has reported nothing", () => {
    mockUseNotifications.mockReturnValue(restSeeded(3));

    render(<NotificationBell />);

    expect(badge()).toHaveTextContent("3");
    expect(screen.getByRole("button", { name: "Notifications, 3 unread" })).toBeInTheDocument();
  });

  it("prefers the live count once the socket reports one", () => {
    mockUseNotifications.mockReturnValue(restSeeded(3));
    mockUseNotificationCount.mockReturnValue(5);

    render(<NotificationBell />);

    expect(badge()).toHaveTextContent("5");
  });

  it("clears the badge when the socket reports 0, however many the REST seed counted", () => {
    mockUseNotifications.mockReturnValue(restSeeded(3));
    mockUseNotificationCount.mockReturnValue(0);

    render(<NotificationBell />);

    expect(badge()).toBeNull();
    expect(screen.getByRole("button", { name: "Notifications" })).toBeInTheDocument();
  });

  it("caps the badge at 99+", () => {
    mockUseNotificationCount.mockReturnValue(140);

    render(<NotificationBell />);

    expect(badge()).toHaveTextContent("99+");
  });
});
