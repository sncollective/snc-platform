import { afterEach, describe, expect, it, vi } from "vitest";

import { TEST_CONFIG } from "../helpers/test-constants.js";

// ── Captured Auth Config ──

type EmailOtpOptions = {
  readonly expiresIn?: number;
  readonly storeOTP?: "plain" | "hashed" | "encrypted";
};

type TwoFactorOptions = {
  readonly issuer: string;
  readonly skipVerificationOnEnable: boolean;
  readonly allowPasswordless: boolean;
  readonly totpOptions: { readonly digits: number; readonly period: number };
  readonly backupCodeOptions: {
    readonly amount: number;
    readonly length: number;
    readonly storeBackupCodes: string;
  };
  readonly twoFactorCookieMaxAge: number;
  readonly trustDeviceMaxAge: number;
  readonly accountLockout: {
    readonly enabled: boolean;
    readonly maxFailedAttempts: number;
    readonly durationSeconds: number;
  };
};

type AuthOptions = {
  plugins: Array<{ readonly id: string }>;
  emailAndPassword: {
    enabled: boolean;
    requireEmailVerification: boolean;
    minPasswordLength: number;
    maxPasswordLength: number;
  };
  session: {
    expiresIn: number;
    updateAge: number;
  };
  emailVerification: {
    sendOnSignUp?: boolean;
    autoSignInAfterVerification?: boolean;
    sendVerificationEmail?: (args: {
      user: { email: string };
      url: string;
    }) => Promise<void>;
  };
};

const mockSendEmail = vi.fn();
const mockBetterAuth = vi.fn((options: AuthOptions) => ({ options }));
const mockEmailOTP = vi.fn((options: EmailOtpOptions) => ({ id: "email-otp", options }));
const mockTwoFactor = vi.fn((options: TwoFactorOptions) => ({ id: "two-factor", options }));

/**
 * Load the auth module with Better Auth mocked, so the options it was configured
 * with can be inspected without a database or a mail relay.
 */
const setupAuthModule = async (): Promise<AuthOptions> => {
  vi.doMock("better-auth", () => ({ betterAuth: mockBetterAuth }));
  vi.doMock("better-auth/adapters/drizzle", () => ({
    drizzleAdapter: vi.fn(() => ({ adapter: "drizzle" })),
  }));
  vi.doMock("better-auth/plugins/jwt", () => ({
    jwt: vi.fn(() => ({ id: "jwt" })),
  }));
  vi.doMock("better-auth/plugins/two-factor", () => ({ twoFactor: mockTwoFactor }));
  vi.doMock("@better-auth/oauth-provider", () => ({
    oauthProvider: vi.fn(() => ({ id: "oauth-provider" })),
  }));
  vi.doMock("better-auth/plugins/email-otp", () => ({
    emailOTP: mockEmailOTP,
  }));
  vi.doMock("../../src/db/connection.js", () => ({ db: {} }));
  vi.doMock("../../src/config.js", () => ({
    config: TEST_CONFIG,
    parseOrigins: (raw: string) =>
      raw
        .split(",")
        .map((origin) => origin.trim())
        .filter(Boolean),
  }));
  vi.doMock("../../src/email/send.js", () => ({
    sendEmail: mockSendEmail,
    isEmailConfigured: vi.fn().mockReturnValue(true),
  }));
  vi.doMock("../../src/logging/logger.js", () => ({
    rootLogger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
  }));
  vi.doMock("../../src/auth/user-roles.js", () => ({
    getUserRoles: vi.fn().mockResolvedValue([]),
  }));

  await import("../../src/auth/auth.js");

  const options = mockBetterAuth.mock.calls[0]?.[0];
  if (!options) throw new Error("Better Auth was not configured");
  return options;
};

afterEach(() => {
  vi.resetModules();
});

// ── Tests ──

describe("authentication policy bounds", () => {
  it("sets explicit password length and session lifetime bounds", async () => {
    const authOptions = await setupAuthModule();

    expect(authOptions.emailAndPassword.minPasswordLength).toBe(8);
    expect(authOptions.emailAndPassword.maxPasswordLength).toBe(128);
    expect(authOptions.session.expiresIn).toBe(60 * 60 * 24 * 7);
    expect(authOptions.session.updateAge).toBe(60 * 60 * 24);
  });
});

describe("two-factor authentication configuration", () => {
  it("uses verified TOTP enrollment, encrypted backup codes, and bounded challenges", async () => {
    const authOptions = await setupAuthModule();

    expect(authOptions.plugins.map((plugin) => plugin.id)).toEqual([
      "jwt",
      "two-factor",
      "oauth-provider",
      "email-otp",
      "two-factor-guard",
      "hibp-password-guard",
      "security-audit",
    ]);
    expect(mockTwoFactor).toHaveBeenCalledWith({
      issuer: "Signal to Noise Collective",
      skipVerificationOnEnable: false,
      allowPasswordless: false,
      totpOptions: { digits: 6, period: 30 },
      backupCodeOptions: { amount: 10, length: 10, storeBackupCodes: "encrypted" },
      twoFactorCookieMaxAge: 600,
      trustDeviceMaxAge: 60 * 60 * 24 * 30,
      accountLockout: { enabled: true, maxFailedAttempts: 10, durationSeconds: 900 },
    });
  });
});

describe("email OTP configuration", () => {
  it("stores hashed codes for the ten minutes promised by the email copy", async () => {
    await setupAuthModule();

    expect(mockEmailOTP).toHaveBeenCalledWith(
      expect.objectContaining({ expiresIn: 600, storeOTP: "hashed" }),
    );
  });
});

describe("email verification configuration", () => {
  it("keeps credential sign-in open to unverified users on the setting sign-in reads", async () => {
    const authOptions = await setupAuthModule();

    // The credential sign-in route reads emailAndPassword.requireEmailVerification.
    expect(authOptions.emailAndPassword.enabled).toBe(true);
    expect(authOptions.emailAndPassword.requireEmailVerification).toBe(false);
  });

  it("leaves the ineffective emailVerification.requireEmailVerification property out", async () => {
    const authOptions = await setupAuthModule();

    // Nothing in the installed Better Auth reads that key; leaving it here would
    // only suggest the gate is configured where it has no effect.
    expect(Object.hasOwn(authOptions.emailVerification, "requireEmailVerification")).toBe(false);
  });

  it("sends the verification email on sign-up and signs in after verifying", async () => {
    const authOptions = await setupAuthModule();

    expect(authOptions.emailVerification.sendOnSignUp).toBe(true);
    expect(authOptions.emailVerification.autoSignInAfterVerification).toBe(true);
  });

  it("keeps verification-email sending configured", async () => {
    const authOptions = await setupAuthModule();
    mockSendEmail.mockResolvedValue(undefined);
    const send = authOptions.emailVerification.sendVerificationEmail;
    if (!send) throw new Error("sendVerificationEmail is not configured");

    await send({
      user: { email: "listener@example.com" },
      url: "http://localhost:3080/api/auth/verify-email?token=abc123",
    });

    expect(mockSendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "listener@example.com",
        subject: expect.stringContaining("Verify"),
      }),
    );
    // Transactional: a verification link never opts in to the List-Unsubscribe headers.
    expect(mockSendEmail.mock.calls[0]![0]).not.toHaveProperty("unsubscribeUrl");
  });
});
