import { createElement } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import {
  CONSENT_TEXT_REGISTRY,
  CURRENT_JOIN_CONSENT_TEXT_VERSION,
  PRIVACY_POLICY_VERSION,
} from "@snc/shared";

import { extractRoute } from "../../helpers/route-test-utils.js";
import { createRouterMock } from "../../helpers/router-mock.js";

// ── Hoisted Mocks ──

const {
  mockUseLoaderData, mockUseSession, mockFetchApiServer,
  mockSendVerificationOtp, mockSendVerificationEmail, mockSignInEmailOtp, mockUpdateUser,
  mockApiGet, mockApiMutate, mockHandleCheckout,
} = vi.hoisted(() => ({
  mockUseLoaderData: vi.fn(),
  mockUseSession: vi.fn(),
  mockFetchApiServer: vi.fn(),
  mockSendVerificationOtp: vi.fn(),
  mockSendVerificationEmail: vi.fn(),
  mockSignInEmailOtp: vi.fn(),
  mockUpdateUser: vi.fn(),
  mockApiGet: vi.fn(),
  mockApiMutate: vi.fn(),
  mockHandleCheckout: vi.fn(),
}));

vi.mock("@tanstack/react-router", () =>
  createRouterMock({ useLoaderData: mockUseLoaderData }),
);
vi.mock("../../../src/lib/auth.js", () => ({ useSession: mockUseSession }));
vi.mock("../../../src/lib/auth-client.js", () => ({
  authClient: {
    emailOtp: { sendVerificationOtp: mockSendVerificationOtp },
    sendVerificationEmail: mockSendVerificationEmail,
    signIn: { emailOtp: mockSignInEmailOtp },
    updateUser: mockUpdateUser,
  },
}));
vi.mock("../../../src/lib/fetch-utils.js", () => ({
  apiGet: mockApiGet,
  apiMutate: mockApiMutate,
}));
vi.mock("../../../src/lib/api-server.js", () => ({ fetchApiServer: mockFetchApiServer }));
vi.mock("../../../src/hooks/use-checkout.js", () => ({
  useCheckout: () => ({ checkoutLoading: false, handleCheckout: mockHandleCheckout }),
}));

const { component: JoinPage, route: RouteObject } = extractRoute(() => import("../../../src/routes/join/$handle.js"));

const PAYLOAD = (overrides: Record<string, unknown> = {}) => ({
  creator: { id: "c1", handle: "band", displayName: "The Band", avatar: null, banner: null },
  config: { incentiveText: "Free sticker", showSncExplainer: true, showSubscribeCta: true },
  followerCount: 10,
  creatorPlans: [{ id: "p1", name: "Supporter", price: 500, interval: "month" }],
  sncPlans: [],
  ...overrides,
});

type JoinRouteHead = (args: { loaderData: ReturnType<typeof PAYLOAD> }) => {
  meta?: Array<Record<string, string>>;
  links?: Array<Record<string, string>>;
};

const getHead = (loaderData: ReturnType<typeof PAYLOAD>) => {
  const head = RouteObject.head as JoinRouteHead | undefined;
  if (!head) throw new Error("Join route is missing head metadata");
  return head({ loaderData });
};

