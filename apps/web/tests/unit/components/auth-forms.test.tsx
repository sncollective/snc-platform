import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { createRouterMock } from "../../helpers/router-mock.js";

// ── Hoisted Mocks ──

const {
  mockRouter,
  mockSignInEmail,
  mockSignUpEmail,
  mockNavigateExternal,
  mockSocialProps,
  mockVerifyTotp,
  mockVerifyBackupCode,
} = vi.hoisted(() => ({
    // One router instance for the whole test, as `useRouter()` returns in the app.
    mockRouter: { invalidate: vi.fn() },
    mockSignInEmail: vi.fn(),
    mockSignUpEmail: vi.fn(),
    mockNavigateExternal: vi.fn(),
    mockSocialProps: vi.fn(),
    mockVerifyTotp: vi.fn(),
    mockVerifyBackupCode: vi.fn(),
  }));
const mockInvalidate = mockRouter.invalidate;

// After a successful sign-in the forms hand over to the route guard through `router.invalidate()`.
vi.mock("@tanstack/react-router", () => createRouterMock({ useRouter: () => mockRouter }));

vi.mock("../../../src/lib/auth-client.js", () => ({
  authClient: {
    signIn: { email: mockSignInEmail },
    signUp: { email: mockSignUpEmail },
    signOut: vi.fn(),
    twoFactor: {
      verifyTotp: mockVerifyTotp,
      verifyBackupCode: mockVerifyBackupCode,
    },
  },
}));

vi.mock("../../../src/lib/url.js", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return { ...actual, navigateExternal: mockNavigateExternal };
});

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
  mockInvalidate.mockReset();
  mockNavigateExternal.mockReset();
  mockSocialProps.mockReset();
  mockVerifyTotp.mockReset().mockResolvedValue({ data: { user: { id: "user-1" } }, error: null });
  mockVerifyBackupCode.mockReset().mockResolvedValue({ data: { user: { id: "user-1" } }, error: null });
  window.history.replaceState(null, "", "/");
});

/** Fill the credential fields without confirming eligibility or submitting. */
const fillRegisterFields = async (user: ReturnType<typeof userEvent.setup>): Promise<void> => {
  await user.type(screen.getByLabelText("Name"), "Jane Doe");
  await user.type(screen.getByLabelText("Email"), "jane@example.com");
  await user.type(screen.getByLabelText("Password"), "password123");
};

const confirmEligibility = async (user: ReturnType<typeof userEvent.setup>): Promise<void> => {
  await user.click(screen.getByRole("checkbox", { name: /I confirm I am at least 18 years old/ }));
};

/** Put an OIDC authorize request on the browser URL, as the provider's redirect to /login would. */
const setOidcLoginUrl = (): string => {
  window.history.replaceState(null, "", "/login?client_id=seafile&redirect_uri=http://localhost/callback");
  // Only the known authorize parameters are forwarded, re-encoded.
  return "/api/auth/oauth2/authorize?client_id=seafile&redirect_uri=http%3A%2F%2Flocalhost%2Fcallback";
};

// ── Shared completion helper ──

const fillRegisterForm = async (user: ReturnType<typeof userEvent.setup>): Promise<void> => {
  await fillRegisterFields(user);
  await confirmEligibility(user);
  await user.click(screen.getByRole("button", { name: /create account/i }));
};

const lastCallbackURL = (): string | undefined =>
  mockSocialProps.mock.calls.at(-1)?.[0]?.callbackURL as string | undefined;

// ── Tests ──

