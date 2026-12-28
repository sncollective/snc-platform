import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";

import { makeMockUser } from "../../helpers/auth-fixtures.js";
import { setupFetchMock } from "../../helpers/fetch-mock.js";

// ── Hoisted Mocks ──

const { mockUseSession } = vi.hoisted(() => ({ mockUseSession: vi.fn() }));

vi.mock("better-auth/react", () => ({
  createAuthClient: vi.fn(() => ({
    useSession: mockUseSession,
    signIn: { email: vi.fn() },
    signUp: { email: vi.fn() },
    signOut: vi.fn(),
  })),
}));

// ── Imports (after mocks) ──

import {
  AuthExtrasProvider,
  NO_EXTRAS,
  useAuthExtras,
} from "../../../src/contexts/auth-extras-context.js";
import type { AuthState } from "../../../src/lib/auth.js";

// ── Fixtures ──

const SERVER_FOUNDER: AuthState = {
  user: makeMockUser({ name: "Server User" }),
  roles: ["stakeholder"],
  isPatron: true,
  isFounder: true,
  founderSince: "2026-12-01T12:00:00.000Z",
  adminMfaRequired: false,
};

const SESSION = { id: "session_1", userId: "user_test123", token: "tok", expiresAt: "2026-02-01T00:00:00Z" };

const signedIn = (user: typeof SERVER_FOUNDER.user = null) => ({
  data: { user: user ?? makeMockUser(), session: SESSION },
  isPending: false,
  error: null,
});

const pending = { data: null, isPending: true, error: null };

const signedOut = { data: null, isPending: false, error: null };

const FOUNDER_EXTRAS = {
  roles: ["stakeholder"],
  isPatron: true,
  isFounder: true,
  founderSince: "2026-12-01T12:00:00.000Z",
  adminMfaRequired: false,
};

const meResponse = (overrides: Record<string, unknown> = {}): Response =>
  new Response(
    JSON.stringify({ user: makeMockUser(), roles: [], isPatron: false, isFounder: false, founderSince: null, ...overrides }),
    { status: 200 },
  );

/** A `/api/me` the test resolves by hand, to inspect the in-flight window. */
const deferredMe = (): { promise: Promise<Response>; resolve: (response: Response) => void } => {
  let resolve: (response: Response) => void = () => {};
  const promise = new Promise<Response>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};

const wrapper = (serverAuth?: AuthState) =>
  function Wrapper({ children }: { readonly children: ReactNode }) {
    return <AuthExtrasProvider {...(serverAuth !== undefined && { serverAuth })}>{children}</AuthExtrasProvider>;
  };

// ── Lifecycle ──

const { getMockFetch } = setupFetchMock();

beforeEach(() => {
  mockUseSession.mockReset();
  mockUseSession.mockReturnValue(signedOut);
  getMockFetch().mockReset();
  getMockFetch().mockResolvedValue(meResponse());
});

// ── Tests ──

describe("useAuthExtras without a provider", () => {
  it("shows the guest extras and fetches nothing for a guest", () => {
    const { result } = renderHook(() => useAuthExtras());

    expect(result.current).toEqual(NO_EXTRAS);
    expect(getMockFetch()).not.toHaveBeenCalled();
  });

  it("fetches /api/me once for a session and shows the result", async () => {
    mockUseSession.mockReturnValue(signedIn());
    getMockFetch().mockResolvedValue(meResponse({ roles: ["stakeholder"], isPatron: true }));

    const { result } = renderHook(() => useAuthExtras());

    await waitFor(() => {
      expect(result.current).toEqual({
        roles: ["stakeholder"],
        isPatron: true,
        isFounder: false,
        founderSince: null,
        adminMfaRequired: false,
      });
    });
    expect(getMockFetch()).toHaveBeenCalledTimes(1);
    expect(getMockFetch()).toHaveBeenCalledWith("/api/me", { credentials: "include" });
  });

  it("does not refetch when the session object is replaced for the same user", async () => {
    mockUseSession.mockReturnValue(signedIn());
    const { result, rerender } = renderHook(() => useAuthExtras());

    await waitFor(() => expect(getMockFetch()).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(result.current.isPatron).toBe(false));

    // A window-focus refetch hands back a new session object for the same user.
    mockUseSession.mockReturnValue(signedIn());
    rerender();

    expect(getMockFetch()).toHaveBeenCalledTimes(1);
  });

  it("falls back to the guest extras when /api/me fails", async () => {
    mockUseSession.mockReturnValue(signedIn());
    getMockFetch().mockRejectedValue(new Error("Network error"));

    const { result } = renderHook(() => useAuthExtras());

    await waitFor(() => expect(getMockFetch()).toHaveBeenCalledTimes(1));
    expect(result.current).toEqual(NO_EXTRAS);
  });
});

