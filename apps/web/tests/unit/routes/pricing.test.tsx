import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import {
  makeMockFounderConfig,
  makeMockFounderMe,
} from "../../helpers/founder-fixtures.js";
import { makeMockPlan, makeMockUserSubscription } from "../../helpers/subscription-fixtures.js";
import { createAuthExtrasMock } from "../../helpers/auth-mock.js";
import { createRouterMock } from "../../helpers/router-mock.js";
import { extractRoute } from "../../helpers/route-test-utils.js";

// ── Hoisted Mocks ──

const {
  mockNavigate,
  mockUseLoaderData,
  mockUsePlatformAuth,
  mockUseSubscriptions,
  mockHandleCheckout,
  mockIsFeatureEnabled,
  mockCreateFounderCheckout,
  mockFetchMyFounder,
  mockNavigateExternal,
  mockFetchApiServer,
  mockUseAuthExtras,
} = vi.hoisted(() => ({
  mockNavigate: vi.fn(),
  mockUseLoaderData: vi.fn(),
  mockUsePlatformAuth: vi.fn(),
  mockUseSubscriptions: vi.fn(),
  mockHandleCheckout: vi.fn(),
  mockIsFeatureEnabled: vi.fn(),
  mockCreateFounderCheckout: vi.fn(),
  mockFetchMyFounder: vi.fn(),
  mockNavigateExternal: vi.fn(),
  mockFetchApiServer: vi.fn(),
  mockUseAuthExtras: vi.fn(),
}));

vi.mock("@tanstack/react-router", () =>
  createRouterMock({
    useLoaderData: mockUseLoaderData,
    useNavigate: () => mockNavigate,
  }),
);

vi.mock("../../../src/lib/api-server.js", () => ({
  fetchApiServer: mockFetchApiServer,
}));

vi.mock("../../../src/contexts/auth-extras-context.js", () =>
  createAuthExtrasMock({ useAuthExtras: mockUseAuthExtras }),
);

vi.mock("../../../src/hooks/use-platform-auth.js", () => ({
  usePlatformAuth: mockUsePlatformAuth,
}));

vi.mock("../../../src/hooks/use-subscriptions.js", () => ({
  useSubscriptions: mockUseSubscriptions,
}));

vi.mock("../../../src/hooks/use-checkout.js", () => ({
  useCheckout: (options?: { onError?: (message: string) => void }) => ({
    checkoutLoading: false,
    handleCheckout: (planId: string) => mockHandleCheckout(planId, options?.onError),
  }),
}));

vi.mock("../../../src/lib/config.js", () => ({
  DEMO_MODE: false,
  features: {},
  isFeatureEnabled: mockIsFeatureEnabled,
  isMinimalLaunchMode: () => false,
}));

vi.mock("../../../src/lib/founder.js", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    createFounderCheckout: mockCreateFounderCheckout,
    fetchMyFounder: mockFetchMyFounder,
  };
});

vi.mock("../../../src/lib/url.js", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return { ...actual, navigateExternal: mockNavigateExternal };
});

// ── Component and Route Under Test ──

const { component: PricingPage, route } = extractRoute(() => import("../../../src/routes/pricing.js"));

interface LoaderData {
  readonly plans: unknown[];
  readonly founderConfig: { readonly enabled: boolean };
}
const load = (): Promise<LoaderData> =>
  (route.loader as unknown as () => Promise<LoaderData>)();

// ── Fixtures ──

const FOUNDER_OFF = makeMockFounderConfig({ enabled: false });
const FOUNDER_ON = makeMockFounderConfig({ enabled: true });
const PLANS = [
  makeMockPlan({ id: "plan-monthly", name: "Monthly", price: 999, interval: "month" }),
  makeMockPlan({ id: "plan-yearly", name: "Yearly", price: 9999, interval: "year" }),
];

const OPERATOR_COPY =
  /We're growing a catalogue of interesting content such as interviews, behind-the-scenes footage, and fan interactions/;

// ── Test Lifecycle ──

