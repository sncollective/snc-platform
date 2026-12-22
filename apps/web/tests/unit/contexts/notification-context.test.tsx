import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";

import { createAuthMock } from "../../helpers/auth-mock.js";

// ── Hoisted Mocks ──

const { mockUseSession } = vi.hoisted(() => ({ mockUseSession: vi.fn() }));

vi.mock("../../../src/lib/auth.js", () => createAuthMock({ useSession: mockUseSession }));

// ── Imports (after mocks) ──

import {
  NotificationProvider,
  useNotificationCount,
} from "../../../src/contexts/notification-context.js";

// ── Fake socket ──

/** Records every socket the provider opens and lets a test push messages into the latest one. */
class FakeWebSocket {
  static instances: FakeWebSocket[] = [];

  readonly url: string;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  closed = false;

  constructor(url: string) {
    this.url = url;
    FakeWebSocket.instances.push(this);
  }

  close(): void {
    this.closed = true;
  }

  reportCount(count: number): void {
    this.onmessage?.({ data: JSON.stringify({ type: "notification_count", count }) });
  }

  static latest(): FakeWebSocket {
    const socket = FakeWebSocket.instances.at(-1);
    if (socket === undefined) throw new Error("no socket opened");
    return socket;
  }
}

// ── Fixtures ──

const pending = { data: null, isPending: true, error: null };
const signedOut = { data: null, isPending: false, error: null };
const signedIn = (id: string) => ({
  data: { user: { id, name: "User", email: "u@example.com" }, session: { id: "s" } },
  isPending: false,
  error: null,
});

/** A consumer that records every distinct context value it is handed. */
function Probe({ onValue }: { readonly onValue: (value: unknown) => void }) {
  onValue(useNotificationCount());
  return null;
}

// ── Lifecycle ──

beforeEach(() => {
  FakeWebSocket.instances = [];
  vi.stubGlobal("WebSocket", FakeWebSocket);
  mockUseSession.mockReset();
  mockUseSession.mockReturnValue(signedOut);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

// ── Tests ──

describe("NotificationProvider", () => {
  it("opens the socket for the server-rendered user while the session is still pending", () => {
    mockUseSession.mockReturnValue(pending);

    render(
      <NotificationProvider serverUserId="user_server">
        <div>content</div>
      </NotificationProvider>,
    );

    expect(FakeWebSocket.instances).toHaveLength(1);
    expect(FakeWebSocket.latest().url).toMatch(/\/api\/chat\/ws$/);
  });

  it("opens nothing for a guest and closes the socket when the live session says signed out", () => {
    mockUseSession.mockReturnValue(signedOut);

    const { rerender } = render(
      <NotificationProvider serverUserId="user_server">
        <div>content</div>
      </NotificationProvider>,
    );
    // The live session wins over the server's user.
    expect(FakeWebSocket.instances).toHaveLength(0);

    // Now the session is pending (the socket follows the SSR user), then resolves to a guest.
    mockUseSession.mockReturnValue(pending);
    rerender(
      <NotificationProvider serverUserId="user_server">
        <div>content</div>
      </NotificationProvider>,
    );
    expect(FakeWebSocket.instances).toHaveLength(1);
    const socket = FakeWebSocket.latest();

    mockUseSession.mockReturnValue(signedOut);
    rerender(
      <NotificationProvider serverUserId="user_server">
        <div>content</div>
      </NotificationProvider>,
    );
    expect(socket.closed).toBe(true);
    expect(FakeWebSocket.instances).toHaveLength(1);
  });

  it("follows a client-side sign-in: a new socket for the live user id", () => {
    const { rerender } = render(
      <NotificationProvider serverUserId={null}>
        <div>content</div>
      </NotificationProvider>,
    );
    expect(FakeWebSocket.instances).toHaveLength(0);

    mockUseSession.mockReturnValue(signedIn("user_live"));
    rerender(
      <NotificationProvider serverUserId={null}>
        <div>content</div>
      </NotificationProvider>,
    );

    expect(FakeWebSocket.instances).toHaveLength(1);
  });

  it("reports no live count until the socket sends one, then honours the count it sends, 0 included", async () => {
    mockUseSession.mockReturnValue(signedIn("user_live"));

    const { result } = renderHook(() => useNotificationCount(), {
      wrapper: ({ children }: { readonly children: ReactNode }) => (
        <NotificationProvider serverUserId="user_live">{children}</NotificationProvider>
      ),
    });

    // Nothing reported yet: null, so the bell can fall back to its REST-seeded count.
    expect(result.current).toBeNull();

    act(() => FakeWebSocket.latest().reportCount(3));
    expect(result.current).toBe(3);

    act(() => FakeWebSocket.latest().reportCount(0));
    expect(result.current).toBe(0);

    // Anything that is not a notification count is ignored.
    act(() => FakeWebSocket.latest().onmessage?.({ data: JSON.stringify({ type: "chat", count: 9 }) }));
    act(() => FakeWebSocket.latest().onmessage?.({ data: "not json" }));
    expect(result.current).toBe(0);
  });

  it("resets to no live count when the user changes, so the previous user's count cannot linger", async () => {
    mockUseSession.mockReturnValue(signedIn("user_a"));

    const { result, rerender } = renderHook(() => useNotificationCount(), {
      wrapper: ({ children }: { readonly children: ReactNode }) => (
        <NotificationProvider serverUserId="user_a">{children}</NotificationProvider>
      ),
    });

    act(() => FakeWebSocket.latest().reportCount(7));
    expect(result.current).toBe(7);

    mockUseSession.mockReturnValue(signedIn("user_b"));
    rerender();

    await waitFor(() => expect(result.current).toBeNull());
    expect(FakeWebSocket.instances).toHaveLength(2);
    expect(FakeWebSocket.instances[0]?.closed).toBe(true);
  });

  it("hands consumers the same value object until the count changes", () => {
    mockUseSession.mockReturnValue(signedIn("user_live"));
    const seen: unknown[] = [];

    const { rerender } = render(
      <NotificationProvider serverUserId="user_live">
        <Probe onValue={(value) => seen.push(value)} />
      </NotificationProvider>,
    );
    rerender(
      <NotificationProvider serverUserId="user_live">
        <Probe onValue={(value) => seen.push(value)} />
      </NotificationProvider>,
    );

    expect(seen.length).toBeGreaterThanOrEqual(2);
    expect(seen.every((value) => value === seen[0])).toBe(true);
  });

  it("reads as no live count outside the provider", () => {
    const { result } = renderHook(() => useNotificationCount());

    expect(result.current).toBeNull();
  });
});