beforeEach(() => {
  vi.clearAllMocks();
  mockUseSession.mockReturnValue({ data: null, isPending: false });
  mockUseLoaderData.mockReturnValue(PAYLOAD());
  mockSendVerificationOtp.mockResolvedValue({ error: null });
  mockSendVerificationEmail.mockResolvedValue({ error: null });
  mockSignInEmailOtp.mockResolvedValue({ error: null });
  mockUpdateUser.mockResolvedValue({});
  mockApiGet.mockResolvedValue({ isFollowing: false, followerCount: 10 });
  mockApiMutate.mockResolvedValue({ ok: true });
  vi.stubEnv("VITE_SITE_URL", "https://snc.example");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Join flow", () => {
  it("builds SEO head metadata from loaderData", () => {
    const head = getHead(PAYLOAD({
      creator: {
        id: "c1",
        handle: "band",
        displayName: "The Band",
        avatar: { src: "/avatars/band.jpg", srcSet: "/avatars/band.jpg 1x, /avatars/band@2x.jpg 2x" },
        banner: null,
      },
    }));
    const description =
      "Follow The Band (@band) on S/NC for updates, releases, and live announcements.";

    expect(head.meta).toEqual(expect.arrayContaining([
      { title: "Follow The Band — S/NC" },
      { name: "description", content: description },
      { property: "og:title", content: "Follow The Band — S/NC" },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://snc.example/join/band" },
      { property: "og:image", content: "https://snc.example/avatars/band.jpg" },
    ]));
    expect(head.links).toEqual(expect.arrayContaining([
      { rel: "canonical", href: "https://snc.example/join/band" },
    ]));
  });

  it("uses creator id for head URLs and description when handle is null", () => {
    const head = getHead(PAYLOAD({
      creator: {
        id: "creator-without-handle",
        handle: null,
        displayName: "Handleless Band",
        avatar: null,
        banner: null,
      },
    }));
    const description =
      "Follow Handleless Band on S/NC for updates, releases, and live announcements.";

    expect(head.meta).toEqual(expect.arrayContaining([
      { title: "Follow Handleless Band — S/NC" },
      { name: "description", content: description },
      { property: "og:title", content: "Follow Handleless Band — S/NC" },
      { property: "og:description", content: description },
      { property: "og:url", content: "https://snc.example/join/creator-without-handle" },
    ]));
    expect(head.links).toEqual(expect.arrayContaining([
      { rel: "canonical", href: "https://snc.example/join/creator-without-handle" },
    ]));
    expect(head.meta).not.toContainEqual(expect.objectContaining({ property: "og:image" }));
  });

  it("renders the creator avatar with async decoding", () => {
    mockUseLoaderData.mockReturnValue(PAYLOAD({
      creator: {
        id: "c1",
        handle: "band",
        displayName: "The Band",
        avatar: { src: "/avatars/band.jpg", srcSet: "/avatars/band.jpg 1x, /avatars/band@2x.jpg 2x" },
        banner: null,
      },
    }));

    const { container } = render(<JoinPage />);
    const avatar = container.querySelector("img");

    expect(avatar).toHaveAttribute("src", "/avatars/band.jpg");
    expect(avatar).toHaveAttribute("srcset", "/avatars/band.jpg 1x, /avatars/band@2x.jpg 2x");
    expect(avatar).toHaveAttribute("decoding", "async");
  });

  it("does not request follow status for an anonymous visitor", () => {
    render(<JoinPage />);

    expect(screen.getByLabelText("Email")).toBeInTheDocument();
    expect(mockApiGet).not.toHaveBeenCalled();
  });

  it("anonymous happy path: capture → code → welcome (one OTP email, no others)", async () => {
    render(<JoinPage />);

    const consentText = CONSENT_TEXT_REGISTRY[CURRENT_JOIN_CONSENT_TEXT_VERSION];
    expect(screen.getByRole("checkbox").closest("label")?.textContent).toBe(
      `${consentText.beforePrivacyPolicyLink}${consentText.privacyPolicyLinkText}${consentText.afterPrivacyPolicyLink}`,
    );
    await userEvent.type(screen.getByLabelText("Your name"), "Fan");
    await userEvent.type(screen.getByLabelText("Email"), "fan@example.com");
    await userEvent.click(screen.getByRole("checkbox"));
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));

    await waitFor(() =>
      expect(mockSendVerificationOtp).toHaveBeenCalledWith({ email: "fan@example.com", type: "sign-in" }),
    );

    await userEvent.type(await screen.findByLabelText(/Enter the code/), "123456");
    await userEvent.click(screen.getByRole("button", { name: "Confirm" }));

    await waitFor(() => expect(mockSignInEmailOtp).toHaveBeenCalled());
    expect(mockUpdateUser).toHaveBeenCalledWith({ name: "Fan" });
    expect(mockApiMutate).toHaveBeenCalledWith(
      "/api/join/c1/complete",
      {
        body: {
          consent: true,
          policyVersion: PRIVACY_POLICY_VERSION,
          consentTextVersion: CURRENT_JOIN_CONSENT_TEXT_VERSION,
        },
      },
    );
    expect(await screen.findByText(/You're in/)).toBeInTheDocument();
    // No outbound email other than the OTP send.
    expect(mockSendVerificationOtp).toHaveBeenCalledTimes(1);
  });

  it("surfaces the password-and-authenticator path when MFA disables capture OTP", async () => {
    mockSendVerificationOtp.mockResolvedValue({
      error: { code: "MFA_EMAIL_OTP_DISABLED", message: "Use another sign-in method" },
    });
    render(<JoinPage />);
    await userEvent.type(screen.getByLabelText("Your name"), "Fan");
    await userEvent.type(screen.getByLabelText("Email"), "fan@example.com");
    await userEvent.click(screen.getByRole("checkbox"));
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));

    await waitFor(() => expect(screen.getByText(
      "Two-factor authentication is enabled on this account. Sign in with your password and authenticator app.",
    )).toBeInTheDocument());
    expect(screen.queryByLabelText(/Enter the code/)).not.toBeInTheDocument();
  });

  it("surfaces the same MFA guidance when capture OTP verification is refused", async () => {
    mockSignInEmailOtp.mockResolvedValue({
      error: { code: "MFA_EMAIL_OTP_DISABLED", message: "Use another sign-in method" },
    });
    render(<JoinPage />);
    await userEvent.type(screen.getByLabelText("Your name"), "Fan");
    await userEvent.type(screen.getByLabelText("Email"), "fan@example.com");
    await userEvent.click(screen.getByRole("checkbox"));
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    await userEvent.type(await screen.findByLabelText(/Enter the code/), "123456");
    await userEvent.click(screen.getByRole("button", { name: "Confirm" }));

    await waitFor(() => expect(screen.getByText(
      "Two-factor authentication is enabled on this account. Sign in with your password and authenticator app.",
    )).toBeInTheDocument());
    expect(mockUpdateUser).not.toHaveBeenCalled();
    expect(mockApiMutate).not.toHaveBeenCalled();
  });

  it("consent unchecked → cannot request OTP", async () => {
    render(<JoinPage />);
    await userEvent.type(screen.getByLabelText("Your name"), "Fan");
    await userEvent.type(screen.getByLabelText("Email"), "fan@example.com");
    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();
  });

  it("authed verified non-follower short-circuits to one-tap follow with exact consent copy", async () => {
    mockUseSession.mockReturnValue({
      data: { user: { id: "u1", emailVerified: true } },
      isPending: false,
    });
    render(<JoinPage />);

    const consentText = CONSENT_TEXT_REGISTRY[CURRENT_JOIN_CONSENT_TEXT_VERSION];
    const expectedCopy =
      `${consentText.beforePrivacyPolicyLink}${consentText.privacyPolicyLinkText}${consentText.afterPrivacyPolicyLink}`;
    const followButton = await screen.findByRole("button", { name: /Follow The Band/ });
    expect(mockApiGet).toHaveBeenCalledWith("/api/creators/c1/follow");
    expect(screen.queryByText("You're already following The Band.")).not.toBeInTheDocument();
    const describedById = followButton.getAttribute("aria-describedby");
    expect(describedById).toBe("authed-join-consent");
    expect(document.getElementById(describedById!)?.textContent).toBe(expectedCopy);

    const privacyLink = screen.getByRole("link", { name: consentText.privacyPolicyLinkText });
    expect(privacyLink).toHaveAttribute("href", "/privacy");

    await userEvent.click(followButton);
    await waitFor(() =>
      expect(mockApiMutate).toHaveBeenCalledWith("/api/join/c1/complete", {
        body: {
          consent: true,
          policyVersion: PRIVACY_POLICY_VERSION,
          consentTextVersion: CURRENT_JOIN_CONSENT_TEXT_VERSION,
        },
      }),
    );
    // No OTP for an already-authed visitor.
    expect(mockSendVerificationOtp).not.toHaveBeenCalled();
  });

  it("shows a returning follower their current state with preference and profile actions", async () => {
    mockUseSession.mockReturnValue({
      data: { user: { id: "u1", emailVerified: true } },
      isPending: false,
    });
    mockApiGet.mockResolvedValue({ isFollowing: true, followerCount: 10 });
    render(<JoinPage />);

    expect(await screen.findByText("You're already following The Band.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Follow The Band" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View The Band's profile" })).toHaveAttribute(
      "href",
      "/creators/band",
    );

    await userEvent.click(screen.getByRole("button", { name: "Update notification preferences" }));
    expect(await screen.findByRole("button", { name: "Save & continue" })).toBeInTheDocument();
  });

  it("keeps the follow CTA hidden while follow status is loading", () => {
    mockUseSession.mockReturnValue({ data: { user: { id: "u1" } }, isPending: false });
    mockApiGet.mockReturnValue(new Promise(() => {}));
    render(<JoinPage />);

    expect(screen.getByText("Loading…")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Follow The Band" })).not.toBeInTheDocument();
  });

  it("shows the one-tap follow flow when follow status cannot be loaded", async () => {
    mockUseSession.mockReturnValue({ data: { user: { id: "u1" } }, isPending: false });
    mockApiGet.mockRejectedValue(new Error("Unavailable"));
    render(<JoinPage />);

    expect(await screen.findByRole("button", { name: "Follow The Band" })).toBeInTheDocument();
    expect(screen.queryByText("You're already following The Band.")).not.toBeInTheDocument();
  });

  it("logged-in session resolving AFTER mount shows the one-tap path (not a dead-end)", async () => {
    // The bug: useSession starts pending/null on the client and resolves post-mount.
    // Seeding step from the initial isLoggedIn left a logged-in fan stranded.
    mockUseSession.mockReturnValue({ data: null, isPending: true });
    const { rerender } = render(<JoinPage />);
    expect(screen.getByText("Loading…")).toBeInTheDocument();

    // Session resolves to logged-in.
    mockUseSession.mockReturnValue({ data: { user: { id: "u1" } }, isPending: false });
    rerender(<JoinPage />);

    expect(await screen.findByRole("button", { name: /Follow The Band/ })).toBeInTheDocument();
    expect(screen.queryByText("Loading…")).not.toBeInTheDocument();
  });

  it("explainer + CTA hidden when both config flags are off", async () => {
    mockUseSession.mockReturnValue({ data: { user: { id: "u1" } }, isPending: false });
    mockUseLoaderData.mockReturnValue(
      PAYLOAD({ config: { incentiveText: null, showSncExplainer: false, showSubscribeCta: false } }),
    );
    render(<JoinPage />);

    await userEvent.click(await screen.findByRole("button", { name: /Follow The Band/ }));
    // preferences step
    await userEvent.click(await screen.findByRole("button", { name: "Save & continue" }));
    // both flags off → skip explainer straight to done
    expect(await screen.findByText(/all set/)).toBeInTheDocument();
    expect(screen.queryByText(/What is S\/NC/)).not.toBeInTheDocument();
  });

  it("loader converts 404 ApiServerError into notFound()", async () => {
    const { ApiServerError } = await import("../../../src/lib/errors.js");
    mockFetchApiServer.mockRejectedValueOnce(new ApiServerError("Creator not found", 404));
    const loader = RouteObject.loader as (ctx: { params: { handle: string } }) => Promise<unknown>;

    await expect(loader({ params: { handle: "nonexistent-band" } })).rejects.toMatchObject({
      isNotFound: true,
    });
  });

  it("shows email-verification guidance and working resend button when signed-in user is unverified", async () => {
    mockUseSession.mockReturnValue({
      data: { user: { id: "u1", email: "fan@example.com", emailVerified: false } },
      isPending: false,
    });
    render(<JoinPage />);

    expect(await screen.findByRole("alert")).toHaveTextContent(/Verify fan@example\.com before following The Band/);
    expect(screen.queryByRole("button", { name: /Follow The Band/ })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Resend verification email" }));
    await waitFor(() =>
      expect(mockSendVerificationEmail).toHaveBeenCalledWith({
        email: "fan@example.com",
        callbackURL: "/join/band",
      }),
    );
    expect(await screen.findByRole("status")).toHaveTextContent(/Verification email sent/);
  });

  it("switches to email-verification guidance when completeJoin returns 403 Email not verified", async () => {
    const { ApiServerError } = await import("../../../src/lib/errors.js");
    mockUseSession.mockReturnValue({
      data: { user: { id: "u1", email: "fan@example.com" } },
      isPending: false,
    });
    mockApiMutate.mockRejectedValueOnce(new ApiServerError("Email not verified", 403));
    render(<JoinPage />);

    await userEvent.click(await screen.findByRole("button", { name: /Follow The Band/ }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/Verify fan@example\.com before following The Band/);
    expect(screen.queryByText(/Couldn't follow/)).not.toBeInTheDocument();
  });
});
