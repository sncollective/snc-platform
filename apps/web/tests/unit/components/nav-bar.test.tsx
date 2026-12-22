import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import {
  makeMockSessionResult,
  makeLoggedInSessionResult,
} from "../../helpers/auth-fixtures.js";
import { createRouterMock } from "../../helpers/router-mock.js";
import { createAuthExtrasMock, createAuthMock } from "../../helpers/auth-mock.js";

// ── Hoisted Mocks ──

const {
  mockUseRouterState,
  mockNavigate,
  mockUseSession,
  mockUseAuthExtras,
  mockSignOut,
} = vi.hoisted(() => ({
  mockUseRouterState: vi.fn(),
  mockNavigate: vi.fn(),
  mockUseSession: vi.fn(),
  mockUseAuthExtras: vi.fn(),
  mockSignOut: vi.fn(),
}));

vi.mock("@tanstack/react-router", () =>
  createRouterMock({
    useNavigate: () => mockNavigate,
    useRouterState: mockUseRouterState,
  }),
);

vi.mock("../../../src/lib/auth.js", () =>
  createAuthMock({ useSession: mockUseSession, hasRole: true }),
);

vi.mock("../../../src/contexts/auth-extras-context.js", () =>
  createAuthExtrasMock({ useAuthExtras: mockUseAuthExtras }),
);

vi.mock("../../../src/lib/auth-client.js", () => ({
  authClient: { signOut: mockSignOut },
}));

// ── Import component under test (after mocks) ──

import { NavBar } from "../../../src/components/layout/nav-bar.js";
import navStyles from "../../../src/components/layout/nav-bar.module.css";

// ── Test Lifecycle ──

/** The header selects the pathname only; hand back what that selection would. */
const selectPathname = (options?: { select?: (state: { location: { pathname: string } }) => unknown }): unknown =>
  options?.select ? options.select({ location: { pathname: "/" } }) : { location: { pathname: "/" } };

beforeEach(() => {
  mockUseRouterState.mockImplementation(selectPathname);
  mockUseSession.mockReturnValue(makeMockSessionResult());
  mockUseAuthExtras.mockReturnValue({ roles: [], isPatron: false });
});

// ── Tests ──

describe("NavBar", () => {
  it("renders the logo mark linking to home", () => {
    render(<NavBar />);

    const logo = screen.getByRole("link", { name: "S/NC — home" });
    expect(logo).toHaveAttribute("href", "/");
  });

  it("renders primary navigation links", () => {
    render(<NavBar />);

    const feedLink = screen.getByRole("link", { name: "Feed" });
    expect(feedLink).toHaveAttribute("href", "/feed");

    const creatorsLink = screen.getByRole("link", { name: "Creators" });
    expect(creatorsLink).toHaveAttribute("href", "/creators");

    const merchLink = screen.getByRole("link", { name: "Merch" });
    expect(merchLink).toHaveAttribute("href", "/merch");
  });

  it("renders Studio as internal link", () => {
    render(<NavBar />);

    const studioLink = screen.getByRole("link", { name: "Studio" });
    expect(studioLink).toHaveAttribute("href", "/studio");
    expect(studioLink).not.toHaveAttribute("target");
    expect(studioLink).not.toHaveAttribute("rel");
  });

  it("shows 'Log in' and 'Sign up' when no session", () => {
    mockUseSession.mockReturnValue({ data: null, isPending: false, error: null });

    render(<NavBar />);

    const loginLink = screen.getByRole("link", { name: "Log in" });
    expect(loginLink).toHaveAttribute("href", "/login");

    const signupLink = screen.getByRole("link", { name: "Sign up" });
    expect(signupLink).toHaveAttribute("href", "/register");
  });

  it("shows user avatar with initials when session exists", () => {
    mockUseSession.mockReturnValue(makeLoggedInSessionResult({ name: "Jane Doe" }));

    render(<NavBar />);

    const avatarButton = screen.getByRole("button", { name: "User menu" });
    expect(avatarButton).toBeInTheDocument();
    expect(avatarButton).toHaveTextContent("JD");
  });

  it("shows 'Co-op' link when user has stakeholder role", async () => {
    const user = userEvent.setup();
    mockUseSession.mockReturnValue(makeLoggedInSessionResult({ name: "Jane Doe" }));
    mockUseAuthExtras.mockReturnValue({ roles: ["stakeholder"], isPatron: false });

    render(<NavBar />);

    await user.click(screen.getByLabelText("User menu"));

    // MenuItem with asChild renders as role="menuitem" (Ark overrides role)
    const coopItem = await screen.findByRole("menuitem", { name: /Co-op/ });
    expect(coopItem).toHaveAttribute("href", "/governance");
  });

  it("hides 'Co-op' link when user lacks stakeholder role", async () => {
    const user = userEvent.setup();
    mockUseSession.mockReturnValue(makeLoggedInSessionResult({ name: "Jane Doe" }));
    mockUseAuthExtras.mockReturnValue({ roles: [], isPatron: false });

    render(<NavBar />);

    await user.click(screen.getByLabelText("User menu"));

    // Wait for the menu to open, then confirm Co-op is absent
    await waitFor(() =>
      expect(screen.getByText("Log out")).toBeInTheDocument(),
    );
    expect(screen.queryByRole("menuitem", { name: /Co-op/ })).toBeNull();
  });

  it("keeps the header in the Parent voice: no route voice scope on the link list", () => {
    mockUseRouterState.mockImplementation((options?: { select?: (state: { location: { pathname: string } }) => unknown }) =>
      options?.select ? options.select({ location: { pathname: "/live" } }) : { location: { pathname: "/live" } },
    );

    const { container } = render(<NavBar />);

    // The active link resolves to the Parent amber on every route, like the bottom tab bar; a
    // route's voice accent is scoped to the main content only.
    expect(container.querySelector("[data-route]")).toBeNull();
    const activeClass = navStyles.navLinkActive as string;
    expect(screen.getByRole("link", { name: "Live" })).toHaveClass(activeClass);
    expect(screen.getByRole("link", { name: "Feed" })).not.toHaveClass(activeClass);
  });

  it("reserves a 10% clear space on every side of the 34px header mark", () => {
    const css = readFileSync(
      resolve(import.meta.dirname, "../../../src/components/layout/nav-bar.module.css"),
      "utf-8",
    );
    const rule = css.match(/\.logoMark\s*\{([^}]*)\}/)?.[1] ?? "";
    // A 34px mark inside 3.4px of clear space on each side: a 40.8px box, mask at 34 / 40.8.
    expect(rule).toContain("width: calc(34px * 1.2);");
    expect(rule).toContain("height: calc(34px * 1.2);");
    expect(rule).toContain('mask: url("/logo-mark.svg") no-repeat center / 83.333%;');
  });

  it("reads only the pathname from the router state, so a search change alone cannot re-render it", () => {
    render(<NavBar />);

    expect(mockUseRouterState).toHaveBeenCalledWith(
      expect.objectContaining({ select: expect.any(Function) }),
    );
    const select = mockUseRouterState.mock.calls[0]?.[0]?.select as (state: unknown) => unknown;
    expect(select({ location: { pathname: "/pricing", search: { returnTo: "/x" } } })).toBe("/pricing");
  });
});
