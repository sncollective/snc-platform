import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { makeMockFounderMe } from "../../helpers/founder-fixtures.js";
import { makeMockUserSubscription } from "../../helpers/subscription-fixtures.js";
import { createAuthExtrasMock } from "../../helpers/auth-mock.js";
import { createRouterMock } from "../../helpers/router-mock.js";
import { extractRoute, extractRouteComponent } from "../../helpers/route-test-utils.js";

// ── Hoisted Mocks ──

const {
  mockFetchMySubscriptions,
  mockCancelSubscription,
  mockConfirm,
  mockUseAuthExtras,
  mockFetchMyFounder,
  mockUpdateMyFounderPreference,
  mockIsFeatureEnabled,
  mockFetchAuthStateServer,
  mockFetchApiServer,
  mockUseLoaderData,
  mockRedirect,
} = vi.hoisted(() => ({
  mockFetchMySubscriptions: vi.fn(),
  mockCancelSubscription: vi.fn(),
  mockConfirm: vi.fn(),
  mockUseAuthExtras: vi.fn(),
  mockFetchMyFounder: vi.fn(),
  mockUpdateMyFounderPreference: vi.fn(),
  mockIsFeatureEnabled: vi.fn(),
  mockFetchAuthStateServer: vi.fn(),
  mockFetchApiServer: vi.fn(),
  mockUseLoaderData: vi.fn(),
  mockRedirect: vi.fn(),
}));

vi.mock("@tanstack/react-router", () =>
  createRouterMock({ redirect: mockRedirect, useLoaderData: mockUseLoaderData }),
);

vi.mock("../../../src/lib/api-server.js", () => ({
  fetchAuthStateServer: mockFetchAuthStateServer,
  fetchApiServer: mockFetchApiServer,
}));

vi.mock("../../../src/contexts/auth-extras-context.js", () =>
  createAuthExtrasMock({ useAuthExtras: mockUseAuthExtras }),
);

vi.mock("../../../src/lib/config.js", () => ({
  DEMO_MODE: false,
  features: {},
  isFeatureEnabled: mockIsFeatureEnabled,
  isMinimalLaunchMode: () => false,
}));

vi.mock("../../../src/lib/subscription.js", () => ({
  fetchMySubscriptions: mockFetchMySubscriptions,
  cancelSubscription: mockCancelSubscription,
}));

vi.mock("../../../src/lib/founder.js", () => ({
  fetchMyFounder: mockFetchMyFounder,
  updateMyFounderPreference: mockUpdateMyFounderPreference,
}));

// ── Component Under Test ──

const SubscriptionManagementPage = extractRouteComponent(
  () => import("../../../src/routes/settings/subscriptions.js"),
);
const { route } = extractRoute(() => import("../../../src/routes/settings/subscriptions.js"));

// ── Test Lifecycle ──

/** What the loader returns when the server could load nothing: the client fetches instead. */
const NOTHING_LOADED = { founderMe: null, subscriptions: null };

beforeEach(() => {
  vi.clearAllMocks();
  mockIsFeatureEnabled.mockReturnValue(true);
  mockUseLoaderData.mockReturnValue(NOTHING_LOADED);
  mockUseAuthExtras.mockReturnValue({ roles: [], isPatron: false, isFounder: false, founderSince: null });
  mockFetchMyFounder.mockResolvedValue(makeMockFounderMe());
  mockUpdateMyFounderPreference.mockResolvedValue({
    preference: { option: "artists_repertoire", otherText: null, isListed: true },
  });
  mockFetchMySubscriptions.mockResolvedValue([
    makeMockUserSubscription({ id: "sub-1", status: "active" }),
  ]);
  mockCancelSubscription.mockResolvedValue(
    makeMockUserSubscription({ id: "sub-1", status: "active", cancelAtPeriodEnd: true }),
  );
  mockConfirm.mockReturnValue(true);
  vi.stubGlobal("confirm", mockConfirm);
});

// ── Tests ──

