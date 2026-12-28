import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
} from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { makeMockAdminUser } from "../../helpers/admin-fixtures.js";
import { makeMockUser } from "../../helpers/auth-fixtures.js";
import { createRouterMock } from "../../helpers/router-mock.js";
import { extractRoute, extractRouteComponent } from "../../helpers/route-test-utils.js";
import type { AuthState } from "../../../src/lib/auth.js";

// ── Helpers ──

function makeAdminUsersResponse(
  items: ReturnType<typeof makeMockAdminUser>[],
  nextCursor: string | null = null,
): Response {
  return new Response(
    JSON.stringify({ items, nextCursor }),
    { status: 200 },
  );
}

const adminAuthState = (adminMfaRequired: boolean): AuthState => ({
  user: makeMockUser(),
  roles: ["admin"],
  isPatron: false,
  isFounder: false,
  founderSince: null,
  adminMfaRequired,
});

// ── Hoisted Mocks ──

const { mockAssignRole, mockRevokeRole, mockUseRouteContext } = vi.hoisted(() => ({
  mockAssignRole: vi.fn(),
  mockRevokeRole: vi.fn(),
  mockUseRouteContext: vi.fn(),
}));

vi.mock("@tanstack/react-router", () =>
  createRouterMock({
    redirect: vi.fn(),
    outlet: true,
    useRouteContext: mockUseRouteContext,
  }),
);

vi.mock("../../../src/lib/api-server.js", () => ({
  fetchAuthStateServer: vi.fn().mockResolvedValue({
    user: { id: "u1" },
    roles: ["admin"],
  }),
}));

vi.mock("../../../src/lib/admin.js", () => ({
  assignRole: mockAssignRole,
  revokeRole: mockRevokeRole,
}));

// ── Component Under Test ──

const AdminPage = extractRouteComponent(() => import("../../../src/routes/admin/index.js"));

// ── Layout Route Under Test ──

const { route: adminLayoutRoute } = extractRoute(() => import("../../../src/routes/admin.js"));
const AdminLayout = extractRouteComponent(() => import("../../../src/routes/admin.js"));

// ── Lifecycle ──

beforeEach(() => {
  mockUseRouteContext.mockReturnValue({ adminMfaRequired: false });
  const defaultUser = makeMockAdminUser({
    id: "user_001",
    name: "Alice Admin",
    email: "alice@example.com",
    roles: ["admin"],
  });

  mockAssignRole.mockResolvedValue({
    user: { ...defaultUser, roles: [...defaultUser.roles, "stakeholder"] },
  });
  mockRevokeRole.mockResolvedValue({
    user: { ...defaultUser, roles: [] },
  });

  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation(() =>
      Promise.resolve(makeAdminUsersResponse([defaultUser])),
    ),
  );
});

// ── Tests ──

