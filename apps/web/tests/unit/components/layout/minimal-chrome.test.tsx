import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";

import { makeLoggedInSessionResult, makeMockSessionResult } from "../../../helpers/auth-fixtures.js";
import { createAuthExtrasMock, createAuthMock } from "../../../helpers/auth-mock.js";
import { createRouterMock } from "../../../helpers/router-mock.js";

// ── Hoisted Mocks ──

const { mockUseRouterState, mockNavigate, mockUseSession, mockUseAuthExtras } = vi.hoisted(() => ({
  mockUseRouterState: vi.fn(),
  mockNavigate: vi.fn(),
  mockUseSession: vi.fn(),
  mockUseAuthExtras: vi.fn(),
}));

vi.mock("@tanstack/react-router", () =>
  createRouterMock({
    useNavigate: () => mockNavigate,
    useRouterState: mockUseRouterState,
  }),
);

vi.mock("../../../../src/lib/auth.js", () =>
  createAuthMock({ useSession: mockUseSession, hasRole: true }),
);

vi.mock("../../../../src/contexts/auth-extras-context.js", () =>
  createAuthExtrasMock({ useAuthExtras: mockUseAuthExtras }),
);

vi.mock("../../../../src/lib/auth-client.js", () => ({
  authClient: { signOut: vi.fn() },
}));

// The minimal launch surface: the mode is fixed at build, so the config module says so.
vi.mock("../../../../src/lib/config.js", () => ({
  DEMO_MODE: false,
  features: {},
  isFeatureEnabled: () => true,
  isMinimalLaunchMode: () => true,
}));

// Stable class names: the processed modules hash theirs, and the mode is visible only as a class.
vi.mock("../../../../src/components/layout/nav-bar.module.css", () => ({
  default: {
    header: "header",
    nav: "nav",
    logo: "logo",
    logoMark: "logo-mark",
    links: "links",
    linksAlwaysVisible: "links-always-visible",
    navLink: "nav-link",
    navLinkActive: "nav-link-active",
    navLinkDisabled: "nav-link-disabled",
    right: "right",
  },
}));
vi.mock("../../../../src/components/layout/footer.module.css", () => ({
  default: {
    footer: "footer",
    footerMinimal: "footer-minimal",
    divider: "divider",
    content: "content",
    tagline: "tagline",
    links: "links",
    copyright: "copyright",
    srOnly: "sr-only",
  },
}));

// ── Components under test ──

import { Footer } from "../../../../src/components/layout/footer.js";
import { NavBar } from "../../../../src/components/layout/nav-bar.js";
import { UserMenu } from "../../../../src/components/layout/user-menu.js";

// ── Test Lifecycle ──

/** The header selects the pathname only; answer with what that selection returns. */
const atPath = (pathname: string): void => {
  mockUseRouterState.mockImplementation((options?: { select?: (state: unknown) => unknown }) =>
    options?.select ? options.select({ location: { pathname } }) : { location: { pathname } },
  );
};

beforeEach(() => {
  atPath("/");
  mockUseSession.mockReturnValue(makeMockSessionResult());
  mockUseAuthExtras.mockReturnValue({ roles: [], isPatron: false });
});

// ── Tests ──

describe("minimal launch surface chrome", () => {
  describe("NavBar", () => {
    it("links only the Studio inquiry form", () => {
      render(<NavBar />);

      expect(screen.getByRole("link", { name: "Studio Inquiry" })).toHaveAttribute(
        "href",
        "/studio/inquire",
      );
      expect(screen.queryByRole("link", { name: "Emissions" })).toBeNull();
    });

    it("drops every link whose route the minimal surface redirects home", () => {
      render(<NavBar />);

      for (const label of ["Feed", "Creators", "Live", "Studio", "Merch", "About", "Emissions"]) {
        expect(screen.queryByRole("link", { name: label })).toBeNull();
      }
    });

    it("keeps the link list visible at every width, standing in for the hidden tab bar", () => {
      const { container } = render(<NavBar />);

      const list = container.querySelector("ul.links");
      expect(list).toHaveClass("links-always-visible");
      expect(list).toContainElement(screen.getByRole("link", { name: "Studio Inquiry" }));
    });

    it("marks the Studio inquiry link active on the inquiry form and inactive elsewhere", () => {
      atPath("/studio/inquire");
      const { unmount } = render(<NavBar />);

      expect(screen.getByRole("link", { name: "Studio Inquiry" })).toHaveClass("nav-link-active");

      unmount();
      atPath("/");
      render(<NavBar />);

      expect(screen.getByRole("link", { name: "Studio Inquiry" })).not.toHaveClass("nav-link-active");
    });
  });

  describe("UserMenu", () => {
    it("offers Log in without Sign up to a visitor without an account", () => {
      mockUseSession.mockReturnValue({ data: null, isPending: false, error: null });

      render(<UserMenu />);

      expect(screen.getByRole("link", { name: "Log in" })).toHaveAttribute("href", "/login");
      expect(screen.queryByRole("link", { name: "Sign up" })).toBeNull();
    });

    it("still opens the avatar menu for a signed-in user", async () => {
      mockUseSession.mockReturnValue(makeLoggedInSessionResult({ name: "Jane Doe" }));

      render(<UserMenu />);

      expect(screen.getByRole("button", { name: "User menu" })).toHaveTextContent("JD");
    });
  });

  describe("Footer", () => {
    it("links Privacy, Terms, DMCA, and Accessibility while omitting gated About and Emissions", () => {
      render(<Footer />);

      for (const [name, href] of [
        ["Privacy", "/privacy"],
        ["Terms", "/terms"],
        ["DMCA", "/dmca"],
        ["Accessibility", "/accessibility"],
      ] as const) {
        expect(screen.getByRole("link", { name })).toHaveAttribute("href", href);
      }
      expect(screen.queryByRole("link", { name: "About" })).toBeNull();
      expect(screen.queryByRole("link", { name: "Emissions" })).toBeNull();
    });

    it("reads as one standing-page line with separators between its four links", () => {
      const { container } = render(<Footer />);

      const links = container.querySelector("div.links");
      expect(links).toHaveTextContent("Privacy · Terms · DMCA · Accessibility");
    });

    it("keeps no clearance for the bottom tab bar it does not render under", () => {
      const { container } = render(<Footer />);

      expect(container.querySelector("footer")).toHaveClass("footer-minimal");
    });

    it("keeps the copyright line without external license links", () => {
      render(<Footer />);

      expect(screen.getByText("© 2026 Signal to Noise Collective")).toBeInTheDocument();
      expect(screen.queryByRole("link", { name: /AGPL-3\.0/ })).toBeNull();
      expect(screen.queryByRole("link", { name: /CC-BY-SA-4\.0/ })).toBeNull();
    });
  });
});
