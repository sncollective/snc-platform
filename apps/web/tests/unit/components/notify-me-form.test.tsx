import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { CONSENT_TEXT_REGISTRY, CURRENT_NOTIFY_CONSENT_TEXT_VERSION } from "@snc/shared";

// ── Hoisted Mocks ──

const {
  mockUseSession,
  mockSendVerificationOtp,
  mockSignInEmailOtp,
  mockApiMutate,
} = vi.hoisted(() => ({
  mockUseSession: vi.fn(),
  mockSendVerificationOtp: vi.fn(),
  mockSignInEmailOtp: vi.fn(),
  mockApiMutate: vi.fn(),
}));

vi.mock("../../../src/lib/auth.js", () => ({ useSession: mockUseSession }));
vi.mock("../../../src/lib/auth-client.js", () => ({
  authClient: {
    emailOtp: { sendVerificationOtp: mockSendVerificationOtp },
    signIn: { emailOtp: mockSignInEmailOtp },
  },
}));
vi.mock("../../../src/lib/fetch-utils.js", () => ({ apiMutate: mockApiMutate }));

import { NotifyMeForm } from "../../../src/components/live/notify-me-form.js";

beforeEach(() => {
  vi.clearAllMocks();
  mockUseSession.mockReturnValue({ data: null });
  mockSendVerificationOtp.mockResolvedValue({ error: null });
  mockSignInEmailOtp.mockResolvedValue({ error: null });
  mockApiMutate.mockResolvedValue({ ok: true });
});

const renderForm = () =>
  render(<NotifyMeForm channelId="ch-1" channelName="S/NC TV" />);

describe("NotifyMeForm", () => {
  it("logged-in: one-click subscribe displays exact consent copy, calls the API, and confirms", async () => {
    mockUseSession.mockReturnValue({ data: { user: { id: "u1" } } });
    renderForm();

    const expectedCopy = CONSENT_TEXT_REGISTRY[CURRENT_NOTIFY_CONSENT_TEXT_VERSION].text;
    const button = screen.getByRole("button", { name: /Notify me when S\/NC TV is live/ });
    expect(button).toHaveAccessibleDescription(expectedCopy);
    expect(screen.getByText(expectedCopy)).toBeInTheDocument();

    await userEvent.click(button);

    await waitFor(() =>
      expect(mockApiMutate).toHaveBeenCalledWith(
        "/api/notify-when-live",
        {
          body: {
            channelId: "ch-1",
            consent: true,
            consentTextVersion: CURRENT_NOTIFY_CONSENT_TEXT_VERSION,
          },
        },
      ),
    );
    expect(screen.getByText(/we'll email you/)).toBeInTheDocument();
  });

  it("anonymous: requires consent before submitting", async () => {
    renderForm();
    const submit = screen.getByRole("button", { name: "Notify me" });
    expect(submit).toBeDisabled();
    expect(screen.getByRole("checkbox")).toHaveAccessibleName(
      CONSENT_TEXT_REGISTRY[CURRENT_NOTIFY_CONSENT_TEXT_VERSION].text,
    );

    await userEvent.type(screen.getByLabelText(/Notify me when S\/NC TV is live/), "x@y.com");
    expect(submit).toBeDisabled(); // still — no consent

    await userEvent.click(screen.getByRole("checkbox"));
    expect(submit).toBeEnabled();
  });

  it("anonymous: sending the email advances to the OTP step", async () => {
    renderForm();
    await userEvent.type(screen.getByLabelText(/Notify me when S\/NC TV is live/), "x@y.com");
    await userEvent.click(screen.getByRole("checkbox"));
    await userEvent.click(screen.getByRole("button", { name: "Notify me" }));

    await waitFor(() =>
      expect(mockSendVerificationOtp).toHaveBeenCalledWith({
        email: "x@y.com",
        type: "sign-in",
      }),
    );
    expect(screen.getByLabelText(/Enter the code/)).toBeInTheDocument();
  });

  it("explains the password-and-authenticator path when MFA disables email OTP sending", async () => {
    mockSendVerificationOtp.mockResolvedValue({
      error: { code: "MFA_EMAIL_OTP_DISABLED", message: "Use another sign-in method" },
    });
    renderForm();
    await userEvent.type(screen.getByLabelText(/Notify me when S\/NC TV is live/), "x@y.com");
    await userEvent.click(screen.getByRole("checkbox"));
    await userEvent.click(screen.getByRole("button", { name: "Notify me" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Two-factor authentication is enabled on this account. Sign in with your password and authenticator app.",
    );
    expect(screen.queryByLabelText(/Enter the code/)).not.toBeInTheDocument();
  });

  it("shows the same actionable MFA message if OTP verification is refused", async () => {
    mockSignInEmailOtp.mockResolvedValue({
      error: { code: "MFA_EMAIL_OTP_DISABLED", message: "Use another sign-in method" },
    });
    renderForm();
    await userEvent.type(screen.getByLabelText(/Notify me when S\/NC TV is live/), "x@y.com");
    await userEvent.click(screen.getByRole("checkbox"));
    await userEvent.click(screen.getByRole("button", { name: "Notify me" }));
    await userEvent.type(await screen.findByLabelText(/Enter the code/), "123456");
    await userEvent.click(screen.getByRole("button", { name: "Confirm" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Two-factor authentication is enabled on this account. Sign in with your password and authenticator app.",
    );
    expect(mockApiMutate).not.toHaveBeenCalled();
  });

  it("anonymous: verifying the OTP signs in and subscribes", async () => {
    renderForm();
    await userEvent.type(screen.getByLabelText(/Notify me when S\/NC TV is live/), "x@y.com");
    await userEvent.click(screen.getByRole("checkbox"));
    await userEvent.click(screen.getByRole("button", { name: "Notify me" }));

    await userEvent.type(await screen.findByLabelText(/Enter the code/), "123456");
    await userEvent.click(screen.getByRole("button", { name: "Confirm" }));

    await waitFor(() => expect(mockSignInEmailOtp).toHaveBeenCalled());
    await waitFor(() =>
      expect(mockApiMutate).toHaveBeenCalledWith("/api/notify-when-live", {
        body: {
          channelId: "ch-1",
          consent: true,
          consentTextVersion: CURRENT_NOTIFY_CONSENT_TEXT_VERSION,
        },
      }),
    );
    expect(screen.getByText(/we'll email you/)).toBeInTheDocument();
  });
});
