import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import {
  makeMockSessionResult,
  makeLoggedInSessionResult,
} from "../../../helpers/auth-fixtures.js";
import { makeMockFounderConfig } from "../../../helpers/founder-fixtures.js";
import { makeMockPlan, makeMockUserSubscription } from "../../../helpers/subscription-fixtures.js";
import { createRouterMock } from "../../../helpers/router-mock.js";
import { createAuthMock } from "../../../helpers/auth-mock.js";

// ── Hoisted Mocks ──

const {
  mockUseSession,
  mockNavigate,
  mockCreateCheckout,
  mockFetchMySubscriptions,
  mockNavigateExternal,
} = vi.hoisted(() => ({
  mockUseSession: vi.fn(),
  mockNavigate: vi.fn(),
  mockCreateCheckout: vi.fn(),
  mockFetchMySubscriptions: vi.fn(),
  mockNavigateExternal: vi.fn(),
}));

vi.mock("@tanstack/react-router", () =>
  createRouterMock({ useNavigate: () => mockNavigate }),
);

vi.mock("../../../../src/lib/auth.js", () =>
  createAuthMock({ useSession: mockUseSession }),
);

vi.mock("../../../../src/lib/subscription.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../../src/lib/subscription.js")>();
  return {
    ...actual,
    createCheckout: mockCreateCheckout,
    fetchMySubscriptions: mockFetchMySubscriptions,
  };
});

vi.mock("../../../../src/lib/url.js", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return { ...actual, navigateExternal: mockNavigateExternal };
});

vi.mock("../../../../src/components/subscription/plan-card.js", async () => {
  const React = await import("react");
  return {
    PlanCard: ({
      plan,
      onSubscribe,
    }: {
      plan: { id: string; name: string };
      onSubscribe: (id: string) => void;
    }) =>
      React.createElement(
        "div",
        { "data-testid": `plan-card-${plan.id}` },
        React.createElement("span", null, plan.name),
        React.createElement(
          "button",
          { onClick: () => onSubscribe(plan.id) },
          "Subscribe",
        ),
      ),
  };
});

// ── Import component under test (after mocks) ──

import { LandingPricing } from "../../../../src/components/landing/landing-pricing.js";
import { FOUNDER_HIGHLIGHTS } from "../../../../src/components/subscription/founder-copy.js";

// ── Shared fixtures ──

const DEFAULT_PLANS = [makeMockPlan({ id: "plan-platform-monthly" })];
const FOUNDER_OFF = makeMockFounderConfig({ enabled: false });
const FOUNDER_ON = makeMockFounderConfig({ enabled: true });

// ── Test Lifecycle ──

beforeEach(() => {
  mockUseSession.mockReturnValue(makeMockSessionResult());
  mockFetchMySubscriptions.mockResolvedValue([]);
  mockCreateCheckout.mockReset();
  mockCreateCheckout.mockResolvedValue("https://checkout.stripe.com/test");
});

// ── Tests ──