describe("AdminPage", () => {
  it("renders page heading 'Admin'", () => {
    render(<AdminPage />);
    expect(
      screen.getByRole("heading", { name: "Admin" }),
    ).toBeInTheDocument();
  });

  it("renders user list with user data", async () => {
    render(<AdminPage />);
    await waitFor(() => {
      expect(screen.getByText("Alice Admin")).toBeInTheDocument();
    });
    expect(screen.getByText("alice@example.com")).toBeInTheDocument();
  });

  it("renders role badges for users", async () => {
    render(<AdminPage />);
    await waitFor(() => {
      expect(screen.getByText("admin")).toBeInTheDocument();
    });
  });

  it("shows loading state initially", () => {
    vi.stubGlobal("fetch", vi.fn().mockReturnValue(new Promise(() => {})));
    render(<AdminPage />);
    expect(screen.getByText("Loading users...")).toBeInTheDocument();
  });

  it("shows 'Load more' button when nextCursor is present", async () => {
    const user = makeMockAdminUser({ id: "u1", name: "User One" });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(() =>
        Promise.resolve(makeAdminUsersResponse([user], "cursor-abc")),
      ),
    );
    render(<AdminPage />);
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Load more" }),
      ).toBeInTheDocument();
    });
  });

  it("hides 'Load more' button when nextCursor is null", async () => {
    render(<AdminPage />);
    await waitFor(() => {
      expect(screen.getByText("Alice Admin")).toBeInTheDocument();
    });
    expect(
      screen.queryByRole("button", { name: "Load more" }),
    ).not.toBeInTheDocument();
  });

  it("calls assignRole and updates user roles", async () => {
    const userSetup = userEvent.setup();
    render(<AdminPage />);

    await waitFor(() => {
      expect(screen.getByText("Alice Admin")).toBeInTheDocument();
    });

    const select = screen.getByRole("combobox", { name: "Select role to add" });
    await userSetup.selectOptions(select, "stakeholder");
    await userSetup.click(screen.getByRole("button", { name: "Add" }));

    await waitFor(() => {
      expect(mockAssignRole).toHaveBeenCalledWith("user_001", {
        role: "stakeholder",
      });
    });
  });

  it("calls revokeRole when remove button is clicked", async () => {
    const userSetup = userEvent.setup();
    render(<AdminPage />);

    await waitFor(() => {
      expect(screen.getByText("Alice Admin")).toBeInTheDocument();
    });

    await userSetup.click(
      screen.getByRole("button", { name: "Remove admin role" }),
    );

    await waitFor(() => {
      expect(mockRevokeRole).toHaveBeenCalledWith("user_001", {
        role: "admin",
      });
    });
  });

  it("shows error when fetch fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new Error("Network error")),
    );
    render(<AdminPage />);
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Network error");
    });
  });

  it("shows error when assign fails", async () => {
    const userSetup = userEvent.setup();
    mockAssignRole.mockRejectedValue(new Error("Permission denied"));

    render(<AdminPage />);

    await waitFor(() => {
      expect(screen.getByText("Alice Admin")).toBeInTheDocument();
    });

    const select = screen.getByRole("combobox", { name: "Select role to add" });
    await userSetup.selectOptions(select, "stakeholder");
    await userSetup.click(screen.getByRole("button", { name: "Add" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Permission denied");
    });
  });

  it("shows 'No users found' when list is empty", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(() =>
        Promise.resolve(makeAdminUsersResponse([])),
      ),
    );
    render(<AdminPage />);
    await waitFor(() => {
      expect(screen.getByText("No users found")).toBeInTheDocument();
    });
  });

  it("queries /api/admin/users?q= when searching and filters displayed users", async () => {
    const userSetup = userEvent.setup();
    const alice = makeMockAdminUser({
      id: "user_001",
      name: "Alice Admin",
      email: "alice@example.com",
      roles: ["admin"],
    });
    const bob = makeMockAdminUser({
      id: "user_002",
      name: "Bob Member",
      email: "bob@example.com",
      roles: [],
    });

    const fetchMock = vi.fn().mockImplementation((url: string) => {
      const parsed = new URL(url, "http://localhost");
      const q = parsed.searchParams.get("q");
      if (q === "bob") {
        return Promise.resolve(makeAdminUsersResponse([bob]));
      }
      return Promise.resolve(makeAdminUsersResponse([alice, bob]));
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<AdminPage />);
    await waitFor(() => {
      expect(screen.getByText("Alice Admin")).toBeInTheDocument();
      expect(screen.getByText("Bob Member")).toBeInTheDocument();
    });

    const searchInput = screen.getByRole("searchbox", { name: "Search users" });
    await userSetup.type(searchInput, "bob");

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/admin/users?limit=20&q=bob",
        expect.objectContaining({ credentials: "include" }),
      );
      expect(screen.queryByText("Alice Admin")).not.toBeInTheDocument();
      expect(screen.getByText("Bob Member")).toBeInTheDocument();
    });
  });

  it("resets pagination cursor on query change and carries q on subsequent Load more", async () => {
    const userSetup = userEvent.setup();
    const page1User = makeMockAdminUser({
      id: "user_001",
      name: "Alice Admin",
      email: "alice@example.com",
    });
    const page2User = makeMockAdminUser({
      id: "user_002",
      name: "Carlos Second",
      email: "carlos@example.com",
    });
    const searchPage1User = makeMockAdminUser({
      id: "user_003",
      name: "Dana Match One",
      email: "dana1@example.com",
    });
    const searchPage2User = makeMockAdminUser({
      id: "user_004",
      name: "Dana Match Two",
      email: "dana2@example.com",
    });

    const fetchMock = vi.fn().mockImplementation((url: string) => {
      const parsed = new URL(url, "http://localhost");
      const q = parsed.searchParams.get("q");
      const cursor = parsed.searchParams.get("cursor");

      if (q === "dana" && cursor === "search-cursor-1") {
        return Promise.resolve(makeAdminUsersResponse([searchPage2User], null));
      }
      if (q === "dana") {
        return Promise.resolve(
          makeAdminUsersResponse([searchPage1User], "search-cursor-1"),
        );
      }
      if (cursor === "page-cursor-1") {
        return Promise.resolve(makeAdminUsersResponse([page2User], null));
      }
      return Promise.resolve(
        makeAdminUsersResponse([page1User], "page-cursor-1"),
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<AdminPage />);
    await waitFor(() => {
      expect(screen.getByText("Alice Admin")).toBeInTheDocument();
    });

    await userSetup.click(screen.getByRole("button", { name: "Load more" }));
    await waitFor(() => {
      expect(screen.getByText("Carlos Second")).toBeInTheDocument();
    });

    const searchInput = screen.getByRole("searchbox", { name: "Search users" });
    await userSetup.type(searchInput, "dana{Enter}");

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/admin/users?limit=20&q=dana",
        expect.objectContaining({ credentials: "include" }),
      );
      expect(screen.getByText("Dana Match One")).toBeInTheDocument();
      expect(screen.queryByText("Alice Admin")).not.toBeInTheDocument();
      expect(screen.queryByText("Carlos Second")).not.toBeInTheDocument();
    });

    await userSetup.click(screen.getByRole("button", { name: "Load more" }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/admin/users?cursor=search-cursor-1&limit=20&q=dana",
        expect.objectContaining({ credentials: "include" }),
      );
      expect(screen.getByText("Dana Match Two")).toBeInTheDocument();
    });
  });

  it("distinguishes empty search results from empty directory and clears back to full list", async () => {
    const userSetup = userEvent.setup();
    const alice = makeMockAdminUser({
      id: "user_001",
      name: "Alice Admin",
      email: "alice@example.com",
    });

    const fetchMock = vi.fn().mockImplementation((url: string) => {
      const parsed = new URL(url, "http://localhost");
      if (parsed.searchParams.get("q") === "nobody") {
        return Promise.resolve(makeAdminUsersResponse([]));
      }
      return Promise.resolve(makeAdminUsersResponse([alice]));
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<AdminPage />);
    await waitFor(() => {
      expect(screen.getByText("Alice Admin")).toBeInTheDocument();
    });

    const searchInput = screen.getByRole("searchbox", { name: "Search users" });
    await userSetup.type(searchInput, "nobody{Enter}");

    await waitFor(() => {
      expect(screen.getByText("No users matching “nobody”")).toBeInTheDocument();
    });
    expect(screen.queryByText("No users found")).not.toBeInTheDocument();

    await userSetup.click(screen.getByRole("button", { name: "Clear search" }));

    await waitFor(() => {
      expect(searchInput).toHaveValue("");
      expect(screen.getByText("Alice Admin")).toBeInTheDocument();
    });
  });

  it("caps the search input at 254 characters to match the API query bound", async () => {
    render(<AdminPage />);
    await waitFor(() => {
      expect(screen.getByText("Alice Admin")).toBeInTheDocument();
    });

    const searchInput = screen.getByRole("searchbox", { name: "Search users" });
    expect(searchInput).toHaveAttribute("maxLength", "254");
  });

  it("keeps loading state and never flashes 'No users matching' while a newer search is pending after aborting an earlier one", async () => {
    const userSetup = userEvent.setup();
    const alice = makeMockAdminUser({
      id: "user_001",
      name: "Alice Admin",
      email: "alice@example.com",
    });
    const bob = makeMockAdminUser({
      id: "user_002",
      name: "Bob Member",
      email: "bob@example.com",
    });

    let firstSearchAborted = false;
    const secondSearch: { resolve: ((res: Response) => void) | null } = {
      resolve: null,
    };

    const fetchMock = vi.fn().mockImplementation((url: string, opts?: RequestInit) => {
      const parsed = new URL(url, "http://localhost");
      const q = parsed.searchParams.get("q");

      if (q === "al") {
        return new Promise<Response>((_resolve, reject) => {
          opts?.signal?.addEventListener("abort", () => {
            firstSearchAborted = true;
            reject(new DOMException("The operation was aborted.", "AbortError"));
          });
        });
      }

      if (q === "bob") {
        return new Promise<Response>((resolve) => {
          secondSearch.resolve = resolve;
        });
      }

      return Promise.resolve(makeAdminUsersResponse([alice]));
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<AdminPage />);
    await waitFor(() => {
      expect(screen.getByText("Alice Admin")).toBeInTheDocument();
    });

    const searchInput = screen.getByRole("searchbox", { name: "Search users" });

    // Submit first search so its request is in flight
    await userSetup.type(searchInput, "al{Enter}");
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/admin/users?limit=20&q=al",
        expect.objectContaining({ credentials: "include" }),
      );
    });

    // Replace with second search before the first resolves; first aborts while second stays pending
    await userSetup.clear(searchInput);
    await userSetup.type(searchInput, "bob{Enter}");

    await waitFor(() => {
      expect(firstSearchAborted).toBe(true);
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/admin/users?limit=20&q=bob",
        expect.objectContaining({ credentials: "include" }),
      );
    });

    // Flush microtasks so the aborted first request's rejection & finally settle
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByText("Loading users...")).toBeInTheDocument();
    expect(screen.queryByText(/No users matching/)).not.toBeInTheDocument();

    // Now resolve the second search and verify the matching user renders
    await act(async () => {
      secondSearch.resolve?.(makeAdminUsersResponse([bob]));
    });

    await waitFor(() => {
      expect(screen.getByText("Bob Member")).toBeInTheDocument();
    });
    expect(screen.queryByText(/No users matching/)).not.toBeInTheDocument();
  });
});

