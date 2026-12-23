import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { makeMockCreatorProfileResponse } from "../../helpers/creator-fixtures.js";
import { makeMockPlan } from "../../helpers/subscription-fixtures.js";
import { createRouterMock } from "../../helpers/router-mock.js";
import { createAuthMock } from "../../helpers/auth-mock.js";

// ── Hoisted Mocks ──

const { mockUseSession, mockCreateCheckout, mockNavigateExternal, mockApiMutate } = vi.hoisted(() => ({
  mockUseSession: vi.fn(),
  mockCreateCheckout: vi.fn(),
  mockNavigateExternal: vi.fn(),
  mockApiMutate: vi.fn(),
}));

vi.mock("../../../src/lib/auth.js", () =>
  createAuthMock({ useSession: mockUseSession }),
);

vi.mock("../../../src/lib/subscription.js", () => ({
  createCheckout: mockCreateCheckout,
}));

vi.mock("../../../src/lib/url.js", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return { ...actual, navigateExternal: mockNavigateExternal };
});

vi.mock("../../../src/lib/fetch-utils.js", () => ({
  apiMutate: mockApiMutate,
  apiGet: vi.fn().mockResolvedValue({ isFollowing: false, followerCount: 0 }),
}));

vi.mock("@tanstack/react-router", () => createRouterMock());

// ── Import component under test (after mocks) ──

import { CreatorHeader } from "../../../src/components/creator/creator-header.js";

// ── Test Lifecycle ──

beforeEach(() => {
  mockUseSession.mockReturnValue({ data: { user: { id: "user-1" } } });
  mockCreateCheckout.mockResolvedValue("https://checkout.stripe.com/test");
  mockApiMutate.mockResolvedValue(undefined);
});

// ── Tests ──

