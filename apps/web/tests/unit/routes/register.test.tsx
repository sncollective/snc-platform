import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import type { ZodMiniObject } from "zod/mini";
import { safeParse } from "zod/mini";

import { createRouterMock } from "../../helpers/router-mock.js";
import { extractRoute, extractRouteComponent } from "../../helpers/route-test-utils.js";

// ── Hoisted Mocks ──

const { mockUseSearch, mockUseGuestRedirect, mockRegisterFormProps, mockRedirect, mockFetchAuthStateServer } =
  vi.hoisted(() => ({
    mockUseSearch: vi.fn(),
    mockUseGuestRedirect: vi.fn(),
    mockRegisterFormProps: vi.fn(),
    mockRedirect: vi.fn(),
    mockFetchAuthStateServer: vi.fn(),
  }));

vi.mock("@tanstack/react-router", () =>
  createRouterMock({ useSearch: mockUseSearch, redirect: mockRedirect }),
);

vi.mock("../../../src/lib/api-server.js", () => ({
  fetchAuthStateServer: mockFetchAuthStateServer,
}));

vi.mock("../../../src/hooks/use-guest-redirect.js", () => ({
  useGuestRedirect: mockUseGuestRedirect,
}));

vi.mock("../../../src/components/auth/register-form.js", () => ({
  RegisterForm: (props: { returnTo?: string }) => {
    mockRegisterFormProps(props);
    return null;
  },
}));

// ── Component Under Test ──

const RegisterPage = extractRouteComponent(() => import("../../../src/routes/register.js"));
const { route } = extractRoute(() => import("../../../src/routes/register.js"));

beforeEach(() => {
  vi.clearAllMocks();
  mockRedirect.mockImplementation((options: unknown) => ({ isRedirect: true, options }));
  mockUseSearch.mockReturnValue({});
});

describe("RegisterPage", () => {
  it("declares returnTo as an optional search param", () => {
    const schema = route.validateSearch as unknown as ZodMiniObject;

    expect(safeParse(schema, { returnTo: "/pricing" })).toMatchObject({
      success: true,
      data: { returnTo: "/pricing" },
    });
    expect(safeParse(schema, {})).toMatchObject({ success: true, data: {} });
    expect(safeParse(schema, { returnTo: 42 })).toMatchObject({ success: false });
  });

  it("re-runs the route guards when a session appears on the page, and never hides the form itself", () => {
    render(<RegisterPage />);

    expect(mockUseGuestRedirect).toHaveBeenCalledWith();
    expect(screen.getByRole("heading", { level: 1, name: "Create your S/NC account" })).toBeInTheDocument();
  });

  it("passes returnTo to the form for the email signup and the OAuth callbackURL", () => {
    mockUseSearch.mockReturnValue({ returnTo: "/pricing" });

    render(<RegisterPage />);

    expect(mockRegisterFormProps).toHaveBeenCalledWith({ returnTo: "/pricing" });
  });

  it("preserves returnTo on the Log in link", () => {
    mockUseSearch.mockReturnValue({ returnTo: "/pricing" });

    render(<RegisterPage />);

    expect(screen.getByRole("link", { name: "Log in" })).toHaveAttribute(
      "href",
      "/login?returnTo=%2Fpricing",
    );
  });

  it("leaves the Log in link bare when there is no returnTo", () => {
    render(<RegisterPage />);

    expect(screen.getByRole("link", { name: "Log in" })).toHaveAttribute("href", "/login");
  });

  it("sends a signed-in visitor on to returnTo on the server, before any form renders", async () => {
    let thrown: unknown;
    try {
      thrown = await (
        route.beforeLoad as unknown as (ctx: unknown) => Promise<unknown>
      )({
        context: { authState: { user: { id: "u1" }, roles: [], isPatron: false, isFounder: false, founderSince: null } },
        location: { pathname: "/register", searchStr: "?returnTo=%2Fpricing" },
        search: { returnTo: "/pricing" },
      });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toMatchObject({ isRedirect: true });
    expect(mockRedirect).toHaveBeenCalledWith({ to: "/pricing" });
    expect(mockFetchAuthStateServer).not.toHaveBeenCalled();
  });

  it("lets a guest through to the form", async () => {
    let thrown: unknown;
    try {
      thrown = await (
        route.beforeLoad as unknown as (ctx: unknown) => Promise<unknown>
      )({ context: { authState: { user: null } }, location: { pathname: "/register", searchStr: "" }, search: {} });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeUndefined();
    expect(mockRedirect).not.toHaveBeenCalled();
  });
});