describe("SubscriptionManagementPage", () => {
  it("renders page heading 'My Subscriptions'", async () => {
    render(<SubscriptionManagementPage />);
    expect(
      screen.getByRole("heading", { name: "My Subscriptions" }),
    ).toBeInTheDocument();
  });

  it("shows loading state while fetching subscriptions", () => {
    mockFetchMySubscriptions.mockReturnValue(new Promise(() => {}));
    render(<SubscriptionManagementPage />);
    expect(screen.getByText("Loading subscriptions...")).toBeInTheDocument();
  });

  it("renders subscriptions via SubscriptionList after loading", async () => {
    render(<SubscriptionManagementPage />);
    await waitFor(() => {
      expect(screen.getByText("S/NC All Access")).toBeInTheDocument();
    });
  });

  it("renders empty state when user has no subscriptions", async () => {
    mockFetchMySubscriptions.mockResolvedValue([]);
    render(<SubscriptionManagementPage />);
    await waitFor(() => {
      expect(screen.getByText("No active subscriptions")).toBeInTheDocument();
    });
    expect(screen.getByRole("link", { name: /browse plans/i })).toHaveAttribute(
      "href",
      "/pricing",
    );
  });

  it("shows confirmation dialog when cancel is clicked", async () => {
    const user = userEvent.setup();
    mockConfirm.mockReturnValue(false);

    render(<SubscriptionManagementPage />);

    await waitFor(() => {
      expect(screen.getByText("S/NC All Access")).toBeInTheDocument();
    });

    await user.click(
      screen.getByRole("button", { name: /cancel subscription/i }),
    );

    expect(mockConfirm).toHaveBeenCalledWith(
      expect.stringContaining("Are you sure"),
    );
  });

  it("does not call cancelSubscription when user declines confirmation", async () => {
    const user = userEvent.setup();
    mockConfirm.mockReturnValue(false);

    render(<SubscriptionManagementPage />);

    await waitFor(() => {
      expect(screen.getByText("S/NC All Access")).toBeInTheDocument();
    });

    await user.click(
      screen.getByRole("button", { name: /cancel subscription/i }),
    );

    expect(mockCancelSubscription).not.toHaveBeenCalled();
  });

  it("calls cancelSubscription and updates list with returned data", async () => {
    const user = userEvent.setup();
    mockConfirm.mockReturnValue(true);
    // cancelSubscription returns the updated subscription directly
    mockCancelSubscription.mockResolvedValue(
      makeMockUserSubscription({
        id: "sub-1",
        status: "active",
        cancelAtPeriodEnd: true,
      }),
    );

    render(<SubscriptionManagementPage />);

    await waitFor(() => {
      expect(screen.getByText("S/NC All Access")).toBeInTheDocument();
    });

    await user.click(
      screen.getByRole("button", { name: /cancel subscription/i }),
    );

    await waitFor(() => {
      expect(mockCancelSubscription).toHaveBeenCalledWith("sub-1");
    });

    // List updated optimistically with returned data (no refetch needed)
    await waitFor(() => {
      expect(screen.getByText("Canceling")).toBeInTheDocument();
    });
  });

  it("shows error message when initial fetch fails", async () => {
    mockFetchMySubscriptions.mockRejectedValue(new Error("Network error"));

    render(<SubscriptionManagementPage />);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Failed to load subscriptions",
      );
    });
  });

  it("shows error message when cancellation fails", async () => {
    const user = userEvent.setup();
    mockConfirm.mockReturnValue(true);
    mockCancelSubscription.mockRejectedValue(
      new Error("Subscription already canceled"),
    );

    render(<SubscriptionManagementPage />);

    await waitFor(() => {
      expect(screen.getByText("S/NC All Access")).toBeInTheDocument();
    });

    await user.click(
      screen.getByRole("button", { name: /cancel subscription/i }),
    );

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Subscription already canceled",
      );
    });
  });

  it("renders multiple subscriptions", async () => {
    mockFetchMySubscriptions.mockResolvedValue([
      makeMockUserSubscription({ id: "sub-1" }),
      makeMockUserSubscription({
        id: "sub-2",
        plan: {
          ...makeMockUserSubscription().plan,
          name: "Creator Tier",
          type: "creator",
        },
      }),
    ]);

    render(<SubscriptionManagementPage />);

    await waitFor(() => {
      expect(screen.getByText("S/NC All Access")).toBeInTheDocument();
    });
    expect(screen.getByText("Creator Tier")).toBeInTheDocument();
  });

  it("confirmation message mentions access until billing period ends", async () => {
    const user = userEvent.setup();
    mockConfirm.mockReturnValue(false);

    render(<SubscriptionManagementPage />);

    await waitFor(() => {
      expect(screen.getByText("S/NC All Access")).toBeInTheDocument();
    });

    await user.click(
      screen.getByRole("button", { name: /cancel subscription/i }),
    );

    expect(mockConfirm).toHaveBeenCalledWith(
      expect.stringContaining("current billing period"),
    );
  });

  it("does not render the Founder card or fetch Founder status for a non-Founder", async () => {
    render(<SubscriptionManagementPage />);

    await waitFor(() => expect(screen.getByText("S/NC All Access")).toBeInTheDocument());
    expect(mockFetchMyFounder).not.toHaveBeenCalled();
    expect(screen.queryByText("Founder Supporter")).toBeNull();
  });

  it("renders the server-loaded list at once, with nothing left to fetch or show a loading state for", () => {
    const sub = makeMockUserSubscription({ id: "sub-1", status: "active" });
    mockUseLoaderData.mockReturnValue({ founderMe: null, subscriptions: [sub] });

    render(<SubscriptionManagementPage />);

    expect(screen.getByText("S/NC All Access")).toBeInTheDocument();
    expect(screen.queryByText("Loading subscriptions...")).toBeNull();
    expect(mockFetchMySubscriptions).not.toHaveBeenCalled();
  });

  it("disables Cancel with pending text while that subscription's cancellation is in flight", async () => {
    const user = userEvent.setup();
    mockConfirm.mockReturnValue(true);
    let finishCancellation: (sub: ReturnType<typeof makeMockUserSubscription>) => void = () => {};
    mockCancelSubscription.mockReturnValue(
      new Promise((resolve) => {
        finishCancellation = resolve;
      }),
    );

    render(<SubscriptionManagementPage />);
    await waitFor(() => expect(screen.getByText("S/NC All Access")).toBeInTheDocument());

    await user.click(screen.getByRole("button", { name: /cancel subscription/i }));
    await waitFor(() => expect(mockCancelSubscription).toHaveBeenCalledWith("sub-1"));

    const pending = screen.getByRole("button", { name: "Canceling…" });
    expect(pending).toBeDisabled();
    expect(pending).toHaveAttribute("aria-busy", "true");
    // A second click on the disabled control does nothing: the API is called exactly once.
    await user.click(pending);
    expect(mockCancelSubscription).toHaveBeenCalledTimes(1);

    finishCancellation(makeMockUserSubscription({ id: "sub-1", status: "active", cancelAtPeriodEnd: true }));

    await waitFor(() => expect(screen.getByText("Canceling")).toBeInTheDocument());
    expect(screen.getByRole("button", { name: /cancel subscription/i })).toBeDisabled();
  });
});

