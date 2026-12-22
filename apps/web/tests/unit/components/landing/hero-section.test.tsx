import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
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
  mockIsFeatureEnabled,
} = vi.hoisted(() => ({
  mockUseSession: vi.fn(),
  mockNavigate: vi.fn(),
  mockCreateCheckout: vi.fn(),
  mockFetchMySubscriptions: vi.fn(),
  mockNavigateExternal: vi.fn(),
  mockIsFeatureEnabled: vi.fn(),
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

vi.mock("../../../../src/lib/config.js", () => ({
  DEMO_MODE: false,
  features: {},
  isFeatureEnabled: mockIsFeatureEnabled,
}));

// ── Import component under test (after mocks) ──

import { HeroSection } from "../../../../src/components/landing/hero-section.js";

// ── Shared fixtures ──

const DEFAULT_PLANS = [makeMockPlan({ id: "plan-platform-monthly" })];
const FOUNDER_OFF = makeMockFounderConfig({ enabled: false });
const FOUNDER_ON = makeMockFounderConfig({ enabled: true });

// ── Test Lifecycle ──

beforeEach(() => {
  mockIsFeatureEnabled.mockReturnValue(true);
  mockUseSession.mockReturnValue(makeMockSessionResult());
  mockFetchMySubscriptions.mockResolvedValue([]);
  mockCreateCheckout.mockResolvedValue("https://checkout.stripe.com/test");
});

// ── Tests ──

describe("HeroSection", () => {
  describe("static content", () => {
    it("renders heading text", () => {
      render(<HeroSection plans={DEFAULT_PLANS} founderConfig={FOUNDER_OFF} />);

      expect(
        screen.getByRole("heading", { level: 1, name: "Signal to Noise Collective" }),
      ).toBeInTheDocument();
    });

    it("renders subheading paragraph", () => {
      render(<HeroSection plans={DEFAULT_PLANS} founderConfig={FOUNDER_OFF} />);

      expect(
        screen.getByText(/A platform cooperative offering media services/),
      ).toBeInTheDocument();
    });

    it("renders 'Browse Free Content' link with href to /feed", () => {
      render(<HeroSection plans={DEFAULT_PLANS} founderConfig={FOUNDER_OFF} />);

      const link = screen.getByRole("link", { name: "Browse Free Content" });
      expect(link).toBeInTheDocument();
      expect(link).toHaveAttribute("href", "/feed");
    });
  });

  describe("unauthenticated visitor", () => {
    it("renders 'Subscribe' button", () => {
      mockUseSession.mockReturnValue(makeMockSessionResult());

      render(<HeroSection plans={DEFAULT_PLANS} founderConfig={FOUNDER_OFF} />);

      expect(screen.getByRole("button", { name: "Subscribe" })).toBeInTheDocument();
    });

    it("navigates to /pricing on Subscribe click (Flow 1), never to /login", async () => {
      const user = userEvent.setup();
      mockUseSession.mockReturnValue(makeMockSessionResult());

      render(<HeroSection plans={DEFAULT_PLANS} founderConfig={FOUNDER_OFF} />);

      await user.click(screen.getByRole("button", { name: "Subscribe" }));

      await waitFor(() => {
        expect(mockNavigate).toHaveBeenCalledWith({ to: "/pricing" });
      });
      expect(mockNavigate).not.toHaveBeenCalledWith({ to: "/login" });
    });
  });

  describe("Founder mode", () => {
    it("sends a signed-in non-subscriber to /pricing instead of a fixed-plan checkout", async () => {
      const user = userEvent.setup();
      mockUseSession.mockReturnValue(makeLoggedInSessionResult());
      mockFetchMySubscriptions.mockResolvedValue([]);

      render(<HeroSection plans={DEFAULT_PLANS} founderConfig={FOUNDER_ON} />);

      await waitFor(() => {
        expect(screen.getByRole("button", { name: "Subscribe" })).toBeInTheDocument();
      });

      await user.click(screen.getByRole("button", { name: "Subscribe" }));

      await waitFor(() => {
        expect(mockNavigate).toHaveBeenCalledWith({ to: "/pricing" });
      });
      expect(mockCreateCheckout).not.toHaveBeenCalled();
    });

    it("still sends a signed-in non-subscriber straight to checkout when Founder mode is off", async () => {
      const user = userEvent.setup();
      mockUseSession.mockReturnValue(makeLoggedInSessionResult());
      mockFetchMySubscriptions.mockResolvedValue([]);

      render(<HeroSection plans={DEFAULT_PLANS} founderConfig={FOUNDER_OFF} />);

      await waitFor(() => {
        expect(screen.getByRole("button", { name: "Subscribe" })).toBeInTheDocument();
      });

      await user.click(screen.getByRole("button", { name: "Subscribe" }));

      await waitFor(() => {
        expect(mockCreateCheckout).toHaveBeenCalledWith("plan-platform-monthly");
      });
    });
  });

  describe("authenticated but unsubscribed user", () => {
    it("renders 'Subscribe' button", async () => {
      mockUseSession.mockReturnValue(makeLoggedInSessionResult());
      mockFetchMySubscriptions.mockResolvedValue([]);

      render(<HeroSection plans={DEFAULT_PLANS} founderConfig={FOUNDER_OFF} />);

      await waitFor(() => {
        expect(screen.getByRole("button", { name: "Subscribe" })).toBeInTheDocument();
      });
    });

    it("calls createCheckout on Subscribe click", async () => {
      const user = userEvent.setup();
      mockUseSession.mockReturnValue(makeLoggedInSessionResult());
      mockFetchMySubscriptions.mockResolvedValue([]);

      render(<HeroSection plans={DEFAULT_PLANS} founderConfig={FOUNDER_OFF} />);

      await waitFor(() => {
        expect(screen.getByRole("button", { name: "Subscribe" })).toBeInTheDocument();
      });

      await user.click(screen.getByRole("button", { name: "Subscribe" }));

      await waitFor(() => {
        expect(mockCreateCheckout).toHaveBeenCalledWith("plan-platform-monthly");
      });
    });

    it("redirects to Stripe Checkout URL", async () => {
      const user = userEvent.setup();
      mockUseSession.mockReturnValue(makeLoggedInSessionResult());
      mockFetchMySubscriptions.mockResolvedValue([]);

      render(<HeroSection plans={DEFAULT_PLANS} founderConfig={FOUNDER_OFF} />);

      await waitFor(() => {
        expect(screen.getByRole("button", { name: "Subscribe" })).toBeInTheDocument();
      });

      await user.click(screen.getByRole("button", { name: "Subscribe" }));

      await waitFor(() => {
        expect(mockNavigateExternal).toHaveBeenCalledWith("https://checkout.stripe.com/test");
      });
    });

    it("navigates to /pricing when no plans loaded", async () => {
      const user = userEvent.setup();
      mockUseSession.mockReturnValue(makeLoggedInSessionResult());
      mockFetchMySubscriptions.mockResolvedValue([]);

      render(<HeroSection plans={[]} founderConfig={FOUNDER_OFF} />);

      await waitFor(() => {
        expect(screen.getByRole("button", { name: "Subscribe" })).toBeInTheDocument();
      });

      await user.click(screen.getByRole("button", { name: "Subscribe" }));

      await waitFor(() => {
        expect(mockNavigate).toHaveBeenCalledWith({ to: "/pricing" });
      });
    });

    it("navigates to /pricing on checkout failure", async () => {
      const user = userEvent.setup();
      mockUseSession.mockReturnValue(makeLoggedInSessionResult());
      mockFetchMySubscriptions.mockResolvedValue([]);
      mockCreateCheckout.mockRejectedValue(new Error("Checkout failed"));

      render(<HeroSection plans={DEFAULT_PLANS} founderConfig={FOUNDER_OFF} />);

      await waitFor(() => {
        expect(screen.getByRole("button", { name: "Subscribe" })).toBeInTheDocument();
      });

      await user.click(screen.getByRole("button", { name: "Subscribe" }));

      await waitFor(() => {
        expect(mockNavigate).toHaveBeenCalledWith({ to: "/pricing" });
      });
    });
  });

  describe("subscribed user", () => {
    it("renders 'Explore Content' link instead of Subscribe button", async () => {
      mockUseSession.mockReturnValue(makeLoggedInSessionResult());
      mockFetchMySubscriptions.mockResolvedValue([
        makeMockUserSubscription({ status: "active" }),
      ]);

      render(<HeroSection plans={DEFAULT_PLANS} founderConfig={FOUNDER_OFF} />);

      await waitFor(() => {
        const link = screen.getByRole("link", { name: "Explore Content" });
        expect(link).toBeInTheDocument();
        expect(link).toHaveAttribute("href", "/feed");
      });

      expect(screen.queryByRole("button", { name: "Subscribe" })).toBeNull();
    });
  });

  describe("under-construction variant", () => {
    it("shows construction message when subscription is disabled", () => {
      mockIsFeatureEnabled.mockImplementation(
        (flag: string) => flag !== "subscription",
      );

      render(<HeroSection plans={[]} founderConfig={FOUNDER_OFF} />);

      expect(
        screen.getByText(/We're building a cooperatively-owned community platform/),
      ).toBeInTheDocument();
      expect(screen.getByText("Coming Soon")).toBeInTheDocument();
    });

    it("hides Subscribe button and Browse link when under construction", () => {
      mockIsFeatureEnabled.mockImplementation(
        (flag: string) => flag !== "subscription",
      );

      render(<HeroSection plans={[]} founderConfig={FOUNDER_OFF} />);

      expect(screen.queryByRole("button", { name: "Subscribe" })).toBeNull();
      expect(screen.queryByRole("link", { name: "Browse Free Content" })).toBeNull();
    });

    it("still renders heading in under-construction mode", () => {
      mockIsFeatureEnabled.mockImplementation(
        (flag: string) => flag !== "subscription",
      );

      render(<HeroSection plans={[]} founderConfig={FOUNDER_OFF} />);

      expect(
        screen.getByRole("heading", { level: 1, name: "Signal to Noise Collective" }),
      ).toBeInTheDocument();
    });

    it("hides tagline in under-construction mode", () => {
      mockIsFeatureEnabled.mockImplementation(
        (flag: string) => flag !== "subscription",
      );

      render(<HeroSection plans={[]} founderConfig={FOUNDER_OFF} />);

      expect(screen.queryByText(/We cut through the noise/)).toBeNull();
    });
  });
});
