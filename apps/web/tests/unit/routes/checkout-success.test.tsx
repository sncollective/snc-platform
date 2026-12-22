import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, act } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import type { ZodMiniObject } from "zod/mini";
import { safeParse } from "zod/mini";

import { makeMockFounderContribution } from "../../helpers/founder-fixtures.js";
import { makeMockUserSubscription } from "../../helpers/subscription-fixtures.js";
import { createRouterMock } from "../../helpers/router-mock.js";
import { extractRoute, extractRouteComponent } from "../../helpers/route-test-utils.js";

// ── Hoisted Mocks ──

const {
  mockFetchMySubscriptions,
  mockFetchMyFounder,
  mockUseSearch,
  mockIsFeatureEnabled,
  mockFetchAuthStateServer,
  mockRedirect,
} = vi.hoisted(() => ({
  mockFetchMySubscriptions: vi.fn(),
  mockFetchMyFounder: vi.fn(),
  mockUseSearch: vi.fn(),
  mockIsFeatureEnabled: vi.fn(),
  mockFetchAuthStateServer: vi.fn(),
  mockRedirect: vi.fn(),
}));

vi.mock("@tanstack/react-router", () =>
  createRouterMock({ redirect: mockRedirect, useSearch: mockUseSearch }),
);

vi.mock("../../../src/lib/api-server.js", () => ({
  fetchAuthStateServer: mockFetchAuthStateServer,
}));

vi.mock("../../../src/lib/config.js", () => ({
  DEMO_MODE: false,
  features: {},
  isFeatureEnabled: mockIsFeatureEnabled,
  isMinimalLaunchMode: () => false,
}));

vi.mock("../../../src/lib/subscription.js", () => ({
  fetchMySubscriptions: mockFetchMySubscriptions,
}));

vi.mock("../../../src/lib/founder.js", () => ({
  fetchMyFounder: mockFetchMyFounder,
}));

// ── Component Under Test ──

const CheckoutSuccessPage = extractRouteComponent(
  () => import("../../../src/routes/checkout/success.js"),
);
const { route } = extractRoute(() => import("../../../src/routes/checkout/success.js"));

// ── Test Lifecycle ──

beforeEach(() => {
  vi.clearAllMocks();
  mockIsFeatureEnabled.mockReturnValue(true);
  mockUseSearch.mockReturnValue({});
  mockFetchAuthStateServer.mockResolvedValue({
    user: { id: "u1" },
    roles: [],
    isPatron: false,
    isFounder: false,
    founderSince: null,
  });
  mockFetchMySubscriptions.mockResolvedValue([
    makeMockUserSubscription({ status: "active" }),
  ]);
});

afterEach(() => {
  vi.useRealTimers();
});

// ── Fixed-plan checkout ──

describe("CheckoutSuccessPage (fixed plans)", () => {
  it("shows success message when subscription is active", async () => {
    render(<CheckoutSuccessPage />);

    await waitFor(() => {
      expect(screen.getByText("Welcome!")).toBeInTheDocument();
    });

    expect(screen.getByText(/S\/NC All Access/)).toBeInTheDocument();
  });

  it("shows 'Browse Feed' link to /feed", async () => {
    render(<CheckoutSuccessPage />);

    await waitFor(() => {
      expect(screen.getByText("Browse Feed")).toBeInTheDocument();
    });

    expect(screen.getByText("Browse Feed")).toHaveAttribute("href", "/feed");
  });

  it("shows 'Explore Creators' link to /creators", async () => {
    render(<CheckoutSuccessPage />);

    await waitFor(() => {
      expect(screen.getByText("Explore Creators")).toBeInTheDocument();
    });

    expect(screen.getByText("Explore Creators")).toHaveAttribute("href", "/creators");
  });

  it("shows processing state when subscription not yet active", async () => {
    // Mock to never resolve so we can see the initial loading state
    mockFetchMySubscriptions.mockReturnValue(new Promise(() => {}));

    render(<CheckoutSuccessPage />);

    // Component starts with isLoading=true while fetch is pending
    expect(screen.getByText("Processing your payment...")).toBeInTheDocument();
  });

  it("polls for subscription activation and shows success when found", async () => {
    vi.useFakeTimers();
    mockFetchMySubscriptions
      .mockResolvedValueOnce([])
      .mockResolvedValue([makeMockUserSubscription({ status: "active" })]);

    render(<CheckoutSuccessPage />);

    // Let initial poll run — first call returns empty → isLoading stays true
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByText("Processing your payment...")).toBeInTheDocument();

    // Advance 2000ms to trigger the next poll
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });

    // Active subscription found during polling → Welcome! shown
    expect(screen.getByText("Welcome!")).toBeInTheDocument();
    // Verify polling happened: mock was called more than once
    expect(mockFetchMySubscriptions.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it("shows fallback message after poll exhaustion", async () => {
    vi.useFakeTimers();
    mockFetchMySubscriptions.mockResolvedValue([]);

    render(<CheckoutSuccessPage />);

    // Run all recursively-scheduled timers (exhausts all poll attempts)
    await act(async () => {
      await vi.runAllTimersAsync();
    });

    // After exhaustion: isLoading=false, no active sub → "Almost there!"
    expect(screen.getByText("Almost there!")).toBeInTheDocument();
  });

  it("never consults the Founder endpoint for a fixed-plan return", async () => {
    render(<CheckoutSuccessPage />);
    await waitFor(() => expect(screen.getByText("Welcome!")).toBeInTheDocument());

    expect(mockFetchMyFounder).not.toHaveBeenCalled();
  });
});

