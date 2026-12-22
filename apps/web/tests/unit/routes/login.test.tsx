import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import type { ZodMiniObject } from "zod/mini";
import { safeParse } from "zod/mini";
import userEvent from "@testing-library/user-event";

import { makeLoggedInSessionResult, makeMockSessionResult } from "../../helpers/auth-fixtures.js";
import { createAuthMock } from "../../helpers/auth-mock.js";
import { createRouterMock } from "../../helpers/router-mock.js";
import { extractRoute, extractRouteComponent } from "../../helpers/route-test-utils.js";

// ── Hoisted Mocks ──

const { mockUseSearch, mockNavigate, mockUseSession, mockLoginFormProps, mockNavigateExternal } =
  vi.hoisted(() => ({
    mockUseSearch: vi.fn(),
    mockNavigate: vi.fn(),
    mockUseSession: vi.fn(),
    mockLoginFormProps: vi.fn(),
    mockNavigateExternal: vi.fn(),
  }));

vi.mock("@tanstack/react-router", () =>
  createRouterMock({ useSearch: mockUseSearch, useNavigate: () => mockNavigate }),
);

vi.mock("../../../src/lib/auth.js", () => createAuthMock({ useSession: mockUseSession }));

vi.mock("../../../src/lib/url.js", () => ({
  getOidcAuthorizeUrl: () => null,
  navigateExternal: mockNavigateExternal,
}));

vi.mock("../../../src/components/auth/login-form.js", () => ({
  LoginForm: (props: { returnTo?: string }) => {
    mockLoginFormProps(props);
    return null;
  },
}));

// ── Component Under Test ──

const LoginPage = extractRouteComponent(() => import("../../../src/routes/login.js"));
const { route } = extractRoute(() => import("../../../src/routes/login.js"));

beforeEach(() => {
  vi.clearAllMocks();
  mockUseSearch.mockReturnValue({});
  mockUseSession.mockReturnValue(makeMockSessionResult());
});

describe("LoginPage", () => {
  it("declares returnTo as an optional search param", () => {
    const schema = route.validateSearch as unknown as ZodMiniObject;

    expect(safeParse(schema, { returnTo: "/pricing" })).toMatchObject({
      success: true,
      data: { returnTo: "/pricing" },
    });
    expect(safeParse(schema, {})).toMatchObject({ success: true, data: {} });
    expect(safeParse(schema, { returnTo: 42 })).toMatchObject({ success: false });
  });

  it("hands returnTo to the form and to the OAuth callbackURL via the form props", () => {
    mockUseSearch.mockReturnValue({ returnTo: "/pricing" });

    render(<LoginPage />);

    expect(mockLoginFormProps).toHaveBeenCalledWith(
      expect.objectContaining({ returnTo: "/pricing" }),
    );
  });

  it("preserves returnTo on the Sign up link to /register", () => {
    mockUseSearch.mockReturnValue({ returnTo: "/pricing" });

    render(<LoginPage />);

    const link = screen.getByRole("link", { name: "Sign up" });
    expect(link).toHaveAttribute("href", "/register?returnTo=%2Fpricing");
  });

  it("leaves the Sign up link bare when there is no returnTo", () => {
    render(<LoginPage />);

    expect(screen.getByRole("link", { name: "Sign up" })).toHaveAttribute("href", "/register");
  });

  it("sends an already-authenticated visitor to the returnTo path with its query kept", async () => {
    mockUseSearch.mockReturnValue({
      returnTo: "/checkout/success?kind=founder&cadence=monthly&session_id=cs_1",
    });
    mockUseSession.mockReturnValue(makeLoggedInSessionResult());

    render(<LoginPage />);

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith({
        to: "/checkout/success",
        search: { kind: "founder", cadence: "monthly", session_id: "cs_1" },
      });
    });
  });

  it("sends an already-authenticated visitor without returnTo to /feed", async () => {
    mockUseSession.mockReturnValue(makeLoggedInSessionResult());

    render(<LoginPage />);

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith({ to: "/feed" });
    });
  });

  it("renders nothing while the session is pending", () => {
    mockUseSession.mockReturnValue(makeMockSessionResult({ isPending: true, data: null }));

    const { container } = render(<LoginPage />);

    expect(container).toBeEmptyDOMElement();
  });
});
