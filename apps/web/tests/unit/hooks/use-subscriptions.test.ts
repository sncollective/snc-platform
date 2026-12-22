import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";

import { createAuthMock } from "../../helpers/auth-mock.js";

// ── Hoisted Mocks ──

const { mockUseSession, mockFetchMySubscriptions } = vi.hoisted(() => ({
  mockUseSession: vi.fn(),
  mockFetchMySubscriptions: vi.fn(),
}));

vi.mock("../../../src/lib/auth.js", () =>
  createAuthMock({ useSession: mockUseSession }),
);

vi.mock("../../../src/lib/subscription.js", () => ({
  fetchMySubscriptions: mockFetchMySubscriptions,
}));

// ── Import hook under test (after mocks) ──

import { useSubscriptions } from "../../../src/hooks/use-subscriptions.js";
import {
  makeMockSessionResult,
  makeLoggedInSessionResult,
} from "../../helpers/auth-fixtures.js";
import { makeMockUserSubscription } from "../../helpers/subscription-fixtures.js";

// ── Tests ──

describe("useSubscriptions", () => {
  beforeEach(() => {
    mockUseSession.mockReturnValue(makeMockSessionResult());
    mockFetchMySubscriptions.mockReset();
  });

  it("returns [] when session.data is null", () => {
    mockUseSession.mockReturnValue(
      makeMockSessionResult({ data: null, isPending: false }),
    );

    const { result } = renderHook(() => useSubscriptions());

    expect(result.current).toEqual([]);
    expect(mockFetchMySubscriptions).not.toHaveBeenCalled();
  });

  it("fetches subscriptions when session.data is set and returns result", async () => {
    const sub = makeMockUserSubscription();
    mockFetchMySubscriptions.mockResolvedValue([sub]);
    mockUseSession.mockReturnValue(makeLoggedInSessionResult());

    const { result } = renderHook(() => useSubscriptions());

    await waitFor(() => {
      expect(result.current).toEqual([sub]);
    });

    expect(mockFetchMySubscriptions).toHaveBeenCalledTimes(1);
  });

  it("clears to [] when session changes from authenticated to null", async () => {
    const sub = makeMockUserSubscription();
    mockFetchMySubscriptions.mockResolvedValue([sub]);
    mockUseSession.mockReturnValue(makeLoggedInSessionResult());

    const { result, rerender } = renderHook(() => useSubscriptions());

    await waitFor(() => {
      expect(result.current).toEqual([sub]);
    });

    // Session changes to null (logout)
    mockUseSession.mockReturnValue(
      makeMockSessionResult({ data: null, isPending: false }),
    );
    rerender();

    await waitFor(() => {
      expect(result.current).toEqual([]);
    });
  });

  it("fetches when session changes from null to authenticated", async () => {
    const sub = makeMockUserSubscription();
    mockFetchMySubscriptions.mockResolvedValue([sub]);

    // Start unauthenticated
    mockUseSession.mockReturnValue(
      makeMockSessionResult({ data: null, isPending: false }),
    );

    const { result, rerender } = renderHook(() => useSubscriptions());

    expect(result.current).toEqual([]);
    expect(mockFetchMySubscriptions).not.toHaveBeenCalled();

    // Session arrives
    mockUseSession.mockReturnValue(makeLoggedInSessionResult());
    rerender();

    await waitFor(() => {
      expect(result.current).toEqual([sub]);
    });

    expect(mockFetchMySubscriptions).toHaveBeenCalledTimes(1);
  });

  it("clears the previous user's subscriptions at once when the session switches straight to another user", async () => {
    const mine = makeMockUserSubscription({ id: "sub_mine", userId: "user_test123" });
    const theirs = makeMockUserSubscription({ id: "sub_theirs", userId: "user_other" });
    mockFetchMySubscriptions.mockResolvedValueOnce([mine]);
    mockUseSession.mockReturnValue(makeLoggedInSessionResult());

    const { result, rerender } = renderHook(() => useSubscriptions());
    await waitFor(() => expect(result.current).toEqual([mine]));

    // The next user's request is still in flight: nothing of the previous user's is on screen.
    let resolve: (subs: ReturnType<typeof makeMockUserSubscription>[]) => void = () => {};
    mockFetchMySubscriptions.mockReturnValue(
      new Promise((done) => {
        resolve = done;
      }),
    );
    mockUseSession.mockReturnValue(makeLoggedInSessionResult({ id: "user_other" }));
    rerender();

    expect(result.current).toEqual([]);

    resolve([theirs]);

    await waitFor(() => expect(result.current).toEqual([theirs]));
  });

  it("leaves the list empty when the previous user's list was cleared and the new user's fetch fails", async () => {
    const mine = makeMockUserSubscription({ id: "sub_mine", userId: "user_test123" });
    mockFetchMySubscriptions.mockResolvedValueOnce([mine]);
    mockUseSession.mockReturnValue(makeLoggedInSessionResult());

    const { result, rerender } = renderHook(() => useSubscriptions());
    await waitFor(() => expect(result.current).toEqual([mine]));

    mockFetchMySubscriptions.mockRejectedValue(new Error("Forbidden"));
    mockUseSession.mockReturnValue(makeLoggedInSessionResult({ id: "user_other" }));
    rerender();

    await waitFor(() => expect(mockFetchMySubscriptions).toHaveBeenCalledTimes(2));
    expect(result.current).toEqual([]);
  });

  it("shares one request between every consumer mounted for the same user", async () => {
    const sub = makeMockUserSubscription();
    let resolve: (subs: ReturnType<typeof makeMockUserSubscription>[]) => void = () => {};
    mockFetchMySubscriptions.mockReturnValue(
      new Promise((done) => {
        resolve = done;
      }),
    );
    mockUseSession.mockReturnValue(makeLoggedInSessionResult());

    // A page and two sections inside it all read subscriptions in the same commit.
    const page = renderHook(() => useSubscriptions());
    const hero = renderHook(() => useSubscriptions());
    const pricing = renderHook(() => useSubscriptions());

    expect(mockFetchMySubscriptions).toHaveBeenCalledTimes(1);

    resolve([sub]);

    await waitFor(() => {
      expect(page.result.current).toEqual([sub]);
      expect(hero.result.current).toEqual([sub]);
      expect(pricing.result.current).toEqual([sub]);
    });
    expect(mockFetchMySubscriptions).toHaveBeenCalledTimes(1);
  });

  it("does not abort a shared request while another consumer still waits on it", async () => {
    mockFetchMySubscriptions.mockReturnValue(new Promise(() => {}));
    mockUseSession.mockReturnValue(makeLoggedInSessionResult());

    const first = renderHook(() => useSubscriptions());
    const second = renderHook(() => useSubscriptions());
    expect(mockFetchMySubscriptions).toHaveBeenCalledTimes(1);

    // One consumer goes away; the other still needs the answer.
    second.unmount();

    expect(mockFetchMySubscriptions.mock.calls[0]?.[0]?.aborted).toBe(false);

    first.unmount();
    // The last consumer leaving releases the request.
    expect(mockFetchMySubscriptions.mock.calls[0]?.[0]?.aborted).toBe(true);
  });

  it("fetches afresh for a consumer that mounts after the shared request settled", async () => {
    const sub = makeMockUserSubscription();
    mockFetchMySubscriptions.mockResolvedValue([sub]);
    mockUseSession.mockReturnValue(makeLoggedInSessionResult());

    const first = renderHook(() => useSubscriptions());
    await waitFor(() => expect(first.result.current).toEqual([sub]));
    first.unmount();

    // Navigating to another page that reads subscriptions: the result is not cached across mounts.
    const next = renderHook(() => useSubscriptions());

    await waitFor(() => expect(next.result.current).toEqual([sub]));
    expect(mockFetchMySubscriptions).toHaveBeenCalledTimes(2);
  });

  it("calls AbortController.abort() on cleanup when session changes", async () => {
    const abortSpy = vi.fn();
    const originalAbortController = globalThis.AbortController;
    globalThis.AbortController = class MockAbortController {
      readonly signal = {} as AbortSignal;
      abort = abortSpy;
    } as unknown as typeof AbortController;

    // Provide a fetch that never resolves, so the effect is still in-flight
    mockFetchMySubscriptions.mockReturnValue(new Promise(() => {}));
    mockUseSession.mockReturnValue(makeLoggedInSessionResult());

    const { rerender } = renderHook(() => useSubscriptions());

    // Change session to trigger cleanup of the previous effect
    mockUseSession.mockReturnValue(
      makeMockSessionResult({ data: null, isPending: false }),
    );

    act(() => {
      rerender();
    });

    expect(abortSpy).toHaveBeenCalledTimes(1);

    globalThis.AbortController = originalAbortController;
  });
});