// ── Admin Layout ──

describe("AdminLayout MFA gate", () => {
  it.each([true, false])("beforeLoad returns adminMfaRequired=%s in fresh route context", async (adminMfaRequired) => {
    const beforeLoad = adminLayoutRoute.beforeLoad as unknown as (args: {
      context: { authState: AuthState };
      location: { pathname: string };
    }) => Promise<{ adminMfaRequired: boolean }>;

    await expect(beforeLoad({
      context: { authState: adminAuthState(adminMfaRequired) },
      location: { pathname: "/admin" },
    })).resolves.toEqual({ adminMfaRequired });
  });

  it.each([true, false])("gates admin resources from route context adminMfaRequired=%s", (adminMfaRequired) => {
    mockUseRouteContext.mockReturnValue({ adminMfaRequired });

    render(<AdminLayout />);

    const mfaHeading = screen.queryByRole("heading", {
      name: "Two-factor authentication required for admin access",
    });
    if (adminMfaRequired) {
      expect(mfaHeading).toBeInTheDocument();
      expect(screen.getByRole("link", {
        name: "Set up two-factor authentication in Settings",
      })).toHaveAttribute("href", "/settings");
      expect(screen.getByRole("region", { name: "Two-factor authentication required for admin access" }))
        .toHaveTextContent("requires administrators to enroll an authenticator app");
      expect(screen.queryByTestId("outlet")).not.toBeInTheDocument();
    } else {
      expect(mfaHeading).not.toBeInTheDocument();
      expect(screen.getByTestId("outlet")).toHaveTextContent("Page content");
    }
  });
});

describe("AdminLayout metadata", () => {
  it("gives every admin section an admin title and description", () => {
    const head = adminLayoutRoute.head as () => { meta: Array<Record<string, string>> };
    const description =
      "Platform administration on S/NC: users and their roles, creators, playout channels and simulcast destinations.";

    expect(head().meta).toEqual(
      expect.arrayContaining([
        { title: "Admin — S/NC" },
        { property: "og:title", content: "Admin — S/NC" },
        { name: "description", content: description },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
      ]),
    );
  });
});
