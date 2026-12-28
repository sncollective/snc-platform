import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { createRouterMock } from "../../helpers/router-mock.js";
import { extractRouteComponent } from "../../helpers/route-test-utils.js";
import { createAuthExtrasMock, createAuthMock } from "../../helpers/auth-mock.js";

// ── Hoisted Mocks ──

const {
  mockUseSession,
  mockUseAuthExtras,
  mockUpdateUser,
  mockRevokeOtherSessions,
  mockApiGet,
  mockUseRouteContext,
  mockInvalidate,
} = vi.hoisted(() => ({
  mockUseSession: vi.fn(),
  mockUseAuthExtras: vi.fn(),
  mockUpdateUser: vi.fn(),
  mockRevokeOtherSessions: vi.fn(),
  mockApiGet: vi.fn(),
  mockUseRouteContext: vi.fn(),
  mockInvalidate: vi.fn(),
}));

vi.mock("@tanstack/react-router", () =>
  createRouterMock({
    redirect: vi.fn(),
    useRouteContext: mockUseRouteContext,
    useRouter: () => ({ invalidate: mockInvalidate }),
  }),
);

vi.mock("../../../src/lib/api-server.js", () => ({
  fetchAuthStateServer: vi.fn().mockResolvedValue({
    user: { id: "user_1", name: "Alice Rivera", email: "alice@example.com" },
    roles: [],
  }),
}));

vi.mock("../../../src/lib/auth.js", () =>
  createAuthMock({ useSession: mockUseSession }),
);

vi.mock("../../../src/contexts/auth-extras-context.js", () =>
  createAuthExtrasMock({ useAuthExtras: mockUseAuthExtras }),
);

vi.mock("../../../src/lib/auth-client.js", () => ({
  authClient: {
    updateUser: mockUpdateUser,
    revokeOtherSessions: mockRevokeOtherSessions,
    changePassword: vi.fn(),
    emailOtp: { sendVerificationOtp: vi.fn() },
    twoFactor: {
      enable: vi.fn(),
      verifyTotp: vi.fn(),
      generateBackupCodes: vi.fn(),
      disable: vi.fn(),
    },
  },
}));

vi.mock("../../../src/lib/fetch-utils.js", () => ({
  apiGet: mockApiGet,
}));

// ── Component Under Test ──

const SettingsPage = extractRouteComponent(
  () => import("../../../src/routes/settings/index.js"),
);

// ── Lifecycle ──

const SERVER_USER = { id: "user_1", name: "Alice Rivera", email: "alice@example.com" };

beforeEach(() => {
  vi.clearAllMocks();
  mockUseRouteContext.mockReturnValue({ authState: { user: null, roles: [], isPatron: false, isFounder: false, founderSince: null } });
  mockUseAuthExtras.mockReturnValue({ roles: [], isPatron: false, isFounder: false, founderSince: null });
  mockUseSession.mockReturnValue({
    data: {
      user: {
        id: "user_1",
        name: "Alice Rivera",
        email: "alice@example.com",
      },
    },
    isPending: false,
  });
  mockUpdateUser.mockResolvedValue({ data: { status: true }, error: null });
  mockRevokeOtherSessions.mockResolvedValue({ data: { status: true }, error: null });
  mockApiGet.mockResolvedValue({ hasPassword: true });
});

// ── Tests ──

describe("SettingsPage Founder summary", () => {
  it("shows the Founder badge and a link to edit the preference for a Founder", () => {
    mockUseAuthExtras.mockReturnValue({
      roles: [],
      isPatron: false,
      isFounder: true,
      founderSince: "2026-12-01T12:00:00.000Z",
    });

    render(<SettingsPage />);

    expect(screen.getByText("Founder")).toBeInTheDocument();
    expect(screen.getByText(/Founder since Dec 1, 2026/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /view or change your preference/i })).toHaveAttribute(
      "href",
      "/settings/subscriptions",
    );
  });

  it("shows no Founder summary for a non-Founder", () => {
    render(<SettingsPage />);

    expect(screen.queryByText("Founder")).toBeNull();
    expect(screen.queryByRole("link", { name: /view or change your preference/i })).toBeNull();
  });
});

describe("SettingsPage session security", () => {
  it("revokes other sessions with pending and success feedback", async () => {
    const user = userEvent.setup();
    let resolveRevoke: (value: { data: { status: boolean }; error: null }) => void = () => {};
    mockRevokeOtherSessions.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveRevoke = resolve;
      }),
    );
    render(<SettingsPage />);

    await user.click(screen.getByRole("button", { name: "Sign out of all other devices" }));

    expect(mockRevokeOtherSessions).toHaveBeenCalledExactlyOnceWith({});
    expect(screen.getByRole("button", { name: "Signing out other devices…" })).toBeDisabled();

    resolveRevoke({ data: { status: true }, error: null });

    expect(await screen.findByRole("status")).toHaveTextContent(
      "All other devices have been signed out.",
    );
    expect(screen.getByRole("button", { name: "Sign out of all other devices" })).toBeEnabled();
  });

  it("shows a fixed error when another-session revocation fails", async () => {
    const user = userEvent.setup();
    mockRevokeOtherSessions.mockResolvedValueOnce({
      data: null,
      error: { message: "Sensitive server detail" },
    });
    render(<SettingsPage />);

    await user.click(screen.getByRole("button", { name: "Sign out of all other devices" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not sign out of other devices. Please try again.",
    );
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.queryByText("Sensitive server detail")).not.toBeInTheDocument();
  });
});