// ── Founder checkout ──

describe("CheckoutSuccessPage (Founder)", () => {
  const returnFromFounder = (sessionId?: string): void => {
    mockUseSearch.mockReturnValue({ kind: "founder", cadence: "monthly", session_id: sessionId });
  };

  it("correlates the session_id through GET /api/me/founder and confirms the exact contribution", async () => {
    const contribution = makeMockFounderContribution({
      cadence: "monthly",
      amountCents: 1000,
      status: "active",
      stripeCheckoutSessionId: "cs_1",
    });
    mockFetchMyFounder.mockResolvedValue({
      isFounder: true,
      founderSince: "2026-12-01T12:00:00.000Z",
      preference: null,
      contributions: [contribution],
      matchedContribution: contribution,
    });
    returnFromFounder("cs_1");

    render(<CheckoutSuccessPage />);

    expect(await screen.findByRole("heading", { level: 1, name: "Thank you, Founder!" })).toBeInTheDocument();
    expect(screen.getByText(/monthly contribution of/)).toBeInTheDocument();
    expect(screen.getByText("$10.00")).toBeInTheDocument();
    expect(mockFetchMyFounder).toHaveBeenCalledWith("cs_1");

    const settings = screen.getByRole("link", { name: /view or change your preference/i });
    expect(settings).toHaveAttribute("href", "/settings/subscriptions");
  });

  it("confirms a repeat one-time contribution the same way", async () => {
    const contribution = makeMockFounderContribution({
      cadence: "one_time",
      amountCents: 2500,
      status: "completed",
      stripeCheckoutSessionId: "cs_2",
    });
    mockUseSearch.mockReturnValue({ kind: "founder", cadence: "one_time", session_id: "cs_2" });
    mockFetchMyFounder.mockResolvedValue({
      isFounder: true,
      founderSince: "2026-12-01T12:00:00.000Z",
      preference: null,
      contributions: [contribution, makeMockFounderContribution({ id: "earlier" })],
      matchedContribution: contribution,
    });

    render(<CheckoutSuccessPage />);

    expect(await screen.findByRole("heading", { level: 1, name: "Thank you, Founder!" })).toBeInTheDocument();
    expect(screen.getByText(/one-time contribution of/)).toBeInTheDocument();
    expect(screen.getByText("$25.00")).toBeInTheDocument();
  });

  it("polls until the webhook has recorded the payment", async () => {
    vi.useFakeTimers();
    const contribution = makeMockFounderContribution({ stripeCheckoutSessionId: "cs_1" });
    mockFetchMyFounder
      .mockResolvedValueOnce({ isFounder: true, founderSince: null, preference: null, contributions: [], matchedContribution: null })
      .mockResolvedValue({
        isFounder: true,
        founderSince: "2026-12-01T12:00:00.000Z",
        preference: null,
        contributions: [contribution],
        matchedContribution: contribution,
      });
    returnFromFounder("cs_1");

    render(<CheckoutSuccessPage />);

    expect(screen.getByText("Processing your contribution...")).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });

    expect(screen.getByText("Thank you, Founder!")).toBeInTheDocument();
    expect(mockFetchMyFounder).toHaveBeenCalledTimes(2);
  });

  it("shows a calm fallback after the poll attempts run out", async () => {
    vi.useFakeTimers();
    mockFetchMyFounder.mockResolvedValue({
      isFounder: true,
      founderSince: null,
      preference: null,
      contributions: [],
      matchedContribution: null,
    });
    returnFromFounder("cs_1");

    render(<CheckoutSuccessPage />);

    await act(async () => {
      await vi.runAllTimersAsync();
    });

    expect(screen.getByRole("heading", { level: 1, name: "Thank you for your support!" })).toBeInTheDocument();
    expect(screen.getByText(/monthly contribution is being processed/)).toBeInTheDocument();
    expect(mockFetchMyFounder).toHaveBeenCalledTimes(6);
  });

  it("skips polling when no session_id was returned", async () => {
    returnFromFounder(undefined);

    render(<CheckoutSuccessPage />);

    expect(screen.getByRole("heading", { level: 1, name: "Thank you for your support!" })).toBeInTheDocument();
    expect(mockFetchMyFounder).not.toHaveBeenCalled();
  });

  it("renders the calm fallback in the very first frame when there is no session_id, never a spinner", () => {
    returnFromFounder(undefined);

    // Server markup runs no effects, so it shows what the first frame holds.
    const markup = renderToString(<CheckoutSuccessPage />);

    expect(markup).toContain("Thank you for your support!");
    expect(markup).not.toContain("Processing your contribution");
    expect(markup).not.toContain("aria-label=\"Loading\"");
  });

  it("holds the processing state in the first frame while a session_id is being correlated", () => {
    returnFromFounder("cs_1");

    const markup = renderToString(<CheckoutSuccessPage />);

    expect(markup).toContain("Processing your contribution");
    expect(markup).not.toContain("Thank you for your support!");
  });

  it("skips polling when session_id is empty rather than asking the API for it", async () => {
    returnFromFounder("");

    render(<CheckoutSuccessPage />);

    expect(screen.getByRole("heading", { level: 1, name: "Thank you for your support!" })).toBeInTheDocument();
    expect(mockFetchMyFounder).not.toHaveBeenCalled();
  });

  it("falls back calmly when the Founder endpoint fails", async () => {
    mockFetchMyFounder.mockRejectedValue(new Error("Network error"));
    returnFromFounder("cs_1");

    render(<CheckoutSuccessPage />);

    expect(await screen.findByRole("heading", { level: 1, name: "Thank you for your support!" })).toBeInTheDocument();
  });

  it("never consults the subscriptions endpoint for a Founder return", async () => {
    const contribution = makeMockFounderContribution({ stripeCheckoutSessionId: "cs_1" });
    mockFetchMyFounder.mockResolvedValue({
      isFounder: true,
      founderSince: null,
      preference: null,
      contributions: [contribution],
      matchedContribution: contribution,
    });
    returnFromFounder("cs_1");

    render(<CheckoutSuccessPage />);
    await screen.findByText("Thank you, Founder!");

    expect(mockFetchMySubscriptions).not.toHaveBeenCalled();
  });
});

