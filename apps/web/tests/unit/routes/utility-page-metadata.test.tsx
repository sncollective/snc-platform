import { describe, expect, it, vi } from "vitest";

import { createRouterMock } from "../../helpers/router-mock.js";
import { extractRoute } from "../../helpers/route-test-utils.js";

// `head()` is static on these routes; the modules import the rest for their
// loaders and forms, which are not exercised here.
vi.mock("@tanstack/react-router", () => createRouterMock({ redirect: vi.fn() }));
vi.mock("../../../src/lib/api-server.js", () => ({
  fetchApiServer: vi.fn(),
  fetchAuthStateServer: vi.fn(),
}));
vi.mock("../../../src/lib/auth-client.js", () => ({
  authClient: { useSession: vi.fn() },
}));

// ── Routes Under Test ──

const { route: loginRoute } = extractRoute(() => import("../../../src/routes/login.js"));
const { route: registerRoute } = extractRoute(() => import("../../../src/routes/register.js"));
const { route: forgotPasswordRoute } = extractRoute(
  () => import("../../../src/routes/forgot-password.js"),
);
const { route: checkoutSuccessRoute } = extractRoute(
  () => import("../../../src/routes/checkout/success.js"),
);
const { route: checkoutCancelRoute } = extractRoute(
  () => import("../../../src/routes/checkout/cancel.js"),
);
const { route: inviteRoute } = extractRoute(
  () => import("../../../src/routes/invite/$token.js"),
);
const { route: unsubscribeRoute } = extractRoute(
  () => import("../../../src/routes/unsubscribe.js"),
);
const { route: privacyRoute } = extractRoute(
  () => import("../../../src/routes/privacy.js"),
);
const { route: aboutRoute } = extractRoute(
  () => import("../../../src/routes/about.js"),
);

// ── Types ──

type HeadMeta = Array<Record<string, string>>;
type StaticHead = () => { meta?: HeadMeta };

// ── Helpers ──

const staticHead = (route: { readonly [key: string]: unknown }): StaticHead =>
  route.head as StaticHead;

// ── Tests ──

describe("auth and utility page metadata", () => {
  it.each([
    {
      page: "log-in",
      head: () => staticHead(loginRoute)(),
      title: "Log In — S/NC",
      description: "Log in to your S/NC account with your email and password.",
    },
    {
      page: "sign-up",
      head: () => staticHead(registerRoute)(),
      title: "Sign Up — S/NC",
      description: "Create your S/NC account with your name, email and a password.",
    },
    {
      page: "password reset",
      head: () => staticHead(forgotPasswordRoute)(),
      title: "Reset Password — S/NC",
      description:
        "Enter your email to receive a reset code, then choose a new password for your S/NC account.",
    },
    {
      page: "checkout confirmation",
      head: () => staticHead(checkoutSuccessRoute)(),
      title: "Checkout — S/NC",
      description:
        "Your S/NC subscription checkout. This page confirms your payment and shows the plan you have access to.",
    },
    {
      page: "canceled checkout",
      head: () => staticHead(checkoutCancelRoute)(),
      title: "Checkout Canceled — S/NC",
      description:
        "Your S/NC subscription checkout was canceled. Your subscription was not created and no charges were made.",
    },
    {
      page: "invite",
      head: () => staticHead(inviteRoute)(),
      title: "Accept Invite — S/NC",
      description: "Accept your invite to set up a creator profile or join a creator team on S/NC.",
    },
    {
      page: "unsubscribe",
      head: () => staticHead(unsubscribeRoute)(),
      title: "Unsubscribe — S/NC",
      description: "Confirm that you want to stop receiving every notification and mailing-list email from S/NC.",
    },
    {
      page: "privacy policy",
      head: () => staticHead(privacyRoute)(),
      title: "Privacy Policy - S/NC",
      description:
        "How Signal to Noise Collective collects, uses, and protects your personal information.",
    },
    {
      page: "about",
      head: () => staticHead(aboutRoute)(),
      title: "About - S/NC",
      description:
        "Philosophy, cooperative structure, and the people behind Signal to Noise Collective.",
    },
  ])(
    "$page page carries its own title, description and Open Graph tags",
    ({ head, title, description }) => {
      expect(head().meta).toEqual(
        expect.arrayContaining([
          { title },
          { name: "description", content: description },
          { property: "og:title", content: title },
          { property: "og:description", content: description },
          { property: "og:type", content: "website" },
        ]),
      );
    },
  );
});
