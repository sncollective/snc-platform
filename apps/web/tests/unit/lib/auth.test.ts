import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";

import { makeMockUser, makeMockSession } from "../../helpers/auth-fixtures.js";
import { setupFetchMock } from "../../helpers/fetch-mock.js";

// ── Hoisted Mocks ──

const { mockUseSession } = vi.hoisted(() => ({
  mockUseSession: vi.fn(),
}));

vi.mock("better-auth/react", () => ({
  createAuthClient: vi.fn(() => ({
    useSession: mockUseSession,
    signIn: { email: vi.fn() },
    signUp: { email: vi.fn() },
    signOut: vi.fn(),
  })),
}));

// ── Imports (after mocks) ──

import { createAuthClient } from "better-auth/react";
import {
  GUEST_AUTH_STATE,
  useAuthExtras,
  fetchAuthState,
  hasRole,
} from "../../../src/lib/auth.js";

// ── Test Lifecycle ──

const { getMockFetch } = setupFetchMock();

beforeEach(() => {
  mockUseSession.mockReturnValue({
    data: null,
    isPending: false,
    error: null,
  });
});

// ── Tests ──

describe("auth client configuration", () => {
  it("configures auth client without explicit baseURL (uses window.location.origin)", () => {
    expect(createAuthClient).toHaveBeenCalledWith(
      expect.objectContaining({ plugins: expect.any(Array) }),
    );
  });
});

describe("useAuthExtras", () => {
  it("returns empty roles and isPatron false when no session exists", async () => {
    mockUseSession.mockReturnValue({ data: null, isPending: false, error: null });

    const { result } = renderHook(() => useAuthExtras());

    await waitFor(() => {
      expect(result.current).toEqual({
        roles: [],
        isPatron: false,
        isFounder: false,
        founderSince: null,
      });
    });
  });

  it("returns roles, isPatron and Founder status from the API when a session exists", async () => {
    const user = makeMockUser();
    const session = makeMockSession({ userId: user.id });
    mockUseSession.mockReturnValue({
      data: { user, session },
      isPending: false,
      error: null,
    });

    getMockFetch().mockResolvedValue(
      new Response(
        JSON.stringify({
          user,
          roles: ["stakeholder"],
          isPatron: true,
          isFounder: true,
          founderSince: "2026-12-01T12:00:00.000Z",
        }),
        { status: 200 },
      ),
    );

    const { result } = renderHook(() => useAuthExtras());

    await waitFor(() => {
      expect(result.current).toEqual({
        roles: ["stakeholder"],
        isPatron: true,
        isFounder: true,
        founderSince: "2026-12-01T12:00:00.000Z",
      });
    });

    expect(getMockFetch()).toHaveBeenCalledWith("/api/me", {
      credentials: "include",
    });
  });

  it("returns empty roles and isPatron false when API fetch fails", async () => {
    const user = makeMockUser();
    const session = makeMockSession({ userId: user.id });
    mockUseSession.mockReturnValue({
      data: { user, session },
      isPending: false,
      error: null,
    });

    getMockFetch().mockRejectedValue(new Error("Network error"));

    const { result } = renderHook(() => useAuthExtras());

    await waitFor(() => {
      expect(result.current).toEqual({
        roles: [],
        isPatron: false,
        isFounder: false,
        founderSince: null,
      });
    });
  });

  it("returns empty roles and isPatron false when API returns non-ok", async () => {
    const user = makeMockUser();
    const session = makeMockSession({ userId: user.id });
    mockUseSession.mockReturnValue({
      data: { user, session },
      isPending: false,
      error: null,
    });

    getMockFetch().mockResolvedValue(new Response(null, { status: 500 }));

    const { result } = renderHook(() => useAuthExtras());

    await waitFor(() => {
      expect(result.current).toEqual({
        roles: [],
        isPatron: false,
        isFounder: false,
        founderSince: null,
      });
    });
  });
});

describe("hasRole", () => {
  it("returns true when the role is present", () => {
    expect(hasRole(["stakeholder", "admin"], "admin")).toBe(true);
  });

  it("returns false when the role is absent", () => {
    expect(hasRole(["stakeholder"], "admin")).toBe(false);
  });

  it("returns false for an empty roles array", () => {
    expect(hasRole([], "stakeholder")).toBe(false);
  });

  it("returns true for a single matching role", () => {
    expect(hasRole(["stakeholder"], "stakeholder")).toBe(true);
  });
});

describe("fetchAuthState", () => {
  it("returns user, roles, and isPatron on successful response", async () => {
    const userJson = {
      id: "user_test123",
      name: "Test User",
      email: "test@example.com",
      emailVerified: true,
      image: null,
      createdAt: "2025-01-01T00:00:00.000Z",
      updatedAt: "2025-01-01T00:00:00.000Z",
    };

    getMockFetch().mockResolvedValue(
      new Response(
        JSON.stringify({
          user: userJson,
          roles: ["stakeholder"],
          isPatron: true,
          isFounder: true,
          founderSince: "2026-12-01T12:00:00.000Z",
        }),
        { status: 200 },
      ),
    );

    const result = await fetchAuthState();

    expect(result.user).toEqual(userJson);
    expect(result.roles).toEqual(["stakeholder"]);
    expect(result.isPatron).toBe(true);
    expect(result.isFounder).toBe(true);
    expect(result.founderSince).toBe("2026-12-01T12:00:00.000Z");
  });

  it("reads Founder status only from a literal true and a string founderSince", async () => {
    getMockFetch().mockResolvedValue(
      new Response(
        JSON.stringify({
          user: null,
          roles: [],
          isPatron: "yes",
          isFounder: "yes",
          founderSince: 1764547200000,
        }),
        { status: 200 },
      ),
    );

    const result = await fetchAuthState();

    expect(result.isPatron).toBe(false);
    expect(result.isFounder).toBe(false);
    expect(result.founderSince).toBeNull();
  });

  it("returns the guest state when response is not ok", async () => {
    getMockFetch().mockResolvedValue(new Response(null, { status: 401 }));

    const result = await fetchAuthState();

    expect(result).toEqual(GUEST_AUTH_STATE);
    expect(result).toEqual({
      user: null,
      roles: [],
      isPatron: false,
      isFounder: false,
      founderSince: null,
    });
  });

  it("returns the guest state when fetch throws", async () => {
    getMockFetch().mockRejectedValue(new Error("Network error"));

    const result = await fetchAuthState();

    expect(result).toEqual(GUEST_AUTH_STATE);
  });
});
