import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { createRouterMock } from "../../helpers/router-mock.js";

// ── Hoisted Mocks ──

const { mockNavigate, mockSignInEmail, mockSignUpEmail, mockNavigateExternal, mockSocialProps } =
  vi.hoisted(() => ({
    mockNavigate: vi.fn(),
    mockSignInEmail: vi.fn(),
    mockSignUpEmail: vi.fn(),
    mockNavigateExternal: vi.fn(),
    mockSocialProps: vi.fn(),
  }));

vi.mock("@tanstack/react-router", () =>
  createRouterMock({ useNavigate: () => mockNavigate }),
);

vi.mock("../../../src/lib/auth-client.js", () => ({
  authClient: {
    signIn: { email: mockSignInEmail },
    signUp: { email: mockSignUpEmail },
    signOut: vi.fn(),
  },
}));

vi.mock("../../../src/lib/url.js", () => ({
  navigateExternal: mockNavigateExternal,
}));

// The social buttons record the callbackURL each form hands them.
vi.mock("../../../src/components/auth/social-login-buttons.js", () => ({
  SocialLoginButtons: (props: { callbackURL: string }) => {
    mockSocialProps(props);
    return null;
  },
}));

// ── Import components under test (after mocks) ──

import { LoginForm } from "../../../src/components/auth/login-form.js";
import { RegisterForm } from "../../../src/components/auth/register-form.js";

// ── Test Lifecycle ──

beforeEach(() => {
  mockSignInEmail.mockReset();
  mockSignUpEmail.mockReset();
  mockNavigate.mockReset();
  mockNavigateExternal.mockReset();
  mockSocialProps.mockReset();
});

// ── Shared completion helper ──

const fillRegisterForm = async (user: ReturnType<typeof userEvent.setup>): Promise<void> => {
  await user.type(screen.getByLabelText("Name"), "Jane Doe");
  await user.type(screen.getByLabelText("Email"), "jane@example.com");
  await user.type(screen.getByLabelText("Password"), "password123");
  await user.click(screen.getByRole("button", { name: /create account/i }));
};

const lastCallbackURL = (): string | undefined =>
  mockSocialProps.mock.calls.at(-1)?.[0]?.callbackURL as string | undefined;

// ── Tests ──