beforeEach(() => {
  vi.clearAllMocks();
  window.sessionStorage.clear();
  mockIsFeatureEnabled.mockReturnValue(true);
  mockUsePlatformAuth.mockReturnValue({ isAuthenticated: false, isSubscribed: false });
  mockUseSubscriptions.mockReturnValue([]);
  mockUseAuthExtras.mockReturnValue({ roles: [], isPatron: false, isFounder: false, founderSince: null });
  mockUseLoaderData.mockReturnValue({ plans: PLANS, founderConfig: FOUNDER_OFF });
  mockHandleCheckout.mockResolvedValue(undefined);
  mockCreateFounderCheckout.mockResolvedValue("https://checkout.stripe.com/test");
  mockFetchMyFounder.mockResolvedValue(makeMockFounderMe({ isFounder: false, preference: null }));
  mockNavigateExternal.mockImplementation(() => undefined);
});

// The mailing-list form keeps an always-mounted, empty role="alert" region, so alerts are
// matched by their text rather than by role alone.
const alertWithText = async (text: RegExp): Promise<HTMLElement> => {
  const alerts = await screen.findAllByRole("alert");
  const match = alerts.find((alert) => text.test(alert.textContent ?? ""));
  if (match === undefined) throw new Error(`No alert matching ${String(text)}`);
  return match;
};

const renderFounderMode = (): ReturnType<typeof render> => {
  mockUseLoaderData.mockReturnValue({ plans: PLANS, founderConfig: FOUNDER_ON });
  return render(<PricingPage />);
};

// ── Tests ──

describe("PricingPage (fixed plans, Founder mode off)", () => {
  it("renders plan cards from loader data", () => {
    render(<PricingPage />);

    expect(screen.getByText("Monthly")).toBeInTheDocument();
    expect(screen.getByText("Yearly")).toBeInTheDocument();
  });

  it("shows the fixed-plan introduction and no Founder copy", () => {
    render(<PricingPage />);

    expect(screen.getByText(/We intend to grow a catalogue/)).toBeInTheDocument();
    expect(screen.queryByText(OPERATOR_COPY)).toBeNull();
    expect(screen.queryByText("Founder Supporter")).toBeNull();
  });

  it("shows empty state when loader returns no plans", () => {
    mockUseLoaderData.mockReturnValue({ plans: [], founderConfig: FOUNDER_OFF });

    render(<PricingPage />);

    expect(screen.getByText("No plans available.")).toBeInTheDocument();
  });

  it("subscribe button calls handleCheckout for authenticated users", async () => {
    const user = userEvent.setup();
    mockUsePlatformAuth.mockReturnValue({ isAuthenticated: true, isSubscribed: false });

    render(<PricingPage />);

    const subscribeButtons = screen.getAllByRole("button", { name: /subscribe/i });
    await user.click(subscribeButtons[0]!);

    await waitFor(() => {
      expect(mockHandleCheckout).toHaveBeenCalledWith("plan-monthly", expect.any(Function));
    });
  });

  it("a logged-out Subscribe click routes to /register with a return path to /pricing", async () => {
    const user = userEvent.setup();
    mockUsePlatformAuth.mockReturnValue({ isAuthenticated: false, isSubscribed: false });

    render(<PricingPage />);

    const subscribeButtons = screen.getAllByRole("button", { name: /subscribe/i });
    await user.click(subscribeButtons[0]!);

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith({
        to: "/register",
        search: { returnTo: "/pricing" },
      });
    });
    expect(mockNavigate).not.toHaveBeenCalledWith({ to: "/login" });
  });

  it("shows 'You're subscribed!' banner for subscribed users", () => {
    mockUsePlatformAuth.mockReturnValue({ isAuthenticated: true, isSubscribed: true });

    render(<PricingPage />);

    expect(screen.getByText("You're subscribed!")).toBeInTheDocument();
  });

  it("'Manage subscriptions' link points to /settings/subscriptions", () => {
    mockUsePlatformAuth.mockReturnValue({ isAuthenticated: true, isSubscribed: true });

    render(<PricingPage />);

    const link = screen.getByText("Manage subscriptions");
    expect(link).toHaveAttribute("href", "/settings/subscriptions");
  });

  it("shows creator note footer text", () => {
    render(<PricingPage />);

    expect(screen.getByText(/Want to support a specific creator/)).toBeInTheDocument();
  });

  it("passes onError callback that sets error state", async () => {
    const user = userEvent.setup();
    mockUsePlatformAuth.mockReturnValue({ isAuthenticated: true, isSubscribed: false });
    mockHandleCheckout.mockImplementation(
      (_planId: string, onError?: (message: string) => void) => {
        onError?.("Checkout failed");
        return Promise.resolve();
      },
    );

    render(<PricingPage />);

    const subscribeButtons = screen.getAllByRole("button", { name: /subscribe/i });
    await user.click(subscribeButtons[0]!);

    await waitFor(async () => {
      expect(await alertWithText(/Checkout failed/)).toBeInTheDocument();
    });
  });

  it("renders the mailing-list fallback under the plans", () => {
    render(<PricingPage />);

    expect(
      screen.getByRole("heading", { level: 2, name: "Not ready to subscribe?" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("form", { name: "Mailing list signup" })).toBeInTheDocument();
  });
});