describe("LoginForm", () => {
  it("hands a successful login to the route guard by re-running it, exactly once", async () => {
    const user = userEvent.setup();
    mockSignInEmail.mockResolvedValue({ data: {}, error: null });

    render(<LoginForm returnTo="/pricing" />);
    await user.type(screen.getByLabelText("Email"), "jane@example.com");
    await user.type(screen.getByLabelText("Password"), "password123");
    await user.click(screen.getByRole("button", { name: /^log in$/i }));

    // The guard reads returnTo from the URL and sends the signed-in visitor there; it also refreshes
    // the shell's server-rendered auth state.
    await waitFor(() => {
      expect(mockInvalidate).toHaveBeenCalledTimes(1);
    });
    expect(mockNavigateExternal).not.toHaveBeenCalled();
  });

  it("does not re-run the guard when the server refuses the credentials", async () => {
    const user = userEvent.setup();
    mockSignInEmail.mockResolvedValue({ data: null, error: { message: "Invalid email or password" } });

    render(<LoginForm />);
    await user.type(screen.getByLabelText("Email"), "jane@example.com");
    await user.type(screen.getByLabelText("Password"), "wrong");
    await user.click(screen.getByRole("button", { name: /^log in$/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Invalid email or password");
    });
    expect(mockInvalidate).not.toHaveBeenCalled();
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
    await waitFor(() => expect(mockInvalidate).toHaveBeenCalledTimes(1));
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

  it("redirects to the OIDC authorize URL read from the browser URL on a successful login", async () => {
    const user = userEvent.setup();
    const oidcUrl = setOidcLoginUrl();
    mockSignInEmail.mockResolvedValue({ data: {}, error: null });
    render(<LoginForm />);

    await user.type(screen.getByLabelText("Email"), "user@example.com");
    await user.type(screen.getByLabelText("Password"), "password123");
    await user.click(screen.getByRole("button", { name: /log in/i }));

    await waitFor(() => {
      expect(mockNavigateExternal).toHaveBeenCalledWith(oidcUrl);
    });
    expect(mockInvalidate).not.toHaveBeenCalled();
  });

  it("renders forgot password link", () => {
    render(<LoginForm />);

    const link = screen.getByRole("link", { name: /forgot password/i });
    expect(link).toHaveAttribute("href", "/forgot-password");
  });

  it("transitions to an inline TOTP challenge and trusts the device only when opted in", async () => {
    const user = userEvent.setup();
    mockSignInEmail.mockResolvedValue({
      data: { twoFactorRedirect: true, twoFactorMethods: ["totp"] },
      error: null,
    });
    render(<LoginForm returnTo="/admin" />);

    await user.type(screen.getByLabelText("Email"), "jane@example.com");
    await user.type(screen.getByLabelText("Password"), "password123");
    await user.click(screen.getByRole("button", { name: /^log in$/i }));

    const code = await screen.findByLabelText("Authenticator code");
    const trust = screen.getByRole("checkbox", { name: /Trust this device for 30 days/ });
    expect(trust).not.toBeChecked();
    expect(mockNavigateExternal).not.toHaveBeenCalled();
    expect(mockInvalidate).not.toHaveBeenCalled();

    fireEvent.change(code, { target: { value: " 123456 " } });
    await user.click(trust);
    await user.click(screen.getByRole("button", { name: "Verify and log in" }));

    await waitFor(() => expect(mockVerifyTotp).toHaveBeenCalledExactlyOnceWith({
      code: "123456",
      trustDevice: true,
    }));
    expect(mockInvalidate).toHaveBeenCalledTimes(1);
  });

  it("switches to a single-use backup code and preserves the OIDC continuation", async () => {
    const user = userEvent.setup();
    const oidcUrl = setOidcLoginUrl();
    mockSignInEmail.mockResolvedValue({ data: { twoFactorRedirect: true }, error: null });
    render(<LoginForm />);

    await user.type(screen.getByLabelText("Email"), "jane@example.com");
    await user.type(screen.getByLabelText("Password"), "password123");
    await user.click(screen.getByRole("button", { name: /^log in$/i }));
    await user.click(await screen.findByRole("button", { name: "Use a backup code instead" }));
    fireEvent.change(screen.getByLabelText("Backup recovery code"), {
      target: { value: " test-code-00 " },
    });
    await user.click(screen.getByRole("button", { name: "Verify and log in" }));

    await waitFor(() => expect(mockVerifyBackupCode).toHaveBeenCalledExactlyOnceWith({
      code: "test-code-00",
      trustDevice: false,
    }));
    expect(mockNavigateExternal).toHaveBeenCalledExactlyOnceWith(oidcUrl);
    expect(mockInvalidate).not.toHaveBeenCalled();
  });

  it("shows invalid-code and lockout feedback in an accessible alert", async () => {
    const user = userEvent.setup();
    mockSignInEmail.mockResolvedValue({ data: { twoFactorRedirect: true }, error: null });
    mockVerifyTotp.mockResolvedValue({
      data: null,
      error: { message: "Account temporarily locked. Try again in 15 minutes." },
    });
    render(<LoginForm />);

    await user.type(screen.getByLabelText("Email"), "jane@example.com");
    await user.type(screen.getByLabelText("Password"), "password123");
    await user.click(screen.getByRole("button", { name: /^log in$/i }));
    await user.type(await screen.findByLabelText("Authenticator code"), "123456");
    await user.click(screen.getByRole("button", { name: "Verify and log in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Account temporarily locked. Try again in 15 minutes.",
    );
    expect(mockInvalidate).not.toHaveBeenCalled();
  });

  it("returns from the inline challenge to the preserved credential form", async () => {
    const user = userEvent.setup();
    mockSignInEmail.mockResolvedValue({ data: { twoFactorRedirect: true }, error: null });
    render(<LoginForm />);

    await user.type(screen.getByLabelText("Email"), "jane@example.com");
    await user.type(screen.getByLabelText("Password"), "password123");
    await user.click(screen.getByRole("button", { name: /^log in$/i }));
    await user.click(await screen.findByRole("button", { name: "Back to log in" }));

    expect(screen.getByLabelText("Email")).toHaveValue("jane@example.com");
    expect(screen.getByLabelText("Password")).toHaveValue("password123");
    expect(screen.queryByLabelText("Authenticator code")).not.toBeInTheDocument();
  });

  it("redirects to OIDC authorize URL when sign-in throws (after-hook 302)", async () => {
    const user = userEvent.setup();
    const oidcUrl = setOidcLoginUrl();
    mockSignInEmail.mockRejectedValue(new Error("fetch failed"));
    render(<LoginForm />);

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
    await confirmEligibility(user);
    await user.click(screen.getByRole("button", { name: /create account/i }));

    expect(screen.getByRole("alert")).toHaveTextContent("Name is required");
  });

  it("validates email format", async () => {
    const user = userEvent.setup();
    render(<RegisterForm />);

    await user.type(screen.getByLabelText("Name"), "Jane Doe");
    await user.type(screen.getByLabelText("Email"), "bad-email");
    await user.type(screen.getByLabelText("Password"), "password123");
    await confirmEligibility(user);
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
    await confirmEligibility(user);
    await user.click(screen.getByRole("button", { name: /create account/i }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Password must be at least 8 characters",
    );
  });

  it("requires an explicit, unchecked-by-default age and Terms confirmation before calling the API", async () => {
    const user = userEvent.setup();
    render(<RegisterForm />);

    const checkbox = screen.getByRole("checkbox", { name: /I confirm I am at least 18 years old/ });
    expect(checkbox).not.toBeChecked();
    expect(screen.getByRole("link", { name: "Terms of Service" })).toHaveAttribute("href", "/terms");
    expect(screen.getByRole("link", { name: "Privacy Policy" })).toHaveAttribute("href", "/privacy");

    await fillRegisterFields(user);
    await user.click(screen.getByRole("button", { name: /create account/i }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Confirm that you are at least 18 years old and agree to the Terms of Service.",
    );
    expect(mockSignUpEmail).not.toHaveBeenCalled();
    expect(mockInvalidate).not.toHaveBeenCalled();
  });

  it("calls signUp.email on valid submit and hands over to the route guard, which lands on returnTo", async () => {
    const user = userEvent.setup();
    mockSignUpEmail.mockResolvedValue({ data: {}, error: null });
    render(<RegisterForm returnTo="/pricing" />);

    await fillRegisterForm(user);

    await waitFor(() => {
      expect(mockSignUpEmail).toHaveBeenCalledWith({
        name: "Jane Doe",
        email: "jane@example.com",
        password: "password123",
        ageEligibilityConfirmed: true,
      });
    });
    // The guard then sends the new account to returnTo (/feed by default) and refreshes the shell.
    await waitFor(() => expect(mockInvalidate).toHaveBeenCalledTimes(1));
    expect(mockNavigateExternal).not.toHaveBeenCalled();
  });

  it("does not re-run the guard when the server refuses the sign-up", async () => {
    const user = userEvent.setup();
    mockSignUpEmail.mockResolvedValue({ data: null, error: { message: "Email already in use" } });

    render(<RegisterForm />);
    await fillRegisterForm(user);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Email already in use");
    });
    expect(mockInvalidate).not.toHaveBeenCalled();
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
    await confirmEligibility(user);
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
    await confirmEligibility(user);
    await user.click(screen.getByRole("button", { name: /create account/i }));

    await waitFor(() => {
      const button = screen.getByRole("button", { name: /creating account/i });
      expect(button).toBeDisabled();
    });
  });
});