describe("/settings/subscriptions loader", () => {
  const load = async (context?: unknown): Promise<unknown> =>
    (route.loader as unknown as (args: { context: unknown }) => Promise<unknown>)({ context });

  it("loads the Founder status and the subscriptions on the server for a signed-in user", async () => {
    const me = makeMockFounderMe();
    const subs = [makeMockUserSubscription()];
    mockFetchApiServer.mockImplementation(async ({ data }: { data: string }) =>
      data === "/api/me/founder" ? me : { subscriptions: subs },
    );

    const data = await load({ authState: { user: { id: "u1" }, isFounder: true } });

    expect(data).toEqual({ founderMe: me, subscriptions: subs });
    expect(mockFetchApiServer).toHaveBeenCalledWith({ data: "/api/me/founder" });
    expect(mockFetchApiServer).toHaveBeenCalledWith({ data: "/api/subscriptions/mine" });
    expect(mockFetchAuthStateServer).not.toHaveBeenCalled();
  });

  it("never asks for the Founder status of a user who is not a Founder", async () => {
    mockFetchApiServer.mockResolvedValue({ subscriptions: [] });

    const data = await load({ authState: { user: { id: "u1" }, isFounder: false } });

    expect(data).toEqual({ founderMe: null, subscriptions: [] });
    expect(mockFetchApiServer).not.toHaveBeenCalledWith({ data: "/api/me/founder" });
  });

  it("skips the subscriptions request while the feature is off, keeping the Founder card loadable", async () => {
    mockIsFeatureEnabled.mockReturnValue(false);
    const me = makeMockFounderMe();
    mockFetchApiServer.mockResolvedValue(me);

    const data = await load({ authState: { user: { id: "u1" }, isFounder: true } });

    expect(data).toEqual({ founderMe: me, subscriptions: null });
    expect(mockFetchApiServer).toHaveBeenCalledTimes(1);
    expect(mockFetchApiServer).toHaveBeenCalledWith({ data: "/api/me/founder" });
  });

  it("hands back null for a source that fails, so the client can retry it", async () => {
    mockFetchApiServer.mockRejectedValue(new Error("503"));

    const data = await load({ authState: { user: { id: "u1" }, isFounder: true } });

    expect(data).toEqual({ founderMe: null, subscriptions: null });
  });

  it("falls back to its own server fetch of the auth state when no root context reaches it", async () => {
    mockFetchAuthStateServer.mockResolvedValue({ user: { id: "u1" }, isFounder: false });
    mockFetchApiServer.mockResolvedValue({ subscriptions: [] });

    await load(undefined);

    expect(mockFetchAuthStateServer).toHaveBeenCalledTimes(1);
  });
});

