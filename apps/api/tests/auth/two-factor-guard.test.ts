import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockLimit,
  mockWhere,
  mockFrom,
  mockSelect,
  mockDeleteSessionCookie,
  mockDeleteSession,
  mockSetNewSession,
  mockGetSignedCookie,
  mockLogWarn,
} = vi.hoisted(() => ({
  mockLimit: vi.fn(),
  mockWhere: vi.fn(),
  mockFrom: vi.fn(),
  mockSelect: vi.fn(),
  mockDeleteSessionCookie: vi.fn(),
  mockDeleteSession: vi.fn(),
  mockSetNewSession: vi.fn(),
  mockGetSignedCookie: vi.fn(),
  mockLogWarn: vi.fn(),
}));

vi.mock("better-auth/api", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return { ...actual, createAuthMiddleware: (handler: unknown) => handler };
});
vi.mock("better-auth/cookies", () => ({ deleteSessionCookie: mockDeleteSessionCookie }));
vi.mock("../../src/db/connection.js", () => ({ db: { select: mockSelect } }));
vi.mock("../../src/logging/logger.js", () => ({
  rootLogger: { info: vi.fn(), warn: mockLogWarn, error: vi.fn(), debug: vi.fn() },
}));

import { APIError } from "better-auth/api";
import {
  blockEmailOtpForMfaUsers,
  stripFreshMfaSessionAfterEmailVerification,
} from "../../src/auth/two-factor-guard.js";

beforeEach(() => {
  mockSelect.mockReturnValue({ from: mockFrom });
  mockFrom.mockReturnValue({ where: mockWhere });
  mockWhere.mockReturnValue({ limit: mockLimit });
  mockLimit.mockResolvedValue([]);
  mockDeleteSession.mockResolvedValue(null);
  mockGetSignedCookie.mockResolvedValue(null);
});

afterEach(() => {
  vi.clearAllMocks();
});

const emailOtpContext = (path: string, body: unknown) => ({ path, body });

describe("blockEmailOtpForMfaUsers", () => {
  it.each(["/sign-in/email-otp", "/email-otp/verify-email"])(
    "refuses %s for an MFA-enabled account without logging its email or code",
    async (path) => {
      mockLimit.mockResolvedValue([{ id: "user-123", twoFactorEnabled: true }]);

      await expect(
        blockEmailOtpForMfaUsers(
          emailOtpContext(path, { email: " Member@Example.com ", otp: "123456" }) as never,
        ),
      ).rejects.toMatchObject({
        status: "FORBIDDEN",
        body: {
          code: "MFA_EMAIL_OTP_DISABLED",
          message: "Two-factor authentication is enabled on this account. Sign in with your password and authenticator app.",
        },
      });

      expect(mockLogWarn).toHaveBeenCalledExactlyOnceWith(
        { event: "mfa_email_otp_blocked", userId: "user-123", path, method: "POST" },
        "Email OTP sign-in blocked for MFA-enabled account",
      );
      expect(JSON.stringify(mockLogWarn.mock.calls)).not.toContain("Member@Example.com");
      expect(JSON.stringify(mockLogWarn.mock.calls)).not.toContain("123456");
    },
  );

  it("passes through unknown and non-MFA accounts", async () => {
    await blockEmailOtpForMfaUsers(
      emailOtpContext("/sign-in/email-otp", { email: "unknown@example.com" }) as never,
    );
    mockLimit.mockResolvedValue([{ id: "user-123", twoFactorEnabled: false }]);
    await blockEmailOtpForMfaUsers(
      emailOtpContext("/sign-in/email-otp", { email: "member@example.com" }) as never,
    );

    expect(mockLogWarn).not.toHaveBeenCalled();
  });

  it("leaves malformed email bodies to Better Auth validation instead of throwing", async () => {
    for (const body of [null, {}, { email: null }, { email: 42 }, { email: "   " }]) {
      await blockEmailOtpForMfaUsers(
        emailOtpContext("/sign-in/email-otp", body) as never,
      );
    }

    expect(mockSelect).not.toHaveBeenCalled();
    expect(mockLogWarn).not.toHaveBeenCalled();
  });

  it("does not affect unrelated auth endpoints", async () => {
    await blockEmailOtpForMfaUsers(
      emailOtpContext("/sign-in/email", { email: "member@example.com" }) as never,
    );

    expect(mockSelect).not.toHaveBeenCalled();
  });

  it("throws Better Auth APIError instances", async () => {
    mockLimit.mockResolvedValue([{ id: "user-123", twoFactorEnabled: true }]);

    const failure = await blockEmailOtpForMfaUsers(
      emailOtpContext("/sign-in/email-otp", { email: "member@example.com" }) as never,
    ).catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(APIError);
  });
});

const verificationContext = (twoFactorEnabled = true) => ({
  path: "/verify-email",
  context: {
    newSession: {
      user: { id: "user-123", twoFactorEnabled },
      session: { token: "fresh-session-token" },
    },
    authCookies: { sessionToken: { name: "better-auth.session_token" } },
    secret: "test-secret",
    setNewSession: mockSetNewSession,
    internalAdapter: { deleteSession: mockDeleteSession },
  },
  getSignedCookie: mockGetSignedCookie,
});

describe("stripFreshMfaSessionAfterEmailVerification", () => {
  it("deletes a fresh auto-sign-in session for an unauthenticated MFA user", async () => {
    const ctx = verificationContext();

    await stripFreshMfaSessionAfterEmailVerification(ctx as never);

    expect(mockGetSignedCookie).toHaveBeenCalledWith("better-auth.session_token", "test-secret");
    expect(mockDeleteSessionCookie).toHaveBeenCalledExactlyOnceWith(ctx, true);
    expect(mockDeleteSession).toHaveBeenCalledExactlyOnceWith("fresh-session-token");
    expect(mockSetNewSession).toHaveBeenCalledExactlyOnceWith(null);
  });

  it("keeps an already-signed-in MFA user's matching session", async () => {
    mockGetSignedCookie.mockResolvedValue("fresh-session-token");
    const ctx = verificationContext();

    await stripFreshMfaSessionAfterEmailVerification(ctx as never);

    expect(mockDeleteSessionCookie).not.toHaveBeenCalled();
    expect(mockDeleteSession).not.toHaveBeenCalled();
    expect(mockSetNewSession).not.toHaveBeenCalled();
  });

  it("strips a fresh session even when a different pre-existing cookie is present", async () => {
    mockGetSignedCookie.mockResolvedValue("different-session-token");

    await stripFreshMfaSessionAfterEmailVerification(verificationContext() as never);

    expect(mockDeleteSession).toHaveBeenCalledExactlyOnceWith("fresh-session-token");
  });

  it("leaves non-MFA sessions untouched", async () => {
    await stripFreshMfaSessionAfterEmailVerification(verificationContext(false) as never);

    expect(mockGetSignedCookie).not.toHaveBeenCalled();
    expect(mockDeleteSessionCookie).not.toHaveBeenCalled();
  });
});
