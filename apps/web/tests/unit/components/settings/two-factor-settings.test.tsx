import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { createRouterMock } from "../../../helpers/router-mock.js";

const {
  mockEnable,
  mockVerifyTotp,
  mockGenerateBackupCodes,
  mockDisable,
  mockApiGet,
  mockInvalidate,
  mockToDataURL,
} = vi.hoisted(() => ({
  mockEnable: vi.fn(),
  mockVerifyTotp: vi.fn(),
  mockGenerateBackupCodes: vi.fn(),
  mockDisable: vi.fn(),
  mockApiGet: vi.fn(),
  mockInvalidate: vi.fn(),
  mockToDataURL: vi.fn(),
}));

vi.mock("@tanstack/react-router", () =>
  createRouterMock({ useRouter: () => ({ invalidate: mockInvalidate }) }),
);
vi.mock("qrcode", () => ({ default: { toDataURL: mockToDataURL } }));
vi.mock("../../../../src/lib/fetch-utils.js", () => ({ apiGet: mockApiGet }));
vi.mock("../../../../src/lib/auth-client.js", () => ({
  authClient: {
    twoFactor: {
      enable: mockEnable,
      verifyTotp: mockVerifyTotp,
      generateBackupCodes: mockGenerateBackupCodes,
      disable: mockDisable,
    },
  },
}));

import { TwoFactorSettings } from "../../../../src/components/settings/two-factor-settings.js";

const INITIAL_CODES = Array.from({ length: 10 }, (_, index) => `test-code-${index}`);
const ROTATED_CODES = Array.from({ length: 10 }, (_, index) => `rotated-code-${index}`);
const MANUAL_SECRET = "test-secret-".padEnd(32, "0");
const TOTP_URI = `otpauth://totp/Signal%20to%20Noise?secret=${MANUAL_SECRET}`;

beforeEach(() => {
  mockApiGet.mockResolvedValue({ hasPassword: true });
  mockEnable.mockResolvedValue({
    data: { method: "totp", totpURI: TOTP_URI, backupCodes: INITIAL_CODES },
    error: null,
  });
  mockVerifyTotp.mockResolvedValue({ data: { user: { twoFactorEnabled: true } }, error: null });
  mockGenerateBackupCodes.mockResolvedValue({ data: { backupCodes: ROTATED_CODES }, error: null });
  mockDisable.mockResolvedValue({ data: { status: true }, error: null });
  mockToDataURL.mockResolvedValue("data:image/png;base64,test");
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: vi.fn(() => "blob:test") });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: vi.fn() });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
});

afterEach(() => {
  vi.clearAllMocks();
});

async function renderOffAndBegin(): Promise<ReturnType<typeof userEvent.setup>> {
  const user = userEvent.setup();
  render(<TwoFactorSettings enabled={false} />);
  const password = await screen.findByLabelText("Confirm your current password to begin");
  await user.type(password, "test-password");
  await user.click(screen.getByRole("button", { name: "Set up two-factor authentication" }));
  await screen.findByText("Manual setup key");
  return user;
}

describe("TwoFactorSettings", () => {
  it("starts password-gated enrollment and renders a local QR plus copyable manual key", async () => {
    const user = await renderOffAndBegin();

    expect(mockEnable).toHaveBeenCalledExactlyOnceWith({ password: "test-password" });
    expect(mockToDataURL).toHaveBeenCalledWith(TOTP_URI, { width: 200, margin: 1 });
    const qr = await screen.findByRole("img", {
      name: "Authenticator app QR code for your S/NC account",
    });
    expect(qr).toHaveAttribute("width", "200");
    expect(qr).toHaveAttribute("height", "200");
    expect(qr).toHaveAttribute("decoding", "async");
    expect(screen.getByText(MANUAL_SECRET)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Copy setup key" }));
    await waitFor(async () => expect(await navigator.clipboard.readText()).toBe(MANUAL_SECRET));
  });

  it("requires a valid six-digit TOTP before revealing the ten one-time backup codes", async () => {
    const user = await renderOffAndBegin();

    await user.type(screen.getByLabelText("Enter 6-digit code from your app"), "abc");
    await user.click(screen.getByRole("button", { name: "Verify and enable" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Enter the 6-digit code");
    expect(mockVerifyTotp).not.toHaveBeenCalled();

    const input = screen.getByLabelText("Enter 6-digit code from your app");
    await user.clear(input);
    await user.type(input, "123456");
    await user.click(screen.getByRole("button", { name: "Verify and enable" }));

    expect(await screen.findByRole("list", { name: "One-time backup codes" })).toBeInTheDocument();
    expect(mockVerifyTotp).toHaveBeenCalledExactlyOnceWith({ code: "123456" });
    expect(screen.getAllByText(/^test-code-/)).toHaveLength(10);
    expect(screen.getByText("Shown once only.")).toBeInTheDocument();
  });

  it("copies and downloads backup codes, then requires explicit acknowledgment", async () => {
    const user = await renderOffAndBegin();
    await user.type(screen.getByLabelText("Enter 6-digit code from your app"), "123456");
    await user.click(screen.getByRole("button", { name: "Verify and enable" }));
    await screen.findByRole("list", { name: "One-time backup codes" });

    await user.click(screen.getByRole("button", { name: "Copy all codes" }));
    await waitFor(async () => {
      expect(await navigator.clipboard.readText()).toBe(INITIAL_CODES.join("\n"));
    });
    await user.click(screen.getByRole("button", { name: "Download .txt" }));
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:test");

    await user.click(screen.getByRole("button", { name: "I have saved my codes" }));
    expect(mockInvalidate).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("list", { name: "One-time backup codes" })).not.toBeInTheDocument();
  });

  it("supports password-gated regeneration and disable from the enabled state", async () => {
    const user = userEvent.setup();
    render(<TwoFactorSettings enabled />);
    const password = await screen.findByLabelText(
      "Current password (required to regenerate codes or disable)",
    );
    await user.type(password, "test-password");
    await user.click(screen.getByRole("button", { name: "Regenerate backup codes" }));

    expect(await screen.findByRole("list", { name: "One-time backup codes" })).toBeInTheDocument();
    expect(mockGenerateBackupCodes).toHaveBeenCalledExactlyOnceWith({ password: "test-password" });
    expect(screen.getAllByText(/^rotated-code-/)).toHaveLength(10);
    await user.click(screen.getByRole("button", { name: "I have saved my codes" }));

    await user.type(
      screen.getByLabelText("Current password (required to regenerate codes or disable)"),
      "test-password",
    );
    await user.click(screen.getByRole("button", { name: "Disable two-factor authentication" }));

    await waitFor(() => expect(mockDisable).toHaveBeenCalledExactlyOnceWith({ password: "test-password" }));
    expect(mockInvalidate).toHaveBeenCalledTimes(2);
  });

  it("guides OAuth-only users to set a password instead of offering enrollment", async () => {
    mockApiGet.mockResolvedValue({ hasPassword: false });

    render(<TwoFactorSettings enabled={false} />);

    expect(await screen.findByText(/currently signs in without a local password/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Set up two-factor authentication" })).not.toBeInTheDocument();
    expect(mockEnable).not.toHaveBeenCalled();
  });
});
