import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, renderHook, waitFor } from "@testing-library/react";
import { memo } from "react";
import type { ReactNode } from "react";

import { createAuthMock } from "../../helpers/auth-mock.js";
import { createRouterMock } from "../../helpers/router-mock.js";

// ── Hoisted Mocks ──

const { mockUseSession, mockRouter } = vi.hoisted(() => ({
  mockUseSession: vi.fn(),
  mockRouter: { invalidate: vi.fn() },
}));

vi.mock("../../../src/lib/auth.js", () => createAuthMock({ useSession: mockUseSession }));
vi.mock("@tanstack/react-router", () => createRouterMock({ useRouter: () => mockRouter }));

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

/** The provider wrapping `children`, as the root route mounts it. */
const mount = (serverUserId: string | null, children: ReactNode) => (
  <NotificationProvider serverUserId={serverUserId}>{children}</NotificationProvider>
);

// ── Lifecycle ──

beforeEach(() => {
  FakeWebSocket.instances = [];
  vi.stubGlobal("WebSocket", FakeWebSocket);
  mockUseSession.mockReset();
  mockUseSession.mockReturnValue(signedOut);
  mockRouter.invalidate.mockReset();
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

  it("hands consumers one value object until the count changes, so a memoized child skips re-renders", () => {
    mockUseSession.mockReturnValue(signedIn("user_live"));
    const renders = vi.fn();

    // Reads the context, so only a new context value can get past memo and render it again.
    const MemoConsumer = memo(function MemoConsumer() {
      renders(useNotificationCount());
      return null;
    });
    const children = <MemoConsumer />;

    const { rerender } = render(mount("user_live", children));
    expect(renders).toHaveBeenCalledTimes(1);

    // The provider re-renders with the same children: a parent render, then an unrelated prop
    // change. No new count, so the value is the same object and the consumer is skipped.
    rerender(mount("user_live", children));
    rerender(mount("user_other", children));
    expect(renders).toHaveBeenCalledTimes(1);

    // A real count arrives: a new value, so the consumer renders again with it.
    act(() => FakeWebSocket.latest().reportCount(3));
    expect(renders.mock.calls).toEqual([[null], [3]]);
  });

  it("reads as no live count outside the provider", () => {
    const { result } = renderHook(() => useNotificationCount());

    expect(result.current).toBeNull();
  });
});

describe("NotificationProvider router invalidation", () => {
  it("does not invalidate when hydration confirms the server's guest", () => {
    mockUseSession.mockReturnValue(pending);
    const { rerender } = render(mount(null, <div>content</div>));

    mockUseSession.mockReturnValue(signedOut);
    rerender(mount(null, <div>content</div>));

    expect(mockRouter.invalidate).not.toHaveBeenCalled();
  });

  it("does not invalidate when hydration confirms the server's user", () => {
    mockUseSession.mockReturnValue(pending);
    const { rerender } = render(mount("user-1", <div>content</div>));

    mockUseSession.mockReturnValue(signedIn("user-1"));
    rerender(mount("user-1", <div>content</div>));

    expect(mockRouter.invalidate).not.toHaveBeenCalled();
  });

  it("does not invalidate when the session refetches for the same user", () => {
    mockUseSession.mockReturnValue(signedIn("user-1"));
    const { rerender } = render(mount("user-1", <div>content</div>));

    // Each refetch hands back a new session object for the same user, as a window-focus refetch does.
    for (let refetch = 0; refetch < 2; refetch += 1) {
      mockUseSession.mockReturnValue(signedIn("user-1"));
      rerender(mount("user-1", <div>content</div>));
    }

    expect(mockRouter.invalidate).not.toHaveBeenCalled();
  });

  it("invalidates once per real user change: a sign-in, a switch and a sign-out", () => {
    mockUseSession.mockReturnValue(signedOut);
    const { rerender } = render(mount(null, <div>content</div>));
    expect(mockRouter.invalidate).not.toHaveBeenCalled();

    // Signed out -> signed in: the loaders ran for a guest and must run again for the user.
    mockUseSession.mockReturnValue(signedIn("user-1"));
    rerender(mount(null, <div>content</div>));
    expect(mockRouter.invalidate).toHaveBeenCalledTimes(1);

    // A refetch for that same user is not a change.
    mockUseSession.mockReturnValue(signedIn("user-1"));
    rerender(mount(null, <div>content</div>));
    expect(mockRouter.invalidate).toHaveBeenCalledTimes(1);

    // Signed in -> signed out: the guards must see the guest now.
    mockUseSession.mockReturnValue(signedOut);
    rerender(mount(null, <div>content</div>));
    expect(mockRouter.invalidate).toHaveBeenCalledTimes(2);
  });

  it("invalidates when the live session contradicts the user the server rendered for", () => {
    // The server rendered for this user, but the client session says they are signed out: the
    // loaders ran for the wrong user, so they are re-run even though this is the first settle.
    mockUseSession.mockReturnValue(pending);
    const { rerender } = render(mount("user_server", <div>content</div>));
    expect(mockRouter.invalidate).not.toHaveBeenCalled();

    mockUseSession.mockReturnValue(signedOut);
    rerender(mount("user_server", <div>content</div>));

    expect(mockRouter.invalidate).toHaveBeenCalledTimes(1);
  });

  it("invalidates when the live session names a different signed-in user", () => {
    mockUseSession.mockReturnValue(signedIn("user-1"));
    const { rerender } = render(mount("user-1", <div>content</div>));

    mockUseSession.mockReturnValue(signedIn("user-2"));
    rerender(mount("user-1", <div>content</div>));

    expect(mockRouter.invalidate).toHaveBeenCalledTimes(1);
    expect(FakeWebSocket.instances).toHaveLength(2);
  });
});