describe("SubscriptionManagementPage Founder Supporter card", () => {
  beforeEach(() => {
    mockUseAuthExtras.mockReturnValue({
      roles: [],
      isPatron: true,
      isFounder: true,
      founderSince: "2026-12-01T12:00:00.000Z",
    });
  });

  it("fetches the Founder status and renders the card above the recurring list", async () => {
    render(<SubscriptionManagementPage />);

    const card = await screen.findByRole("heading", { level: 2, name: "Founder Supporter" });
    expect(card).toBeInTheDocument();
    expect(screen.getByText("Founder")).toBeInTheDocument();
    expect(screen.getByText(/Founder since Dec 1, 2026/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Recurring subscriptions" })).toBeInTheDocument();
    expect(
      screen
        .getByRole("heading", { level: 2, name: "Founder Supporter" })
        .compareDocumentPosition(screen.getByRole("heading", { level: 2, name: "Recurring subscriptions" })),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("shows the contribution history alongside the active subscriptions", async () => {
    render(<SubscriptionManagementPage />);

    expect(await screen.findByText("Your contributions")).toBeInTheDocument();
    const history = screen.getByRole("heading", { level: 3, name: "Your contributions" }).closest("div");
    expect(history).not.toBeNull();
    expect(within(history as HTMLElement).getByText("$25.00")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("S/NC All Access")).toBeInTheDocument());
  });

  it("saves an edited preference through the API and confirms", async () => {
    const user = userEvent.setup();
    render(<SubscriptionManagementPage />);

    await screen.findByRole("heading", { level: 2, name: "Founder Supporter" });
    await user.click(screen.getByRole("radio", { name: /Artists & Repertoire/ }));
    await user.click(screen.getByRole("button", { name: /save preference/i }));

    await waitFor(() =>
      expect(mockUpdateMyFounderPreference).toHaveBeenCalledWith({
        option: "artists_repertoire",
        otherText: null,
      }),
    );
    expect(await screen.findByText("Preference saved.")).toBeInTheDocument();
    // The stored preference now reflects the save.
    expect(screen.getByRole("radio", { name: /Artists & Repertoire/ })).toBeChecked();
  });

  it("shows a calm alert when the Founder status cannot be loaded", async () => {
    mockFetchMyFounder.mockRejectedValue(new Error("Network error"));

    render(<SubscriptionManagementPage />);

    await waitFor(() =>
      expect(screen.getByText("Failed to load your Founder status")).toHaveAttribute("role", "alert"),
    );
    expect(screen.queryByText("Founder Supporter")).toBeNull();
  });
});

describe("/settings/subscriptions access", () => {
  // A guard redirects by throwing, so the thrown value is the guard's result.
  const beforeLoad = async (pathname = "/settings/subscriptions"): Promise<unknown> => {
    try {
      await (
        route.beforeLoad as unknown as (args: { location: { pathname: string } }) => Promise<unknown>
      )({ location: { pathname } });
      return undefined;
    } catch (thrown) {
      return thrown;
    }
  };

  const signedIn = (isFounder: boolean): void => {
    mockFetchAuthStateServer.mockResolvedValue({
      user: { id: "u1" },
      roles: [],
      isPatron: false,
      isFounder,
      founderSince: null,
    });
  };

  it("lets a signed-in non-Founder in while the subscription feature is on", async () => {
    mockIsFeatureEnabled.mockReturnValue(true);
    signedIn(false);

    await beforeLoad();

    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it("redirects to / when the feature is off and the user is not a Founder", async () => {
    mockIsFeatureEnabled.mockReturnValue(false);
    signedIn(false);

    await beforeLoad();

    expect(mockRedirect).toHaveBeenCalledWith({ to: "/" });
  });

  it("stays open to a Founder even when the subscription feature is off", async () => {
    mockIsFeatureEnabled.mockReturnValue(false);
    signedIn(true);

    await beforeLoad();

    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it("never sends a guest to sign in while the feature is off", async () => {
    mockIsFeatureEnabled.mockReturnValue(false);
    mockFetchAuthStateServer.mockResolvedValue({
      user: null,
      roles: [],
      isPatron: false,
      isFounder: false,
      founderSince: null,
    });

    await beforeLoad();

    expect(mockRedirect).toHaveBeenCalledWith({ to: "/" });
    expect(mockRedirect).not.toHaveBeenCalledWith(
      expect.objectContaining({ search: expect.anything() }),
    );
  });

  it("reads the root route's shared auth state instead of fetching it a second time", async () => {
    mockIsFeatureEnabled.mockReturnValue(true);
    mockFetchAuthStateServer.mockClear();

    const thrown = await (
      route.beforeLoad as unknown as (args: {
        context: { authState: unknown };
        location: { pathname: string };
      }) => Promise<unknown>
    )({
      context: { authState: { user: { id: "u1" }, roles: [], isPatron: false, isFounder: false, founderSince: null } },
      location: { pathname: "/settings/subscriptions" },
    });

    // The resolved state is passed on to the loader as this route's own context.
    expect(thrown).toEqual({ authState: { user: { id: "u1" }, roles: [], isPatron: false, isFounder: false, founderSince: null } });
    expect(mockFetchAuthStateServer).not.toHaveBeenCalled();
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it("sends a signed-out visitor to login with a return path when the feature is on", async () => {
    mockIsFeatureEnabled.mockReturnValue(true);
    mockFetchAuthStateServer.mockResolvedValue({
      user: null,
      roles: [],
      isPatron: false,
      isFounder: false,
      founderSince: null,
    });

    await beforeLoad();

    expect(mockRedirect).toHaveBeenCalledWith({
      to: "/login",
      search: { returnTo: "/settings/subscriptions" },
    });
  });

  it("renders only the Founder card, with no recurring section, while the feature is off", async () => {
    mockIsFeatureEnabled.mockReturnValue(false);
    mockUseAuthExtras.mockReturnValue({
      roles: [],
      isPatron: false,
      isFounder: true,
      founderSince: "2026-12-01T12:00:00.000Z",
    });

    render(<SubscriptionManagementPage />);

    await screen.findByRole("heading", { level: 2, name: "Founder Supporter" });
    expect(screen.queryByRole("heading", { level: 2, name: "Recurring subscriptions" })).toBeNull();
    expect(mockFetchMySubscriptions).not.toHaveBeenCalled();
    expect(screen.getByText("You can change this at any time.")).toBeInTheDocument();
  });
});
