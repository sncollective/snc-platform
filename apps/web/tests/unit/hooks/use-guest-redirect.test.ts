import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";

import { createRouterMock } from "../../helpers/router-mock.js";
import { createAuthMock } from "../../helpers/auth-mock.js";

// ── Hoisted Mocks ──

const { mockUseSession, mockRouter } = vi.hoisted(() => ({
  mockUseSession: vi.fn(),
  // One router instance for the whole test, as `useRouter()` returns in the app.
  mockRouter: { invalidate: vi.fn() },
}));
const mockInvalidate = mockRouter.invalidate;

vi.mock("../../../src/lib/auth.js", () =>
  createAuthMock({ useSession: mockUseSession }),
);

vi.mock("@tanstack/react-router", () => createRouterMock({ useRouter: () => mockRouter }));

// ── Import hook under test (after mocks) ──

import { useGuestRedirect } from "../../../src/hooks/use-guest-redirect.js";
import {
  makeMockSessionResult,
  makeLoggedInSessionResult,
} from "../../helpers/auth-fixtures.js";

// ── Tests ──

describe("useGuestRedirect", () => {
  beforeEach(() => {
    mockUseSession.mockReturnValue(makeMockSessionResult());
    mockInvalidate.mockReset();
  });

  it("leaves the page alone while the session is pending (initial load)", () => {
    mockUseSession.mockReturnValue(
      makeMockSessionResult({ isPending: true, data: null }),
    );

    const { result } = renderHook(() => useGuestRedirect());

    expect(result.current).toBeUndefined();
    expect(mockInvalidate).not.toHaveBeenCalled();
  });

  it("leaves the page alone for a guest", () => {
    mockUseSession.mockReturnValue(
      makeMockSessionResult({ isPending: false, data: null }),
    );

    renderHook(() => useGuestRedirect());

    expect(mockInvalidate).not.toHaveBeenCalled();
  });

  it("re-runs the route guards once a live session appears, so the guard redirects", async () => {
    mockUseSession.mockReturnValue(makeLoggedInSessionResult());

    renderHook(() => useGuestRedirect());

    await waitFor(() => expect(mockInvalidate).toHaveBeenCalledTimes(1));
  });

  it("re-runs the guards when the session flips from guest to signed-in after mount", async () => {
    mockUseSession.mockReturnValue(
      makeMockSessionResult({ isPending: false, data: null }),
    );

    const { rerender } = renderHook(() => useGuestRedirect());
    expect(mockInvalidate).not.toHaveBeenCalled();

    mockUseSession.mockReturnValue(makeLoggedInSessionResult());
    rerender();

    await waitFor(() => expect(mockInvalidate).toHaveBeenCalledTimes(1));
  });

  it("does not re-run the guards for a session refetch that hands back a new object for the same user", async () => {
    mockUseSession.mockReturnValue(makeLoggedInSessionResult());

    const { rerender } = renderHook(() => useGuestRedirect());
    await waitFor(() => expect(mockInvalidate).toHaveBeenCalledTimes(1));

    mockUseSession.mockReturnValue(makeLoggedInSessionResult());
    rerender();

    expect(mockInvalidate).toHaveBeenCalledTimes(1);
  });
});
