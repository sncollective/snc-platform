import type React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";

import { createRouterMock } from "../../helpers/router-mock.js";
import { extractRoute } from "../../helpers/route-test-utils.js";
import { ApiServerError } from "../../../src/lib/errors.js";

// ── Hoisted Mocks ──

const {
  mockUseLoaderData, mockNavigate, mockRedirect, mockFetchApiServer, mockFetchAuthState,
} = vi.hoisted(() => ({
  mockUseLoaderData: vi.fn(),
  mockNavigate: vi.fn(),
  mockRedirect: vi.fn(),
  mockFetchApiServer: vi.fn(),
  mockFetchAuthState: vi.fn(),
}));

vi.mock("@tanstack/react-router", () =>
  createRouterMock({
    useLoaderData: mockUseLoaderData,
    useNavigate: () => mockNavigate,
    redirect: mockRedirect,
  }),
);

vi.mock("../../../src/lib/api-server.js", () => ({
  fetchApiServer: mockFetchApiServer,
  fetchAuthStateServer: mockFetchAuthState,
}));

vi.mock("../../../src/lib/fetch-utils.js", () => ({
  apiMutate: vi.fn(),
}));

const { component: AcceptInvitePage, route: RouteObject } = extractRoute(
  () => import("../../../src/routes/invite/$token.js"),
);

const TEAM_INVITE = {
  id: "invite-1",
  type: "team_member",
  email: "member@example.com",
  expiresAt: "2026-03-01T00:00:00.000Z",
  payload: { role: "editor", creatorId: "creator-1" },
};

// The route module loads in the helper's `beforeAll`, so options are read inside each test.
const loader = (ctx: { params: { token: string } }): Promise<unknown> =>
  (RouteObject.loader as (ctx: { params: { token: string } }) => Promise<unknown>)(ctx);

const NotFound = (): React.ReactElement => {
  const Component = RouteObject.notFoundComponent as () => React.ReactElement;
  return <Component />;
};

const beforeLoad = (ctx: { location: { pathname: string } }): Promise<unknown> =>
  (RouteObject.beforeLoad as (ctx: { location: { pathname: string } }) => Promise<unknown>)(ctx);

beforeEach(() => {
  vi.clearAllMocks();
  mockRedirect.mockImplementation((options: unknown) => ({ isRedirect: true, options }));
  mockFetchAuthState.mockResolvedValue({ user: { id: "u1" }, roles: [], isPatron: false });
});

// ── Tests ──

describe("invite/$token loader", () => {
  it("returns the validated invite for the token", async () => {
    mockFetchApiServer.mockResolvedValueOnce(TEAM_INVITE);

    await expect(loader({ params: { token: "valid-token" } })).resolves.toEqual({
      invite: TEAM_INVITE,
      token: "valid-token",
    });
    expect(mockFetchApiServer).toHaveBeenCalledWith({ data: "/api/invites/valid-token" });
  });

  it("converts the API's 404 for an invalid, expired or used token into notFound()", async () => {
    mockFetchApiServer.mockRejectedValueOnce(
      new ApiServerError("Invite is invalid, expired, or already used", 404, "INVITE_INVALID"),
    );

    await expect(loader({ params: { token: "invalid-token-probe" } })).rejects.toMatchObject({
      isNotFound: true,
    });
  });

  it("rethrows non-404 errors unchanged", async () => {
    const boom = new ApiServerError("Upstream failure", 502);
    mockFetchApiServer.mockRejectedValueOnce(boom);

    await expect(loader({ params: { token: "valid-token" } })).rejects.toBe(boom);
  });
});

describe("invite/$token not-found state", () => {
  it("tells the reader the invite is invalid, expired or used, without claiming to know which", () => {
    render(<NotFound />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Invite invalid or expired" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("This invite link is invalid, has expired, or was already used."),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "go to the home page" })).toHaveAttribute(
      "href",
      "/",
    );
  });

  it("is not the generic crash page and offers no accept button", () => {
    render(<NotFound />);

    expect(screen.queryByText("Something went wrong")).toBeNull();
    expect(screen.queryByRole("button", { name: "Accept Invite" })).toBeNull();
  });
});

describe("invite/$token beforeLoad", () => {
  it("sends signed-out visitors to sign in and back to the invite", async () => {
    mockFetchAuthState.mockResolvedValue({ user: null, roles: [], isPatron: false });

    await expect(beforeLoad({ location: { pathname: "/invite/some-token" } })).rejects.toMatchObject(
      { isRedirect: true },
    );
    expect(mockRedirect).toHaveBeenCalledWith({ to: "/login", search: { returnTo: "/invite/some-token" } });
  });

  it("lets signed-in visitors through to the loader", async () => {
    await expect(beforeLoad({ location: { pathname: "/invite/some-token" } })).resolves.toBeUndefined();
    expect(mockRedirect).not.toHaveBeenCalled();
  });
});

describe("AcceptInvitePage", () => {
  it("describes a team invite and offers to accept it", () => {
    mockUseLoaderData.mockReturnValue({ invite: TEAM_INVITE, token: "valid-token" });

    render(<AcceptInvitePage />);

    expect(screen.getByRole("heading", { level: 1, name: "Join a Creator Team" })).toBeInTheDocument();
    expect(screen.getByText("editor")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Accept Invite" })).toBeInTheDocument();
  });
});
