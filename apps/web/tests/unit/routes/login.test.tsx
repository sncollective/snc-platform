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

const {
  mockUseSearch,
  mockUseSession,
  mockLoginFormProps,
  mockNavigateExternal,
  mockInvalidate,
  mockRedirect,
  mockFetchAuthStateServer,
  mockGetOidcAuthorizeUrl,
} = vi.hoisted(() => ({
  mockUseSearch: vi.fn(),
  mockUseSession: vi.fn(),
  mockLoginFormProps: vi.fn(),
  mockNavigateExternal: vi.fn(),
  mockInvalidate: vi.fn(),
  mockRedirect: vi.fn(),
  mockFetchAuthStateServer: vi.fn(),
  mockGetOidcAuthorizeUrl: vi.fn<() => string | null>(() => null),
}));

vi.mock("@tanstack/react-router", () =>
  createRouterMock({
    useSearch: mockUseSearch,
    useRouter: () => ({ invalidate: mockInvalidate }),
    redirect: mockRedirect,
  }),
);

vi.mock("../../../src/lib/auth.js", () => createAuthMock({ useSession: mockUseSession }));

vi.mock("../../../src/lib/api-server.js", () => ({
  fetchAuthStateServer: mockFetchAuthStateServer,
}));

vi.mock("../../../src/lib/url.js", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return { ...actual, getOidcAuthorizeUrl: mockGetOidcAuthorizeUrl, navigateExternal: mockNavigateExternal };
});

// The real form's inputs are what a session refetch must never unmount, so the stub renders one.
vi.mock("../../../src/components/auth/login-form.js", () => ({
  LoginForm: (props: { returnTo?: string }) => {
    mockLoginFormProps(props);
    return <input aria-label="Email" autoComplete="off" />;
  },
}));

// ── Component Under Test ──

const LoginPage = extractRouteComponent(() => import("../../../src/routes/login.js"));
const { route } = extractRoute(() => import("../../../src/routes/login.js"));

beforeEach(() => {
  vi.clearAllMocks();
  mockRedirect.mockImplementation((options: unknown) => ({ isRedirect: true, options }));
  mockGetOidcAuthorizeUrl.mockReturnValue(null);
  mockUseSearch.mockReturnValue({});
  mockUseSession.mockReturnValue(makeMockSessionResult());
});

// ── Guard ──

describe("/login guard", () => {
  const signedIn = { user: { id: "u1" }, roles: [], isPatron: false, isFounder: false, founderSince: null };

  const beforeLoad = async (args: {
    context?: unknown;
    location?: { pathname: string; searchStr: string };
    search?: { returnTo?: string };
  }): Promise<unknown> => {
    try {
      return await (
        route.beforeLoad as unknown as (ctx: unknown) => Promise<unknown>
      )({
        context: args.context,
        location: args.location ?? { pathname: "/login", searchStr: "" },
        search: args.search,
      });
    } catch (thrown) {
      return thrown;
    }
  };

  it("sends a signed-in visitor on to returnTo on the server, before any form renders", async () => {
    const thrown = await beforeLoad({
      context: { authState: signedIn },
      search: { returnTo: "/checkout/success?kind=founder&session_id=cs_1" },
    });

    expect(thrown).toMatchObject({ isRedirect: true });
    expect(mockRedirect).toHaveBeenCalledWith({
      to: "/checkout/success",
      search: { kind: "founder", session_id: "cs_1" },
    });
    expect(mockFetchAuthStateServer).not.toHaveBeenCalled();
  });

  it("falls back to /feed for a signed-in visitor with no returnTo", async () => {
    await beforeLoad({ context: { authState: signedIn }, search: {} });

    expect(mockRedirect).toHaveBeenCalledWith({ to: "/feed" });
  });

  it("falls back to its own server fetch of the auth state when no root context reaches it", async () => {
    mockFetchAuthStateServer.mockResolvedValue(signedIn);

    await beforeLoad({ search: {} });

    expect(mockFetchAuthStateServer).toHaveBeenCalledTimes(1);
    expect(mockRedirect).toHaveBeenCalledWith({ to: "/feed" });
  });

  it("lets a guest through to the form", async () => {
    const result = await beforeLoad({ context: { authState: { ...signedIn, user: null } }, search: {} });

    expect(result).toBeUndefined();
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it("leaves an OIDC authorize request to the form even for a signed-in visitor", async () => {
    const result = await beforeLoad({
      context: { authState: signedIn },
      location: {
        pathname: "/login",
        searchStr: "?client_id=seafile&redirect_uri=http://localhost/callback",
      },
    });

    expect(result).toBeUndefined();
    expect(mockRedirect).not.toHaveBeenCalled();
  });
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

  it("renders the full guest form while the session is pending, so the server markup is never blank", () => {
    mockUseSession.mockReturnValue(makeMockSessionResult({ isPending: true, data: null }));

    render(<LoginPage />);

    expect(screen.getByRole("heading", { level: 1, name: "Log in to S/NC" })).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign up" })).toBeInTheDocument();
  });

  it("keeps the form mounted, and what the visitor typed, through a background session refetch", async () => {
    const user = userEvent.setup();
    mockUseSession.mockReturnValue(makeMockSessionResult({ isPending: false, data: null }));
    const { rerender } = render(<LoginPage />);

    await user.type(screen.getByLabelText("Email"), "jane@example.com");
    const input = screen.getByLabelText("Email");

    // A window-focus refetch flips the session back to pending, then resolves to guest again.
    mockUseSession.mockReturnValue(makeMockSessionResult({ isPending: true, data: null }));
    rerender(<LoginPage />);
    mockUseSession.mockReturnValue(makeMockSessionResult({ isPending: false, data: null }));
    rerender(<LoginPage />);

    expect(screen.getByLabelText("Email")).toBe(input);
    expect(input).toHaveValue("jane@example.com");
    expect(mockInvalidate).not.toHaveBeenCalled();
  });

  it("re-runs the route guards through the router once a session appears on the page", async () => {
    mockUseSession.mockReturnValue(makeLoggedInSessionResult());

    render(<LoginPage />);

    await waitFor(() => expect(mockInvalidate).toHaveBeenCalledTimes(1));
  });

  it("resumes an OIDC flow instead when the browser URL carries authorize parameters", async () => {
    const authorizeUrl = "/api/auth/oauth2/authorize?client_id=seafile&redirect_uri=http%3A%2F%2Flocalhost%2Fcallback";
    mockGetOidcAuthorizeUrl.mockReturnValue(authorizeUrl);
    mockUseSession.mockReturnValue(makeLoggedInSessionResult());

    render(<LoginPage />);

    await waitFor(() => expect(mockNavigateExternal).toHaveBeenCalledWith(authorizeUrl));
    expect(mockInvalidate).not.toHaveBeenCalled();
  });
});
