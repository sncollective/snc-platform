import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import type { ZodMiniObject } from "zod/mini";
import { safeParse } from "zod/mini";

import { createRouterMock } from "../../helpers/router-mock.js";
import { extractRoute, extractRouteComponent } from "../../helpers/route-test-utils.js";

// ── Hoisted Mocks ──

const { mockUseSearch, mockUseGuestRedirect, mockRegisterFormProps } = vi.hoisted(() => ({
  mockUseSearch: vi.fn(),
  mockUseGuestRedirect: vi.fn(),
  mockRegisterFormProps: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => createRouterMock({ useSearch: mockUseSearch }));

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
  mockUseSearch.mockReturnValue({});
  mockUseGuestRedirect.mockReturnValue(true);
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

  it("passes returnTo to useGuestRedirect so an authenticated visitor lands there", () => {
    mockUseSearch.mockReturnValue({ returnTo: "/pricing" });

    render(<RegisterPage />);

    expect(mockUseGuestRedirect).toHaveBeenCalledWith("/pricing");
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

  it("renders nothing while the guest redirect has not confirmed the visitor is signed out", () => {
    mockUseGuestRedirect.mockReturnValue(false);

    const { container } = render(<RegisterPage />);

    expect(container).toBeEmptyDOMElement();
  });
});