describe("AuthExtrasProvider", () => {
  it("shows the server-rendered extras from the first render while the session is pending", () => {
    mockUseSession.mockReturnValue(pending);

    const { result } = renderHook(() => useAuthExtras(), { wrapper: wrapper(SERVER_FOUNDER) });

    expect(result.current).toEqual(FOUNDER_EXTRAS);
  });

  it("starts /api/me for the seeded user before the session resolves, and holds the seed until it settles", async () => {
    mockUseSession.mockReturnValue(pending);
    const me = deferredMe();
    getMockFetch().mockReturnValue(me.promise);

    const { result } = renderHook(() => useAuthExtras(), { wrapper: wrapper(SERVER_FOUNDER) });
    expect(getMockFetch()).toHaveBeenCalledTimes(1);

    // The session resolves to the same user while the request is still in flight.
    mockUseSession.mockReturnValue(signedIn(SERVER_FOUNDER.user));
    await act(async () => {});

    // In flight: still the server's Founder extras, never the guest's.
    expect(result.current).toEqual(FOUNDER_EXTRAS);
    expect(getMockFetch()).toHaveBeenCalledTimes(1);

    await act(async () => {
      me.resolve(meResponse({ user: SERVER_FOUNDER.user, roles: [], isPatron: false, isFounder: false }));
    });

    // Settled: the live extras replace the seed.
    expect(result.current).toEqual(NO_EXTRAS);
  });

  it("keeps matching seeded extras stable without an extra render or session-settling refetch", async () => {
    mockUseSession.mockReturnValue(pending);
    const me = deferredMe();
    getMockFetch().mockReturnValue(me.promise);
    let renderCount = 0;

    const { result, rerender } = renderHook(() => {
      renderCount += 1;
      return useAuthExtras();
    }, { wrapper: wrapper(SERVER_FOUNDER) });
    const initialExtras = result.current;
    expect(renderCount).toBe(1);

    await act(async () => {
      me.resolve(meResponse({ user: SERVER_FOUNDER.user, ...FOUNDER_EXTRAS }));
    });

    expect(result.current).toBe(initialExtras);
    expect(renderCount).toBe(1);

    mockUseSession.mockReturnValue(signedIn(SERVER_FOUNDER.user));
    rerender();

    expect(result.current).toBe(initialExtras);
    expect(renderCount).toBe(2);
    expect(getMockFetch()).toHaveBeenCalledTimes(1);
  });

  it("refetches and settles if the seed is removed after a seed-matched verification", async () => {
    mockUseSession.mockReturnValue(pending);
    const firstMe = deferredMe();
    getMockFetch()
      .mockReturnValueOnce(firstMe.promise)
      .mockImplementation(async () => meResponse({ user: SERVER_FOUNDER.user, ...FOUNDER_EXTRAS }));
    let serverAuth: AuthState | undefined = SERVER_FOUNDER;
    const seedWrapper = ({ children }: { readonly children: ReactNode }) => (
      <AuthExtrasProvider {...(serverAuth !== undefined && { serverAuth })}>{children}</AuthExtrasProvider>
    );

    const { result, rerender } = renderHook(() => useAuthExtras(), { wrapper: seedWrapper });
    await act(async () => {
      firstMe.resolve(meResponse({ user: SERVER_FOUNDER.user, ...FOUNDER_EXTRAS }));
    });

    mockUseSession.mockReturnValue(signedIn(SERVER_FOUNDER.user));
    rerender();
    expect(getMockFetch()).toHaveBeenCalledTimes(1);

    serverAuth = undefined;
    rerender();

    await waitFor(() => expect(getMockFetch()).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(result.current).toEqual(FOUNDER_EXTRAS));
  });

  it("fetches again when the same user signs out and back in after a seed-matched verification", async () => {
    mockUseSession.mockReturnValue(signedIn(SERVER_FOUNDER.user));
    const firstMe = deferredMe();
    getMockFetch()
      .mockReturnValueOnce(firstMe.promise)
      .mockImplementation(async () => meResponse({ user: SERVER_FOUNDER.user, ...FOUNDER_EXTRAS }));

    const { result, rerender } = renderHook(() => useAuthExtras(), { wrapper: wrapper(SERVER_FOUNDER) });
    await act(async () => {
      firstMe.resolve(meResponse({ user: SERVER_FOUNDER.user, ...FOUNDER_EXTRAS }));
    });
    expect(getMockFetch()).toHaveBeenCalledTimes(1);

    mockUseSession.mockReturnValue(signedOut);
    rerender();
    expect(result.current).toBe(NO_EXTRAS);

    mockUseSession.mockReturnValue(signedIn(SERVER_FOUNDER.user));
    rerender();

    await waitFor(() => expect(getMockFetch()).toHaveBeenCalledTimes(2));
    expect(result.current).toEqual(FOUNDER_EXTRAS);
  });

  it.each([false, true])(
    "refreshes adminMfaRequired when the same user's twoFactorEnabled starts as %s",
    async (initialTwoFactorEnabled) => {
      const user = makeMockUser({ twoFactorEnabled: initialTwoFactorEnabled });
      const nextUser = { ...user, twoFactorEnabled: !initialTwoFactorEnabled };
      const initialAdminMfaRequired = !initialTwoFactorEnabled;
      const nextAdminMfaRequired = initialTwoFactorEnabled;
      mockUseSession.mockReturnValue(signedIn(user));
      getMockFetch()
        .mockResolvedValueOnce(meResponse({
          user,
          roles: ["stakeholder"],
          adminMfaRequired: initialAdminMfaRequired,
        }))
        .mockResolvedValueOnce(meResponse({
          user: nextUser,
          roles: ["admin"],
          adminMfaRequired: nextAdminMfaRequired,
        }));

      const { result, rerender } = renderHook(() => useAuthExtras(), { wrapper: wrapper() });
      await waitFor(() => expect(result.current).toMatchObject({
        roles: ["stakeholder"],
        adminMfaRequired: initialAdminMfaRequired,
      }));

      mockUseSession.mockReturnValue(signedIn(nextUser));
      rerender();

      await waitFor(() => expect(result.current).toMatchObject({
        roles: ["admin"],
        adminMfaRequired: nextAdminMfaRequired,
      }));
      expect(getMockFetch()).toHaveBeenCalledTimes(2);

      // A new session object for the unchanged user and MFA state remains cached.
      mockUseSession.mockReturnValue(signedIn({ ...nextUser }));
      rerender();
      expect(getMockFetch()).toHaveBeenCalledTimes(2);
    },
  );

  it("fetches /api/me once however many components read the extras", async () => {
    mockUseSession.mockReturnValue(signedIn());

    const { result } = renderHook(
      () => ({ header: useAuthExtras(), menu: useAuthExtras(), page: useAuthExtras() }),
      { wrapper: wrapper() },
    );

    await waitFor(() => expect(getMockFetch()).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(result.current.header).toBe(result.current.menu));
    expect(getMockFetch()).toHaveBeenCalledTimes(1);
  });

  it("shows the guest extras, not another user's seed, while the live user's request is in flight", async () => {
    mockUseSession.mockReturnValue(pending);
    const me = deferredMe();
    getMockFetch().mockReturnValue(me.promise);

    const { result, rerender } = renderHook(() => useAuthExtras(), { wrapper: wrapper(SERVER_FOUNDER) });
    expect(getMockFetch()).toHaveBeenCalledTimes(1);

    // The live session names someone other than the server rendered for.
    const other = makeMockUser({ id: "user_other", name: "Other User" });
    mockUseSession.mockReturnValue(signedIn(other));
    rerender();

    expect(result.current).toEqual(NO_EXTRAS);
    expect(getMockFetch()).toHaveBeenCalledTimes(2);
    expect(getMockFetch()).toHaveBeenLastCalledWith("/api/me", { credentials: "include" });
  });

  it("drops a response for a user who signed out before it arrived, and fetches again on the next sign-in", async () => {
    const user = makeMockUser();
    mockUseSession.mockReturnValue(signedIn(user));
    const me = deferredMe();
    getMockFetch().mockReturnValueOnce(me.promise);

    const { result, rerender } = renderHook(() => useAuthExtras(), { wrapper: wrapper() });
    expect(getMockFetch()).toHaveBeenCalledTimes(1);

    // Sign out while the request is in flight.
    mockUseSession.mockReturnValue(signedOut);
    rerender();
    expect(result.current).toEqual(NO_EXTRAS);

    await act(async () => {
      me.resolve(meResponse({ user, roles: ["admin"] }));
    });
    expect(result.current).toEqual(NO_EXTRAS);

    // The same user signs in again: a new transition, so a new request.
    getMockFetch().mockResolvedValueOnce(meResponse({ user, roles: ["admin"] }));
    mockUseSession.mockReturnValue(signedIn(user));
    rerender();

    await waitFor(() => expect(result.current).toEqual({
      roles: ["admin"],
      isPatron: false,
      isFounder: false,
      founderSince: null,
      adminMfaRequired: false,
    }));
    expect(getMockFetch()).toHaveBeenCalledTimes(2);
  });

  it("shows the guest extras once the live session confirms a sign-out, whatever the seed said", () => {
    mockUseSession.mockReturnValue(signedOut);

    const { result } = renderHook(() => useAuthExtras(), { wrapper: wrapper(SERVER_FOUNDER) });

    expect(result.current).toEqual(NO_EXTRAS);
    expect(getMockFetch()).not.toHaveBeenCalled();
  });
});