describe("PricingPage (Founder mode)", () => {
  it("hides the fixed PlanCards and shows the operator's verbatim startup-phase copy", () => {
    renderFounderMode();

    expect(screen.queryByText("Yearly")).toBeNull();
    expect(screen.queryByText("$9.99")).toBeNull();
    expect(screen.queryByText("S/NC All Access")).toBeNull();
    expect(screen.queryByText(/We intend to grow a catalogue/)).toBeNull();
    expect(screen.getByText(OPERATOR_COPY)).toBeInTheDocument();
    expect(
      screen.getByText(
        /help decide what content and services we focus on next\.$/,
      ),
    ).toBeInTheDocument();
  });

  it("shows the transparent Founder badge note", () => {
    renderFounderMode();

    expect(
      screen.getByText("Includes a Founder badge on your profile and in live chat."),
    ).toBeInTheDocument();
  });

  it("renders the pay-what-you-want card: cadence, presets, custom amount and preference picker", () => {
    renderFounderMode();

    expect(screen.getByRole("heading", { level: 2, name: "Founder Supporter" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Monthly" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "One-time" })).not.toBeChecked();

    // Monthly presets $5 / $10 / $25 with the middle one suggested, plus Custom.
    expect(screen.getByRole("radio", { name: "$5.00" })).not.toBeChecked();
    expect(screen.getByRole("radio", { name: "$10.00" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "$25.00" })).not.toBeChecked();
    expect(screen.getByRole("radio", { name: "Custom" })).not.toBeChecked();

    expect(
      screen.getByText("What would you most like to see us focus on?"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("You can change this at any time in your settings."),
    ).toBeInTheDocument();
  });

  it("switches presets when the cadence changes to One-time", async () => {
    const user = userEvent.setup();
    renderFounderMode();

    await user.click(screen.getByRole("radio", { name: "One-time" }));

    expect(screen.getByRole("radio", { name: "$10.00" })).not.toBeChecked();
    expect(screen.getByRole("radio", { name: "$25.00" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "$50.00" })).toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: "$5.00" })).toBeNull();
  });

  it("keeps the mailing-list fallback below the card", () => {
    renderFounderMode();

    expect(
      screen.getByRole("heading", { level: 2, name: "Not ready to subscribe?" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("form", { name: "Mailing list signup" })).toBeInTheDocument();
  });

  it("does not show the fixed-plan subscribed banner for a subscriber", () => {
    mockUsePlatformAuth.mockReturnValue({ isAuthenticated: true, isSubscribed: true });
    mockUseSubscriptions.mockReturnValue([makeMockUserSubscription({ status: "active" })]);

    renderFounderMode();

    expect(screen.queryByText("You're subscribed!")).toBeNull();
  });

  describe("logged-out Continue (Flow 1)", () => {
    it("saves the pending choice to sessionStorage and routes to /register?returnTo=/pricing", async () => {
      const user = userEvent.setup();
      renderFounderMode();

      await user.click(screen.getByRole("radio", { name: "One-time" }));
      await user.click(screen.getByRole("radio", { name: "$50.00" }));
      await user.click(screen.getByRole("radio", { name: /First Party Content/ }));
      await user.click(screen.getByRole("button", { name: "Continue" }));

      await waitFor(() => {
        expect(mockNavigate).toHaveBeenCalledWith({
          to: "/register",
          search: { returnTo: "/pricing" },
        });
      });

      const raw = window.sessionStorage.getItem("snc:pending-founder-checkout");
      expect(raw).not.toBeNull();
      const draft = JSON.parse(raw ?? "{}") as Record<string, unknown>;
      expect(draft.cadence).toBe("one_time");
      expect(draft.amountCents).toBe(5000);
      expect(draft.preference).toEqual({ option: "first_party_content", otherText: null });
      expect(typeof draft.savedAt).toBe("number");
      expect(mockCreateFounderCheckout).not.toHaveBeenCalled();
    });

    it("restores a stored draft in an effect, clears storage and confirms with a banner", async () => {
      window.sessionStorage.setItem(
        "snc:pending-founder-checkout",
        JSON.stringify({
          cadence: "one_time",
          amountCents: 1234,
          preference: { option: "other", otherText: "More live sessions" },
          savedAt: Date.now() - 60_000,
        }),
      );

      renderFounderMode();

      await waitFor(() => {
        expect(screen.getByText(/We restored the support you chose earlier/)).toBeInTheDocument();
      });
      expect(screen.getByRole("radio", { name: "One-time" })).toBeChecked();
      expect(screen.getByRole("radio", { name: "Custom" })).toBeChecked();
      expect(screen.getByLabelText("Amount in dollars")).toHaveValue("12.34");
      expect(screen.getByRole("radio", { name: /Other/ })).toBeChecked();
      expect(screen.getByLabelText("Tell us what you would like to see")).toHaveValue(
        "More live sessions",
      );
      expect(window.sessionStorage.getItem("snc:pending-founder-checkout")).toBeNull();
    });

    it("ignores an expired draft", async () => {
      window.sessionStorage.setItem(
        "snc:pending-founder-checkout",
        JSON.stringify({
          cadence: "one_time",
          amountCents: 5000,
          preference: null,
          savedAt: Date.now() - 31 * 60 * 1000,
        }),
      );

      renderFounderMode();

      await waitFor(() => expect(mockFetchMyFounder).not.toHaveBeenCalled());
      expect(screen.queryByText(/We restored the support you chose earlier/)).toBeNull();
      expect(screen.getByRole("radio", { name: "Monthly" })).toBeChecked();
    });
  });

  describe("signed-in Continue", () => {
    beforeEach(() => {
      mockUsePlatformAuth.mockReturnValue({ isAuthenticated: true, isSubscribed: false });
    });

    it("labels the button for Stripe Checkout and posts the exact choice", async () => {
      const user = userEvent.setup();
      renderFounderMode();

      await user.click(screen.getByRole("radio", { name: "$25.00" }));
      await user.click(screen.getByRole("radio", { name: /Events and live shows/ }));
      await user.click(screen.getByRole("button", { name: "Continue to Stripe Checkout" }));

      await waitFor(() => {
        expect(mockCreateFounderCheckout).toHaveBeenCalledWith({
          cadence: "monthly",
          amountCents: 2500,
          preference: { option: "events_live_shows", otherText: null },
        });
      });
      expect(mockNavigateExternal).toHaveBeenCalledWith("https://checkout.stripe.com/test");
      expect(window.sessionStorage.getItem("snc:pending-founder-checkout")).toBeNull();
    });

    it("refuses an amount below the $1.00 floor", async () => {
      const user = userEvent.setup();
      renderFounderMode();

      await user.click(screen.getByRole("radio", { name: "Custom" }));
      await user.type(screen.getByLabelText("Amount in dollars"), "0.99");
      await user.click(screen.getByRole("button", { name: "Continue to Stripe Checkout" }));

      expect(await alertWithText(/minimum/)).toHaveTextContent("The minimum is $1.00.");
      expect(mockCreateFounderCheckout).not.toHaveBeenCalled();
    });

    it("refuses a non-numeric custom amount", async () => {
      const user = userEvent.setup();
      renderFounderMode();

      await user.click(screen.getByRole("radio", { name: "Custom" }));
      await user.type(screen.getByLabelText("Amount in dollars"), "ten");
      await user.click(screen.getByRole("button", { name: "Continue to Stripe Checkout" }));

      await waitFor(async () => {
        expect(await alertWithText(/dollar amount/)).toHaveTextContent(
          "Enter a dollar amount, like 10 or 12.50.",
        );
      });
      expect(mockCreateFounderCheckout).not.toHaveBeenCalled();
    });

    it("refuses an Other preference with empty text", async () => {
      const user = userEvent.setup();
      renderFounderMode();

      await user.click(screen.getByRole("radio", { name: /Other/ }));
      await user.click(screen.getByRole("button", { name: "Continue to Stripe Checkout" }));

      expect(await alertWithText(/Tell us what you would like to see/)).toHaveTextContent(
        "Tell us what you would like to see.",
      );
      expect(mockCreateFounderCheckout).not.toHaveBeenCalled();
    });

    it("shows the API's refusal message when checkout fails", async () => {
      const user = userEvent.setup();
      mockCreateFounderCheckout.mockRejectedValue(
        Object.assign(new Error("Founder supporter checkout is not currently enabled"), {
          statusCode: 403,
        }),
      );
      renderFounderMode();

      await user.click(screen.getByRole("button", { name: "Continue to Stripe Checkout" }));

      await waitFor(async () => {
        expect(await alertWithText(/not currently enabled/)).toHaveTextContent(
          "Founder supporter checkout is not currently enabled",
        );
      });
    });

    it("never asks for the Founder status of a signed-in visitor who is not a Founder", async () => {
      renderFounderMode();

      // The mount effect has run by now: a Founder would have been asked for their preference here.
      expect(mockFetchMyFounder).not.toHaveBeenCalled();
    });

    it("prefills the stored preference for a returning Founder", async () => {
      mockUseAuthExtras.mockReturnValue({
        roles: [],
        isPatron: true,
        isFounder: true,
        founderSince: "2026-12-01T12:00:00.000Z",
      });
      mockFetchMyFounder.mockResolvedValue(
        makeMockFounderMe({
          preference: { option: "artists_repertoire", otherText: null, isListed: true },
        }),
      );
      renderFounderMode();

      await waitFor(() => {
        expect(screen.getByRole("radio", { name: /Artists & Repertoire/ })).toBeChecked();
      });
    });

    it("does not prefill over a restored draft", async () => {
      window.sessionStorage.setItem(
        "snc:pending-founder-checkout",
        JSON.stringify({
          cadence: "monthly",
          amountCents: 5000,
          preference: { option: "creator_services", otherText: null },
          savedAt: Date.now(),
        }),
      );
      mockUseAuthExtras.mockReturnValue({
        roles: [],
        isPatron: true,
        isFounder: true,
        founderSince: "2026-12-01T12:00:00.000Z",
      });
      mockFetchMyFounder.mockResolvedValue(
        makeMockFounderMe({
          preference: { option: "artists_repertoire", otherText: null, isListed: true },
        }),
      );

      renderFounderMode();

      await waitFor(() => {
        expect(screen.getByRole("radio", { name: /Creator & professional services/ })).toBeChecked();
      });
      expect(mockFetchMyFounder).not.toHaveBeenCalled();
    });

    it("disables Monthly with a note pointing at settings when a platform subscription is active", () => {
      mockUseSubscriptions.mockReturnValue([makeMockUserSubscription({ status: "active" })]);

      renderFounderMode();

      const monthly = screen.getByRole("radio", { name: "Monthly" });
      expect(monthly).toBeDisabled();
      expect(screen.getByRole("radio", { name: "One-time" })).toBeChecked();
      const note = screen.getByText(/Monthly is off because you already have a platform subscription/);
      expect(within(note).getByRole("link", { name: "your settings" })).toHaveAttribute(
        "href",
        "/settings/subscriptions",
      );
    });

    it("treats a past_due platform subscription as blocking too", () => {
      mockUseSubscriptions.mockReturnValue([makeMockUserSubscription({ status: "past_due" })]);

      renderFounderMode();

      expect(screen.getByRole("radio", { name: "Monthly" })).toBeDisabled();
    });

    it("does not block Monthly for a creator-only subscription", () => {
      const creatorSub = makeMockUserSubscription({ status: "active" });
      mockUseSubscriptions.mockReturnValue([
        { ...creatorSub, plan: { ...creatorSub.plan, type: "creator" } },
      ]);

      renderFounderMode();

      expect(screen.getByRole("radio", { name: "Monthly" })).not.toBeDisabled();
    });
  });

  describe("prop transitions after mount", () => {
    it("keeps a restored draft once the session flips to signed in, without fetching the stored preference", async () => {
      window.sessionStorage.setItem(
        "snc:pending-founder-checkout",
        JSON.stringify({
          cadence: "monthly",
          amountCents: 2500,
          preference: { option: "creator_services", otherText: null },
          savedAt: Date.now(),
        }),
      );
      // The stored preference differs from the draft's, so a prefill would be visible in the picker.
      mockUseAuthExtras.mockReturnValue({
        roles: [],
        isPatron: true,
        isFounder: true,
        founderSince: "2026-12-01T12:00:00.000Z",
      });
      mockFetchMyFounder.mockResolvedValue(
        makeMockFounderMe({
          preference: { option: "artists_repertoire", otherText: null, isListed: true },
        }),
      );
      mockUsePlatformAuth.mockReturnValue({ isAuthenticated: false, isSubscribed: false });
      const { rerender } = renderFounderMode();

      await waitFor(() => {
        expect(screen.getByText(/We restored the support you chose earlier/)).toBeInTheDocument();
      });
      expect(screen.getByRole("radio", { name: /Creator & professional services/ })).toBeChecked();

      // SSR hydration or an OAuth return: the same page learns the visitor is signed in.
      mockUsePlatformAuth.mockReturnValue({ isAuthenticated: true, isSubscribed: false });
      rerender(<PricingPage />);

      await waitFor(() => {
        expect(
          screen.getByText(/Welcome back! Your earlier choices were restored/),
        ).toBeInTheDocument();
      });
      expect(mockFetchMyFounder).not.toHaveBeenCalled();
      expect(screen.getByRole("radio", { name: "Monthly" })).toBeChecked();
      expect(screen.getByRole("radio", { name: "$25.00" })).toBeChecked();
      expect(screen.getByRole("radio", { name: /Creator & professional services/ })).toBeChecked();
      expect(
        screen.getByRole("radio", { name: /Artists & Repertoire/ }),
      ).not.toBeChecked();
    });

    it("carries a $5.00 monthly choice onto Custom when Monthly becomes blocked, and submits $5.00 as one-time", async () => {
      const user = userEvent.setup();
      mockUsePlatformAuth.mockReturnValue({ isAuthenticated: true, isSubscribed: false });
      mockUseSubscriptions.mockReturnValue([]);
      const { rerender } = renderFounderMode();

      await user.click(screen.getByRole("radio", { name: "$5.00" }));
      expect(screen.getByRole("radio", { name: "$5.00" })).toBeChecked();

      // The subscriptions query resolves after mount: an active platform subscription blocks Monthly.
      mockUseSubscriptions.mockReturnValue([makeMockUserSubscription({ status: "active" })]);
      rerender(<PricingPage />);

      expect(screen.getByRole("radio", { name: "One-time" })).toBeChecked();
      expect(screen.queryByRole("radio", { name: "$5.00" })).toBeNull();
      expect(screen.getByRole("radio", { name: "Custom" })).toBeChecked();
      expect(screen.getByLabelText("Amount in dollars")).toHaveValue("5.00");

      await user.click(screen.getByRole("button", { name: "Continue to Stripe Checkout" }));

      await waitFor(() => {
        expect(mockCreateFounderCheckout).toHaveBeenCalledWith({
          cadence: "one_time",
          amountCents: 500,
          preference: null,
        });
      });
    });

    it("keeps a $10.00 monthly choice on the $10.00 one-time preset when Monthly becomes blocked", async () => {
      const user = userEvent.setup();
      mockUsePlatformAuth.mockReturnValue({ isAuthenticated: true, isSubscribed: false });
      mockUseSubscriptions.mockReturnValue([]);
      const { rerender } = renderFounderMode();

      // $10.00 is the suggested monthly preset and is also a one-time preset.
      expect(screen.getByRole("radio", { name: "$10.00" })).toBeChecked();

      mockUseSubscriptions.mockReturnValue([makeMockUserSubscription({ status: "active" })]);
      rerender(<PricingPage />);

      expect(screen.getByRole("radio", { name: "One-time" })).toBeChecked();
      expect(screen.getByRole("radio", { name: "$10.00" })).toBeChecked();
      expect(screen.getByRole("radio", { name: "Custom" })).not.toBeChecked();
      expect(screen.queryByLabelText("Amount in dollars")).toBeNull();

      await user.click(screen.getByRole("button", { name: "Continue to Stripe Checkout" }));

      await waitFor(() => {
        expect(mockCreateFounderCheckout).toHaveBeenCalledWith({
          cadence: "one_time",
          amountCents: 1000,
          preference: null,
        });
      });
    });
  });
});

describe("PricingPage when the subscription feature is disabled", () => {
  beforeEach(() => {
    mockIsFeatureEnabled.mockImplementation((flag: string) => flag !== "subscription");
  });

  it("renders the Coming Soon page", () => {
    render(<PricingPage />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Subscriptions — Coming Soon" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to Home" })).toHaveAttribute("href", "/");
  });

  it("adds the 'Stay in the loop' mailing-list form below it", () => {
    render(<PricingPage />);

    expect(
      screen.getByRole("heading", { level: 2, name: "Stay in the loop" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("form", { name: "Mailing list signup" })).toBeInTheDocument();
  });

  it("contains exactly one 'Coming Soon' text so strict-mode locators resolve", () => {
    render(<PricingPage />);

    expect(screen.getAllByText(/coming soon/i)).toHaveLength(1);
  });

  it("renders no plan cards, Founder card or pricing heading", () => {
    render(<PricingPage />);

    expect(screen.queryByText("Monthly")).toBeNull();
    expect(screen.queryByText("Founder Supporter")).toBeNull();
    expect(screen.queryByRole("heading", { level: 1, name: "Support the Collective" })).toBeNull();
    expect(screen.queryByRole("heading", { level: 2, name: "Not ready to subscribe?" })).toBeNull();
  });
});

describe("PricingPage loader", () => {
  it("fetches nothing while the subscription feature is off", async () => {
    mockIsFeatureEnabled.mockImplementation((flag: string) => flag !== "subscription");

    const data = await load();

    expect(mockFetchApiServer).not.toHaveBeenCalled();
    expect(data.plans).toEqual([]);
    expect(data.founderConfig.enabled).toBe(false);
  });

  it("fetches plans and the Founder config concurrently", async () => {
    mockFetchApiServer.mockImplementation(async ({ data }: { data: string }) => {
      if (data === "/api/subscriptions/founder/config") return { ...FOUNDER_ON };
      return { plans: PLANS };
    });

    const data = await load();

    expect(mockFetchApiServer).toHaveBeenCalledTimes(2);
    expect(data.plans).toEqual(PLANS);
    expect(data.founderConfig.enabled).toBe(true);
  });

  it("falls back to a disabled Founder config when that endpoint fails", async () => {
    mockFetchApiServer.mockImplementation(async ({ data }: { data: string }) => {
      if (data === "/api/subscriptions/founder/config") throw new Error("503");
      return { plans: PLANS };
    });

    const data = await load();

    expect(data.plans).toEqual(PLANS);
    expect(data.founderConfig.enabled).toBe(false);
  });

  it("falls back to a disabled Founder config when the payload violates the response shape", async () => {
    // Each variant breaks one constraint of the shared FounderConfigResponseSchema, which the
    // loader's zod/mini mirror has to refuse the same way: a negative floor, a non-integer
    // ceiling, and a preference option that is not the {key,label,description} shape.
    for (const malformed of [
      { ...FOUNDER_ON, minAmountCents: -1 },
      { ...FOUNDER_ON, maxAmountCents: 12.5 },
      { ...FOUNDER_ON, preferenceOptions: [{ key: "other" }] },
    ]) {
      mockFetchApiServer.mockImplementation(async ({ data }: { data: string }) => {
        if (data === "/api/subscriptions/founder/config") return malformed;
        return { plans: PLANS };
      });

      const data = await load();

      expect(data.plans).toEqual(PLANS);
      expect(data.founderConfig.enabled).toBe(false);
    }
  });

  it("falls back to no plans when the plans endpoint fails", async () => {
    mockFetchApiServer.mockImplementation(async ({ data }: { data: string }) => {
      if (data === "/api/subscriptions/founder/config") return { ...FOUNDER_ON };
      throw new Error("500");
    });

    const data = await load();

    expect(data.plans).toEqual([]);
    expect(data.founderConfig.enabled).toBe(true);
  });
});