describe("SettingsPage profile section", () => {
  it("renders read-only email and editable display name initialized from session", () => {
    render(<SettingsPage />);

    expect(
      screen.getByRole("heading", { name: "Profile", level: 2 }),
    ).toBeInTheDocument();

    const emailInput = screen.getByLabelText("Email");
    expect(emailInput).toHaveValue("alice@example.com");
    expect(emailInput).toHaveAttribute("readonly");

    const nameInput = screen.getByLabelText("Display name");
    expect(nameInput).toHaveValue("Alice Rivera");
    expect(nameInput).not.toHaveAttribute("readonly");
  });

  it("renders from the server-rendered user while the client session is still pending", async () => {
    mockUseSession.mockReturnValue({ data: null, isPending: true });
    mockUseRouteContext.mockReturnValue({
      authState: { user: SERVER_USER, roles: [], isPatron: false, isFounder: true, founderSince: "2026-12-01T12:00:00.000Z" },
    });
    mockApiGet.mockResolvedValue({ hasPassword: false });
    // The shell's AuthExtras context is seeded from the same server auth state while the session is pending.
    mockUseAuthExtras.mockReturnValue({
      roles: [],
      isPatron: false,
      isFounder: true,
      founderSince: "2026-12-01T12:00:00.000Z",
    });

    render(<SettingsPage />);

    // Nothing starts blank: the profile, the password banner and the Founder summary all render
    // from the root route's auth state, and the form can be saved without waiting for the session.
    expect(screen.getByLabelText("Email")).toHaveValue("alice@example.com");
    expect(screen.getByLabelText("Display name")).toHaveValue("Alice Rivera");
    expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
    expect(screen.getByText("Founder")).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Set password" })).toBeInTheDocument();
  });

  it("keeps the form disabled while pending and no server user is known", () => {
    mockUseSession.mockReturnValue({ data: null, isPending: true });

    render(<SettingsPage />);

    expect(screen.getByLabelText("Email")).toHaveValue("");
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
  });

  it("populates the display name when the session resolves after a pending render", () => {
    mockUseSession.mockReturnValue({ data: null, isPending: true });

    const { rerender } = render(<SettingsPage />);
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();

    mockUseSession.mockReturnValue({ data: { user: SERVER_USER }, isPending: false });

    rerender(<SettingsPage />);
    expect(screen.getByLabelText("Email")).toHaveValue("alice@example.com");
    expect(screen.getByLabelText("Display name")).toHaveValue("Alice Rivera");
    expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
  });

  it("rejects empty or whitespace-only display name with an accessible alert", async () => {
    const user = userEvent.setup();
    render(<SettingsPage />);

    const nameInput = screen.getByLabelText("Display name");
    await user.clear(nameInput);
    await user.type(nameInput, "   ");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Display name is required",
    );
    expect(nameInput).toHaveAttribute("aria-invalid", "true");
    expect(mockUpdateUser).not.toHaveBeenCalled();
  });

  it("trims and saves display name, showing saving state and success confirmation", async () => {
    const user = userEvent.setup();
    let resolveUpdate: (value: { data: { status: boolean }; error: null }) => void =
      () => {};
    mockUpdateUser.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveUpdate = resolve;
      }),
    );

    render(<SettingsPage />);

    const nameInput = screen.getByLabelText("Display name");
    await user.clear(nameInput);
    await user.type(nameInput, "  Maya Lin  ");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(mockUpdateUser).toHaveBeenCalledWith({ name: "Maya Lin" });
    const savingButton = screen.getByRole("button", { name: "Saving…" });
    expect(savingButton).toBeDisabled();

    resolveUpdate({ data: { status: true }, error: null });

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("Profile updated.");
    });
    expect(nameInput).toHaveValue("Maya Lin");
    expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
  });

  it("renders a role='alert' error when authClient.updateUser returns an error", async () => {
    const user = userEvent.setup();
    mockUpdateUser.mockResolvedValueOnce({
      data: null,
      error: { message: "Update rejected by server" },
    });

    render(<SettingsPage />);

    const nameInput = screen.getByLabelText("Display name");
    await user.clear(nameInput);
    await user.type(nameInput, "New Name");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Update rejected by server",
      );
    });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("renders a role='alert' error when authClient.updateUser rejects", async () => {
    const user = userEvent.setup();
    mockUpdateUser.mockRejectedValueOnce(new Error("Network offline"));

    render(<SettingsPage />);

    const nameInput = screen.getByLabelText("Display name");
    await user.clear(nameInput);
    await user.type(nameInput, "New Name");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Network offline");
    });
  });
});
