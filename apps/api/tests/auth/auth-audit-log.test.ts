import { afterEach, describe, expect, it, vi } from "vitest";

import { TEST_CONFIG } from "../helpers/test-constants.js";

type AuthHookContext = {
  readonly path: string;
  readonly context: {
    readonly returned?: unknown;
    readonly session?: { readonly user: { readonly id: string } } | null;
  };
};

type AuthOptions = {
  readonly hooks: {
    readonly after: (ctx: AuthHookContext) => Promise<void>;
  };
};

const mockLogInfo = vi.fn();
const mockLogWarn = vi.fn();
const mockBetterAuth = vi.fn((options: AuthOptions) => ({ options }));

/** Load the real auth module while capturing its options without external services. */
const setupAuthModule = async (): Promise<AuthOptions> => {
  vi.doMock("better-auth", () => ({ betterAuth: mockBetterAuth }));
  vi.doMock("better-auth/api", () => ({
    createAuthMiddleware: (handler: AuthOptions["hooks"]["after"]) => handler,
  }));
  vi.doMock("better-auth/adapters/drizzle", () => ({
    drizzleAdapter: vi.fn(() => ({ adapter: "drizzle" })),
  }));
  vi.doMock("better-auth/plugins/jwt", () => ({ jwt: vi.fn(() => ({ id: "jwt" })) }));
  vi.doMock("@better-auth/oauth-provider", () => ({
    oauthProvider: vi.fn(() => ({ id: "oauth-provider" })),
  }));
  vi.doMock("better-auth/plugins/email-otp", () => ({
    emailOTP: vi.fn(() => ({ id: "email-otp" })),
  }));
  vi.doMock("../../src/db/connection.js", () => ({ db: {} }));
  vi.doMock("../../src/config.js", () => ({
    config: TEST_CONFIG,
    parseOrigins: (raw: string) => raw.split(",").map((origin) => origin.trim()).filter(Boolean),
  }));
  vi.doMock("../../src/email/send.js", () => ({ sendEmail: vi.fn() }));
  vi.doMock("../../src/logging/logger.js", () => ({
    rootLogger: { info: mockLogInfo, warn: mockLogWarn, error: vi.fn(), debug: vi.fn() },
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
  vi.clearAllMocks();
});

describe("authentication audit logging", () => {
  it.each(["/sign-in/email", "/sign-in/email-otp"])(
    "logs a successful %s login with an id and no credentials",
    async (path) => {
      const { hooks } = await setupAuthModule();

      await hooks.after({
        path,
        context: {
          returned: {
            token: "session-token",
            password: "not-for-logs",
            user: { id: "user-123", email: "private@example.com" },
          },
        },
      });

      expect(mockLogInfo).toHaveBeenCalledExactlyOnceWith(
        { event: "auth_login_succeeded", userId: "user-123", path, method: "POST" },
        "Login succeeded",
      );
      expect(JSON.stringify(mockLogInfo.mock.calls)).not.toContain("session-token");
      expect(JSON.stringify(mockLogInfo.mock.calls)).not.toContain("private@example.com");
      expect(JSON.stringify(mockLogInfo.mock.calls)).not.toContain("not-for-logs");
    },
  );

  it("logs a failed login without an email, password, or raw error", async () => {
    const { hooks } = await setupAuthModule();

    await hooks.after({
      path: "/sign-in/email",
      context: {
        returned: new Error("Invalid credentials for private@example.com: not-for-logs"),
      },
    });

    expect(mockLogWarn).toHaveBeenCalledExactlyOnceWith(
      { event: "auth_login_failed", path: "/sign-in/email", method: "POST" },
      "Login failed",
    );
    expect(mockLogInfo).not.toHaveBeenCalled();
    expect(JSON.stringify(mockLogWarn.mock.calls)).not.toContain("private@example.com");
    expect(JSON.stringify(mockLogWarn.mock.calls)).not.toContain("not-for-logs");
  });

  it("logs a successful password change with the authenticated user id only", async () => {
    const { hooks } = await setupAuthModule();

    await hooks.after({
      path: "/change-password",
      context: {
        returned: { token: "replacement-session-token", user: { id: "user-123" } },
        session: { user: { id: "user-123" } },
      },
    });

    expect(mockLogInfo).toHaveBeenCalledExactlyOnceWith(
      { event: "password_changed", userId: "user-123", path: "/change-password", method: "POST" },
      "Password changed",
    );
    expect(JSON.stringify(mockLogInfo.mock.calls)).not.toContain("replacement-session-token");
  });

  it("does not log a refused password change as a success", async () => {
    const { hooks } = await setupAuthModule();

    await hooks.after({
      path: "/change-password",
      context: {
        returned: new Error("Invalid password"),
        session: { user: { id: "user-123" } },
      },
    });

    expect(mockLogInfo).not.toHaveBeenCalled();
    expect(mockLogWarn).not.toHaveBeenCalled();
  });

  it.each([
    ["/revoke-other-sessions", "other"],
    ["/revoke-sessions", "all"],
  ] as const)("logs the %s revocation scope after success", async (path, scope) => {
    const { hooks } = await setupAuthModule();

    await hooks.after({
      path,
      context: {
        returned: { status: true },
        session: { user: { id: "user-123" } },
      },
    });

    expect(mockLogInfo).toHaveBeenCalledExactlyOnceWith(
      { event: "sessions_revoked", userId: "user-123", path, method: "POST", scope },
      "Sessions revoked",
    );
  });
});