describe("LoginForm", () => {
  it("navigates to a plain returnTo path after a successful login", async () => {
    const user = userEvent.setup();
    mockSignInEmail.mockResolvedValue({ data: {}, error: null });

    render(<LoginForm returnTo="/pricing" />);
    await user.type(screen.getByLabelText("Email"), "jane@example.com");
    await user.type(screen.getByLabelText("Password"), "password123");
    await user.click(screen.getByRole("button", { name: /^log in$/i }));

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith({ to: "/pricing" });
    });
  });

  it("keeps a returnTo query string across the login redirect", async () => {
    const user = userEvent.setup();
    mockSignInEmail.mockResolvedValue({ data: {}, error: null });

    render(
      <LoginForm returnTo="/checkout/success?kind=founder&cadence=monthly&session_id=cs_1" />,
    );
    await user.type(screen.getByLabelText("Email"), "jane@example.com");
    await user.type(screen.getByLabelText("Password"), "password123");
    await user.click(screen.getByRole("button", { name: /^log in$/i }));

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith({
        to: "/checkout/success",
        search: { kind: "founder", cadence: "monthly", session_id: "cs_1" },
      });
    });
  });

  it("hands the validated returnTo string to the OAuth callbackURL", () => {
    render(<LoginForm returnTo="/checkout/success?kind=founder&session_id=cs_1" />);

    expect(lastCallbackURL()).toBe("/checkout/success?kind=founder&session_id=cs_1");
  });

  it("falls back to /feed for an unsafe returnTo", () => {
    render(<LoginForm returnTo="//evil.com" />);

    expect(lastCallbackURL()).toBe("/feed");
  });

  it("validates email format", async () => {
    const user = userEvent.setup();
    render(<LoginForm />);

    await user.type(screen.getByLabelText("Email"), "not-an-email");
    await user.type(screen.getByLabelText("Password"), "password1");
    await user.click(screen.getByRole("button", { name: /log in/i }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Please enter a valid email address",
    );
  });

  it("requires password", async () => {
    const user = userEvent.setup();
    render(<LoginForm />);

    await user.type(screen.getByLabelText("Email"), "user@example.com");
    await user.click(screen.getByRole("button", { name: /log in/i }));

    expect(screen.getByRole("alert")).toHaveTextContent("Password is required");
  });

  it("calls signIn.email on valid submit", async () => {
    const user = userEvent.setup();
    mockSignInEmail.mockResolvedValue({ data: {}, error: null });
    render(<LoginForm />);

    await user.type(screen.getByLabelText("Email"), "user@example.com");
    await user.type(screen.getByLabelText("Password"), "password123");
    await user.click(screen.getByRole("button", { name: /log in/i }));

    await waitFor(() => {
      expect(mockSignInEmail).toHaveBeenCalledWith({
        email: "user@example.com",
        password: "password123",
      });
    });
    expect(mockNavigate).toHaveBeenCalledWith({ to: "/feed" });
  });

  it("shows server error on failed login", async () => {
    const user = userEvent.setup();
    mockSignInEmail.mockResolvedValue({
      data: null,
      error: { message: "Invalid email or password" },
    });
    render(<LoginForm />);

    await user.type(screen.getByLabelText("Email"), "user@example.com");
    await user.type(screen.getByLabelText("Password"), "password123");
    await user.click(screen.getByRole("button", { name: /log in/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Invalid email or password",
      );
    });
  });

  it("disables submit button while submitting", async () => {
    const user = userEvent.setup();
    mockSignInEmail.mockReturnValue(new Promise(() => {}));
    render(<LoginForm />);

    await user.type(screen.getByLabelText("Email"), "user@example.com");
    await user.type(screen.getByLabelText("Password"), "password123");
    await user.click(screen.getByRole("button", { name: /log in/i }));

    await waitFor(() => {
      const button = screen.getByRole("button", { name: /logging in/i });
      expect(button).toBeDisabled();
    });
  });

  it("redirects to OIDC authorize URL on successful login", async () => {
    const user = userEvent.setup();
    const oidcUrl = "/api/auth/oauth2/authorize?client_id=seafile&redirect_uri=http://localhost/callback";
    mockSignInEmail.mockResolvedValue({ data: {}, error: null });
    render(<LoginForm oidcAuthorizeUrl={oidcUrl} />);

    await user.type(screen.getByLabelText("Email"), "user@example.com");
    await user.type(screen.getByLabelText("Password"), "password123");
    await user.click(screen.getByRole("button", { name: /log in/i }));

    await waitFor(() => {
      expect(mockNavigateExternal).toHaveBeenCalledWith(oidcUrl);
    });
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it("renders forgot password link", () => {
    render(<LoginForm />);

    const link = screen.getByRole("link", { name: /forgot password/i });
    expect(link).toHaveAttribute("href", "/forgot-password");
  });

  it("redirects to OIDC authorize URL when sign-in throws (after-hook 302)", async () => {
    const user = userEvent.setup();
    const oidcUrl = "/api/auth/oauth2/authorize?client_id=seafile&redirect_uri=http://localhost/callback";
    mockSignInEmail.mockRejectedValue(new Error("fetch failed"));
    render(<LoginForm oidcAuthorizeUrl={oidcUrl} />);

    await user.type(screen.getByLabelText("Email"), "user@example.com");
    await user.type(screen.getByLabelText("Password"), "password123");
    await user.click(screen.getByRole("button", { name: /log in/i }));

    await waitFor(() => {
      expect(mockNavigateExternal).toHaveBeenCalledWith(oidcUrl);
    });
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("RegisterForm", () => {
  it("requires name", async () => {
    const user = userEvent.setup();
    render(<RegisterForm />);

    await user.type(screen.getByLabelText("Email"), "jane@example.com");
    await user.type(screen.getByLabelText("Password"), "password123");
    await user.click(screen.getByRole("button", { name: /create account/i }));

    expect(screen.getByRole("alert")).toHaveTextContent("Name is required");
  });

  it("validates email format", async () => {
    const user = userEvent.setup();
    render(<RegisterForm />);

    await user.type(screen.getByLabelText("Name"), "Jane Doe");
    await user.type(screen.getByLabelText("Email"), "bad-email");
    await user.type(screen.getByLabelText("Password"), "password123");
    await user.click(screen.getByRole("button", { name: /create account/i }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Please enter a valid email address",
    );
  });

  it("enforces minimum password length", async () => {
    const user = userEvent.setup();
    render(<RegisterForm />);

    await user.type(screen.getByLabelText("Name"), "Jane Doe");
    await user.type(screen.getByLabelText("Email"), "jane@example.com");
    await user.type(screen.getByLabelText("Password"), "shor");
    await user.click(screen.getByRole("button", { name: /create account/i }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Password must be at least 8 characters",
    );
  });

  it("calls signUp.email on valid submit and lands on /feed by default", async () => {
    const user = userEvent.setup();
    mockSignUpEmail.mockResolvedValue({ data: {}, error: null });
    render(<RegisterForm />);

    await fillRegisterForm(user);

    await waitFor(() => {
      expect(mockSignUpEmail).toHaveBeenCalledWith({
        name: "Jane Doe",
        email: "jane@example.com",
        password: "password123",
      });
    });
    expect(mockNavigate).toHaveBeenCalledWith({ to: "/feed" });
  });

  it("returns a new account to the returnTo path (Flow 1: /pricing)", async () => {
    const user = userEvent.setup();
    mockSignUpEmail.mockResolvedValue({ data: {}, error: null });

    render(<RegisterForm returnTo="/pricing" />);
    await fillRegisterForm(user);

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith({ to: "/pricing" });
    });
  });

  it("keeps a returnTo query string after an email signup", async () => {
    const user = userEvent.setup();
    mockSignUpEmail.mockResolvedValue({ data: {}, error: null });

    render(<RegisterForm returnTo="/checkout/success?kind=founder&session_id=cs_2" />);
    await fillRegisterForm(user);

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith({
        to: "/checkout/success",
        search: { kind: "founder", session_id: "cs_2" },
      });
    });
  });

  it("hands the validated returnTo string to the OAuth callbackURL", () => {
    render(<RegisterForm returnTo="/pricing" />);

    expect(lastCallbackURL()).toBe("/pricing");
  });

  it("falls back to /feed for an unsafe OAuth callbackURL", () => {
    render(<RegisterForm returnTo="javascript:alert(1)" />);

    expect(lastCallbackURL()).toBe("/feed");
  });

  it("shows server error on duplicate email", async () => {
    const user = userEvent.setup();
    mockSignUpEmail.mockResolvedValue({
      data: null,
      error: { message: "Email already in use" },
    });
    render(<RegisterForm />);

    await user.type(screen.getByLabelText("Name"), "Jane Doe");
    await user.type(screen.getByLabelText("Email"), "jane@example.com");
    await user.type(screen.getByLabelText("Password"), "password123");
    await user.click(screen.getByRole("button", { name: /create account/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Email already in use",
      );
    });
  });

  it("disables submit button while submitting", async () => {
    const user = userEvent.setup();
    mockSignUpEmail.mockReturnValue(new Promise(() => {}));
    render(<RegisterForm />);

    await user.type(screen.getByLabelText("Name"), "Jane Doe");
    await user.type(screen.getByLabelText("Email"), "jane@example.com");
    await user.type(screen.getByLabelText("Password"), "password123");
    await user.click(screen.getByRole("button", { name: /create account/i }));

    await waitFor(() => {
      const button = screen.getByRole("button", { name: /creating account/i });
      expect(button).toBeDisabled();
    });
  });
});