describe("LandingPricing", () => {
  describe("success state", () => {
    it("renders section heading 'Support the Collective'", () => {
      render(<LandingPricing plans={DEFAULT_PLANS} founderConfig={FOUNDER_OFF} />);

      expect(
        screen.getByRole("heading", { level: 2, name: "Support the Collective" }),
      ).toBeInTheDocument();
    });

    it("renders subheading text", () => {
      render(<LandingPricing plans={DEFAULT_PLANS} founderConfig={FOUNDER_OFF} />);

      expect(
        screen.getByText(/independent creator cooperative a reality/),
      ).toBeInTheDocument();
    });

    it("renders PlanCard for each platform plan", () => {
      const plans = [
        makeMockPlan({ id: "plan-platform-monthly", name: "S/NC All Access" }),
      ];

      render(<LandingPricing plans={plans} founderConfig={FOUNDER_OFF} />);

      expect(screen.getByTestId("plan-card-plan-platform-monthly")).toBeInTheDocument();
      expect(screen.getByText("S/NC All Access")).toBeInTheDocument();
    });

    it("renders 'Learn more about pricing' link with href to /pricing", () => {
      render(<LandingPricing plans={DEFAULT_PLANS} founderConfig={FOUNDER_OFF} />);

      const link = screen.getByRole("link", { name: /learn more about pricing/i });
      expect(link).toBeInTheDocument();
      expect(link).toHaveAttribute("href", "/pricing");
    });
  });

  describe("subscribed state", () => {
    it("shows 'You're subscribed!' message when user has active platform subscription", async () => {
      mockUseSession.mockReturnValue(makeLoggedInSessionResult());
      mockFetchMySubscriptions.mockResolvedValue([
        makeMockUserSubscription({ status: "active" }),
      ]);

      render(<LandingPricing plans={DEFAULT_PLANS} founderConfig={FOUNDER_OFF} />);

      await waitFor(() => {
        expect(screen.getByText("You're subscribed!")).toBeInTheDocument();
      });
    });

    it("shows link to /feed in subscribed state", async () => {
      mockUseSession.mockReturnValue(makeLoggedInSessionResult());
      mockFetchMySubscriptions.mockResolvedValue([
        makeMockUserSubscription({ status: "active" }),
      ]);

      render(<LandingPricing plans={DEFAULT_PLANS} founderConfig={FOUNDER_OFF} />);

      await waitFor(() => {
        const link = screen.getByRole("link", { name: "Explore content" });
        expect(link).toBeInTheDocument();
        expect(link).toHaveAttribute("href", "/feed");
      });
    });

    it("fetches subscriptions when session data exists", async () => {
      mockUseSession.mockReturnValue(makeLoggedInSessionResult());

      render(<LandingPricing plans={DEFAULT_PLANS} founderConfig={FOUNDER_OFF} />);

      await waitFor(() => {
        expect(mockFetchMySubscriptions).toHaveBeenCalled();
      });
    });
  });

  describe("subscribe flow", () => {
    it("navigates a logged-out Subscribe click to /pricing, never to /login", async () => {
      const user = userEvent.setup();
      mockUseSession.mockReturnValue(makeMockSessionResult());

      render(<LandingPricing plans={DEFAULT_PLANS} founderConfig={FOUNDER_OFF} />);

      await waitFor(() => {
        expect(screen.getByRole("button", { name: "Subscribe" })).toBeInTheDocument();
      });

      await user.click(screen.getByRole("button", { name: "Subscribe" }));

      await waitFor(() => {
        expect(mockNavigate).toHaveBeenCalledWith({ to: "/pricing" });
      });
      expect(mockNavigate).not.toHaveBeenCalledWith({ to: "/login" });
    });

    it("calls createCheckout with plan ID when authenticated", async () => {
      const user = userEvent.setup();
      mockUseSession.mockReturnValue(makeLoggedInSessionResult());
      mockFetchMySubscriptions.mockResolvedValue([]);

      render(<LandingPricing plans={DEFAULT_PLANS} founderConfig={FOUNDER_OFF} />);

      await waitFor(() => {
        expect(screen.getByRole("button", { name: "Subscribe" })).toBeInTheDocument();
      });

      await user.click(screen.getByRole("button", { name: "Subscribe" }));

      await waitFor(() => {
        expect(mockCreateCheckout).toHaveBeenCalledWith("plan-platform-monthly");
      });
    });
  });

  describe("empty state", () => {
    it("shows empty message when no plans available (empty array)", () => {
      render(<LandingPricing plans={[]} founderConfig={FOUNDER_OFF} />);

      expect(screen.getByText(/Membership plans coming soon/)).toBeInTheDocument();
    });
  });

  describe("Founder mode", () => {
    it("hides the fixed PlanCards and shows the operator's startup-phase copy", () => {
      render(<LandingPricing plans={DEFAULT_PLANS} founderConfig={FOUNDER_ON} />);

      expect(screen.queryByTestId("plan-card-plan-platform-monthly")).toBeNull();
      expect(
        screen.getByText(
          /in our startup phase we're instead offering a pay-what-you-want founder subscription/,
        ),
      ).toBeInTheDocument();
      expect(screen.queryByText(/We intend to grow a catalogue/)).toBeNull();
    });

    it("offers one call to action, named for the action rather than the heading, straight to /pricing", () => {
      render(<LandingPricing plans={DEFAULT_PLANS} founderConfig={FOUNDER_ON} />);

      const cta = screen.getByRole("link", { name: "Become a Founder Supporter" });
      expect(cta).toHaveAttribute("href", "/pricing");
      expect(screen.queryByRole("link", { name: "Support the Collective" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Subscribe" })).toBeNull();
      expect(screen.queryByRole("link", { name: /learn more about pricing/i })).toBeNull();
    });

    it("does not call checkout in Founder mode", async () => {
      const user = userEvent.setup();
      mockUseSession.mockReturnValue(makeLoggedInSessionResult());
      mockFetchMySubscriptions.mockResolvedValue([]);

      render(<LandingPricing plans={DEFAULT_PLANS} founderConfig={FOUNDER_ON} />);

      await user.click(screen.getByRole("link", { name: "Become a Founder Supporter" }));

      expect(mockCreateCheckout).not.toHaveBeenCalled();
    });

    it("lists the offer's three facts in an accessible list beside the call to action", () => {
      render(<LandingPricing plans={DEFAULT_PLANS} founderConfig={FOUNDER_ON} />);

      expect(screen.getByRole("link", { name: "Become a Founder Supporter" })).toBeInTheDocument();

      const highlights = screen.getByRole("list", { name: "Founder Supporter highlights" });
      expect(
        within(highlights).getAllByRole("listitem").map((item) => item.textContent),
      ).toEqual(["Pay what you want", "Monthly or one-time", "Founder badge"]);
    });

    it("leaves the fixed-plans section without the highlights while Founder mode is off", () => {
      render(<LandingPricing plans={DEFAULT_PLANS} founderConfig={FOUNDER_OFF} />);

      expect(screen.queryByRole("list", { name: "Founder Supporter highlights" })).toBeNull();
      for (const highlight of FOUNDER_HIGHLIGHTS) {
        expect(screen.queryByText(highlight)).toBeNull();
      }
    });

    it("keeps the subscribed banner for a subscriber even in Founder mode, without the call to action or highlights", async () => {
      mockUseSession.mockReturnValue(makeLoggedInSessionResult());
      mockFetchMySubscriptions.mockResolvedValue([
        makeMockUserSubscription({ status: "active" }),
      ]);

      render(<LandingPricing plans={DEFAULT_PLANS} founderConfig={FOUNDER_ON} />);

      await waitFor(() => {
        expect(screen.getByText("You're subscribed!")).toBeInTheDocument();
      });
      expect(screen.queryByRole("link", { name: "Become a Founder Supporter" })).toBeNull();
      expect(screen.queryByRole("list", { name: "Founder Supporter highlights" })).toBeNull();
    });
  });
});