describe("CreatorHeader", () => {
  // ── Existing tests (preserved, adapted to new mocks) ──

  it("renders display name as heading", () => {
    const creator = makeMockCreatorProfileResponse({ displayName: "Alice Music" });
    render(<CreatorHeader creator={creator} />);
    expect(screen.getByRole("heading", { level: 1, name: "Alice Music" })).toBeInTheDocument();
  });

  it("renders banner image when bannerUrl is present", () => {
    const creator = makeMockCreatorProfileResponse({
      displayName: "Alice Music",
      bannerUrl: "/api/creators/creator-1/banner",
    });
    render(<CreatorHeader creator={creator} />);
    const banner = screen.getByRole("img", { name: "Alice Music banner" });
    expect(banner).toHaveAttribute("src", "/api/creators/creator-1/banner");
  });

  it("renders banner placeholder when bannerUrl is null", () => {
    const creator = makeMockCreatorProfileResponse({ bannerUrl: null });
    render(<CreatorHeader creator={creator} />);
    expect(screen.queryByRole("img", { name: /banner/ })).toBeNull();
  });

  it("renders avatar image when avatarUrl is present", () => {
    const creator = makeMockCreatorProfileResponse({
      displayName: "Alice Music",
      avatarUrl: "/api/creators/creator-1/avatar",
    });
    render(<CreatorHeader creator={creator} />);
    const avatar = screen.getByRole("img", { name: "Alice Music avatar" });
    expect(avatar).toHaveAttribute("src", "/api/creators/creator-1/avatar");
  });

  it("renders avatar placeholder when avatarUrl is null", () => {
    const creator = makeMockCreatorProfileResponse({ avatarUrl: null });
    render(<CreatorHeader creator={creator} />);
    expect(screen.queryByRole("img", { name: /avatar/ })).toBeNull();
  });

  it("renders bio paragraphs split on double newlines", () => {
    const creator = makeMockCreatorProfileResponse({
      bio: "First paragraph.\n\nSecond paragraph.",
    });
    render(<CreatorHeader creator={creator} />);
    expect(screen.getByText("First paragraph.")).toBeInTheDocument();
    expect(screen.getByText("Second paragraph.")).toBeInTheDocument();
  });

  it("does not render bio when bio is null", () => {
    const creator = makeMockCreatorProfileResponse({
      displayName: "No Bio Creator",
      bio: null,
    });
    render(<CreatorHeader creator={creator} />);
    expect(screen.getByText("No Bio Creator")).toBeInTheDocument();
    expect(screen.queryByText("A test creator bio")).toBeNull();
  });

  it("renders single-paragraph bio without splitting", () => {
    const creator = makeMockCreatorProfileResponse({
      bio: "Just one paragraph of bio text.",
    });
    render(<CreatorHeader creator={creator} />);
    expect(screen.getByText("Just one paragraph of bio text.")).toBeInTheDocument();
  });

  // ── New tests: subscribe button hidden when no plans ──

  it("does not render subscribe button when plans is undefined", () => {
    const creator = makeMockCreatorProfileResponse();
    render(<CreatorHeader creator={creator} />);
    expect(screen.queryByRole("button", { name: /subscribe/i })).toBeNull();
    expect(screen.queryByRole("link", { name: /subscribe/i })).toBeNull();
  });

  it("does not render subscribe button when plans is empty", () => {
    const creator = makeMockCreatorProfileResponse();
    render(<CreatorHeader creator={creator} plans={[]} />);
    expect(screen.queryByRole("button", { name: /subscribe/i })).toBeNull();
  });

  // ── New tests: subscribed state ──

  it("shows 'Subscribed' disabled badge when isSubscribed is true", () => {
    const creator = makeMockCreatorProfileResponse();
    const plans = [makeMockPlan({ type: "creator", creatorId: creator.id })];
    render(<CreatorHeader creator={creator} plans={plans} isSubscribed />);
    const button = screen.getByRole("button", { name: /subscribed/i });
    expect(button).toBeDisabled();
  });

  it("'Subscribed' button has accessible label", () => {
    const creator = makeMockCreatorProfileResponse();
    const plans = [makeMockPlan({ type: "creator", creatorId: creator.id })];
    render(<CreatorHeader creator={creator} plans={plans} isSubscribed />);
    expect(
      screen.getByLabelText("Already subscribed to this creator"),
    ).toBeInTheDocument();
  });

  // ── New tests: unauthenticated ──

  it("shows login link for unauthenticated users when plans exist", () => {
    mockUseSession.mockReturnValue({ data: null });
    const creator = makeMockCreatorProfileResponse();
    const plans = [makeMockPlan({ type: "creator", creatorId: creator.id })];
    render(<CreatorHeader creator={creator} plans={plans} />);
    const link = screen.getByRole("link", { name: /subscribe/i });
    expect(link).toHaveAttribute("href", "/login");
  });

  // ── New tests: single plan ──

  it("renders subscribe button with price for single plan", () => {
    const creator = makeMockCreatorProfileResponse();
    const plans = [makeMockPlan({ price: 999, interval: "month", type: "creator", creatorId: creator.id })];
    render(<CreatorHeader creator={creator} plans={plans} />);
    const button = screen.getByRole("button", { name: /subscribe/i });
    expect(button).toBeInTheDocument();
    expect(button.textContent).toContain("$9.99");
    expect(button.textContent).toContain("mo");
  });

  it("subscribe button calls createCheckout with plan ID on click", async () => {
    const user = userEvent.setup();
    const creator = makeMockCreatorProfileResponse();
    const plans = [makeMockPlan({ id: "plan-creator-1", type: "creator", creatorId: creator.id })];
    render(<CreatorHeader creator={creator} plans={plans} />);

    await user.click(screen.getByRole("button", { name: /subscribe/i }));
    expect(mockCreateCheckout).toHaveBeenCalledWith("plan-creator-1");
  });

  it("subscribe button is disabled during checkout loading", async () => {
    const user = userEvent.setup();
    // Make createCheckout hang (never resolves) to test loading state
    mockCreateCheckout.mockReturnValue(new Promise(() => {}));
    const creator = makeMockCreatorProfileResponse();
    const plans = [makeMockPlan({ type: "creator", creatorId: creator.id })];
    render(<CreatorHeader creator={creator} plans={plans} />);

    await user.click(screen.getByRole("button", { name: /subscribe/i }));
    const button = screen.getByRole("button", { name: /subscribing/i });
    expect(button).toBeDisabled();
  });

  // ── New tests: multiple plans ──

  it("renders tier selector dropdown when multiple plans exist", () => {
    const creator = makeMockCreatorProfileResponse();
    const plans = [
      makeMockPlan({ id: "p1", name: "Basic", price: 499, type: "creator", creatorId: creator.id }),
      makeMockPlan({ id: "p2", name: "Premium", price: 999, type: "creator", creatorId: creator.id }),
    ];
    render(<CreatorHeader creator={creator} plans={plans} />);
    const select = screen.getByRole("combobox", { name: /select subscription tier/i });
    expect(select).toBeInTheDocument();
    expect(screen.getByText(/Basic/)).toBeInTheDocument();
    expect(screen.getByText(/Premium/)).toBeInTheDocument();
  });

  // ── Manage link (canManage) ──

  it("shows Manage link when canManage is true", () => {
    const creator = makeMockCreatorProfileResponse({ id: "c1" });
    render(<CreatorHeader creator={creator} canManage />);
    const link = screen.getByRole("link", { name: "Manage" });
    expect(link).toHaveAttribute("href", "/creators/c1/manage");
  });

  it("hides Manage link when canManage is false", () => {
    const creator = makeMockCreatorProfileResponse();
    render(<CreatorHeader creator={creator} canManage={false} />);
    expect(screen.queryByRole("link", { name: "Manage" })).toBeNull();
  });

  it("hides Manage link when canManage is not provided", () => {
    const creator = makeMockCreatorProfileResponse();
    render(<CreatorHeader creator={creator} />);
    expect(screen.queryByRole("link", { name: "Manage" })).toBeNull();
  });

  it("shows a Press Kit link using the creator handle when enabled", () => {
    const creator = makeMockCreatorProfileResponse({
      id: "creator-uuid",
      handle: "alice-music",
      hasPressKit: true,
    });
    render(<CreatorHeader creator={creator} />);

    expect(screen.getByRole("link", { name: "Press Kit" })).toHaveAttribute(
      "href",
      "/creators/alice-music/press",
    );
  });

  it("uses the creator id for the Press Kit link when no handle exists", () => {
    const creator = makeMockCreatorProfileResponse({
      id: "creator-uuid",
      handle: null,
      hasPressKit: true,
    });
    render(<CreatorHeader creator={creator} />);

    expect(screen.getByRole("link", { name: "Press Kit" })).toHaveAttribute(
      "href",
      "/creators/creator-uuid/press",
    );
  });

  it("omits the Press Kit link when disabled or absent", () => {
    const creator = makeMockCreatorProfileResponse({ hasPressKit: false });
    const { rerender } = render(<CreatorHeader creator={creator} />);
    expect(screen.queryByRole("link", { name: "Press Kit" })).toBeNull();

    rerender(<CreatorHeader creator={makeMockCreatorProfileResponse()} />);
    expect(screen.queryByRole("link", { name: "Press Kit" })).toBeNull();
  });

  it("renders subscribed badge when isSubscribed is true", () => {
    const creator = makeMockCreatorProfileResponse();
    render(<CreatorHeader creator={creator} isSubscribed={true} />);
    expect(screen.getByLabelText("You are subscribed to this creator")).toBeInTheDocument();
    expect(screen.getByText("★ Subscribed")).toBeInTheDocument();
  });

  it("does not render subscribed badge when isSubscribed is false", () => {
    const creator = makeMockCreatorProfileResponse();
    render(<CreatorHeader creator={creator} isSubscribed={false} />);
    expect(screen.queryByText("★ Subscribed")).toBeNull();
  });

  // ── Brand scope ──

  it("scopes a validated brand color to the header so the sleeve ring and top rule resolve against it", () => {
    const creator = makeMockCreatorProfileResponse({ brandColor: "#e9c46a" });
    const { container } = render(<CreatorHeader creator={creator} />);
    const header = container.querySelector("header");
    expect(header).toHaveAttribute("data-creator-brand", "");
    expect(header).toHaveStyle({ "--creator-brand": "#e9c46a" });
  });

  it("omits the brand scope when the creator has no brand color", () => {
    const creator = makeMockCreatorProfileResponse({ brandColor: null });
    const { container } = render(<CreatorHeader creator={creator} />);
    const header = container.querySelector("header");
    expect(header).not.toHaveAttribute("data-creator-brand");
    expect(header).not.toHaveAttribute("style");
  });

  it("places every profile action in one wrapping row", () => {
    mockUseSession.mockReturnValue({ data: null });
    const creator = makeMockCreatorProfileResponse({ handle: "alice-music", hasPressKit: true });
    const plans = [makeMockPlan({ type: "creator", creatorId: creator.id })];
    render(<CreatorHeader creator={creator} plans={plans} canManage />);

    const row = screen.getByRole("link", { name: "Manage" }).parentElement;
    const actions = [
      screen.getByRole("link", { name: "Manage" }),
      screen.getByRole("link", { name: "Press Kit" }),
      screen.getByRole("link", { name: /subscribe/i }),
      screen.getByRole("button", { name: "Follow" }),
      screen.getByRole("button", { name: "Follow on Fediverse" }),
    ];
    for (const action of actions) {
      expect(row).toContainElement(action);
    }
    // The signed-out Follow control keeps its name and its hint, and is not half-hidden by opacity.
    const follow = screen.getByRole("button", { name: "Follow" });
    expect(follow).toHaveAttribute("aria-disabled", "true");
    expect(follow).toHaveAttribute("title", "Sign in to follow");
  });

  it("multi-plan subscribe button uses selected plan ID", async () => {
    const user = userEvent.setup();
    const creator = makeMockCreatorProfileResponse();
    const plans = [
      makeMockPlan({ id: "p1", name: "Basic", price: 499, type: "creator", creatorId: creator.id }),
      makeMockPlan({ id: "p2", name: "Premium", price: 999, type: "creator", creatorId: creator.id }),
    ];
    render(<CreatorHeader creator={creator} plans={plans} />);

    const select = screen.getByRole("combobox", { name: /select subscription tier/i });
    await user.selectOptions(select, "p2");
    await user.click(screen.getByRole("button", { name: /subscribe/i }));
    expect(mockCreateCheckout).toHaveBeenCalledWith("p2");
  });
});
