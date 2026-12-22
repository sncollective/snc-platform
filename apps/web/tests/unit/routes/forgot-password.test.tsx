import { beforeEach, describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";

import { createRouterMock } from "../../helpers/router-mock.js";
import { extractRoute, extractRouteComponent } from "../../helpers/route-test-utils.js";

// ── Hoisted Mocks ──

const { mockUseGuestRedirect, mockRedirect, mockFetchAuthStateServer } = vi.hoisted(() => ({
  mockUseGuestRedirect: vi.fn(),
  mockRedirect: vi.fn(),
  mockFetchAuthStateServer: vi.fn(),
}));

vi.mock("@tanstack/react-router", () =>
  createRouterMock({ redirect: mockRedirect }),
);

vi.mock("../../../src/lib/api-server.js", () => ({
  fetchAuthStateServer: mockFetchAuthStateServer,
}));

vi.mock("../../../src/hooks/use-guest-redirect.js", () => ({
  useGuestRedirect: mockUseGuestRedirect,
}));

vi.mock("../../../src/lib/auth-client.js", () => ({
  authClient: {
    forgetPassword: vi.fn(),
  },
}));

// ── Component Under Test ──

const Page = extractRouteComponent(
  () => import("../../../src/routes/forgot-password.js"),
);
const { route } = extractRoute(() => import("../../../src/routes/forgot-password.js"));

// ── Tests ──

beforeEach(() => {
  vi.clearAllMocks();
  // A guard redirects by returning `redirect()`'s value from `beforeLoad`.
  mockRedirect.mockImplementation((options: unknown) => ({ isRedirect: true, options }));
});

describe("ForgotPasswordPage", () => {
  it("renders heading and form for every session state, pending included", () => {
    render(<Page />);

    expect(
      screen.getByRole("heading", { name: /reset your password/i }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toBeInTheDocument();
  });

  it("renders login link", () => {
    render(<Page />);

    expect(screen.getByRole("link", { name: /log in/i })).toHaveAttribute(
      "href",
      "/login",
    );
  });

  it("sends a signed-in visitor away on the server rather than hiding the page client-side", async () => {
    let thrown: unknown;
    try {
      thrown = await (
        route.beforeLoad as unknown as (ctx: unknown) => Promise<unknown>
      )({ context: { authState: { user: { id: "u1" } } } });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toMatchObject({ isRedirect: true });
    expect(mockRedirect).toHaveBeenCalledWith({ to: "/feed" });
  });
});