// ── Access ──

describe("/checkout/success access", () => {
  // A guard redirects by throwing, so the thrown value is the guard's result.
  const beforeLoad = async (searchStr: string): Promise<unknown> => {
    try {
      await (
        route.beforeLoad as unknown as (args: {
          location: { pathname: string; searchStr: string };
        }) => Promise<unknown>
      )({ location: { pathname: "/checkout/success", searchStr } });
      return undefined;
    } catch (thrown) {
      return thrown;
    }
  };

  it("is open to a signed-in non-Founder while the subscription feature is on", async () => {
    mockIsFeatureEnabled.mockReturnValue(true);

    await beforeLoad("");

    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it("reads the root route's shared auth state instead of fetching it a second time", async () => {
    mockIsFeatureEnabled.mockReturnValue(true);
    mockFetchAuthStateServer.mockClear();

    const result = await (
      route.beforeLoad as unknown as (args: {
        context: { authState: unknown };
        location: { pathname: string; searchStr: string };
      }) => Promise<unknown>
    )({
      context: { authState: { user: { id: "u1" }, roles: [], isPatron: false, isFounder: false, founderSince: null } },
      location: { pathname: "/checkout/success", searchStr: "" },
    });

    expect(result).toBeUndefined();
    expect(mockFetchAuthStateServer).not.toHaveBeenCalled();
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it("redirects home when the feature is off for a non-Founder on a fixed-plan return", async () => {
    mockIsFeatureEnabled.mockReturnValue(false);

    await beforeLoad("");

    expect(mockRedirect).toHaveBeenCalledWith({ to: "/" });
  });

  it("stays open to a Founder when the feature is off", async () => {
    mockIsFeatureEnabled.mockReturnValue(false);
    mockFetchAuthStateServer.mockResolvedValue({
      user: { id: "u1" },
      roles: [],
      isPatron: false,
      isFounder: true,
      founderSince: "2026-12-01T12:00:00.000Z",
    });

    await beforeLoad("");

    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it("stays open for a Founder return even when the feature is off and the user is not yet a Founder", async () => {
    mockIsFeatureEnabled.mockReturnValue(false);

    await beforeLoad("?kind=founder&cadence=monthly&session_id=cs_1");

    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it("sends a signed-out visitor to login with the full path and query as the return path", async () => {
    mockIsFeatureEnabled.mockReturnValue(true);
    mockFetchAuthStateServer.mockResolvedValue({
      user: null,
      roles: [],
      isPatron: false,
      isFounder: false,
      founderSince: null,
    });

    await beforeLoad("?kind=founder&cadence=monthly&session_id=cs_1");

    expect(mockRedirect).toHaveBeenCalledWith({
      to: "/login",
      search: { returnTo: "/checkout/success?kind=founder&cadence=monthly&session_id=cs_1" },
    });
  });

  it("declares kind, cadence and session_id as optional search params", () => {
    const schema = route.validateSearch as unknown as ZodMiniObject;

    expect(safeParse(schema, { kind: "founder", cadence: "monthly", session_id: "cs_1" })).toMatchObject({
      success: true,
      data: { kind: "founder", cadence: "monthly", session_id: "cs_1" },
    });
    expect(safeParse(schema, {})).toMatchObject({ success: true, data: {} });
    expect(safeParse(schema, { kind: 42 })).toMatchObject({ success: false });
  });
});
