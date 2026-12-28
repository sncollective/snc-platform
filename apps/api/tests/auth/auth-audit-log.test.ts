import { afterEach, describe, expect, it, vi } from "vitest";

import { TEST_CONFIG } from "../helpers/test-constants.js";

type AuditUser = {
  readonly id: string;
  readonly twoFactorEnabled?: boolean;
};

type AuthHookContext = {
  readonly path: string;
  readonly context: {
    readonly returned?: unknown;
    readonly newSession?: { readonly user: AuditUser } | null;
    readonly session?: { readonly user: AuditUser } | null;
  };
};

type AuditHook = (ctx: AuthHookContext) => Promise<void>;
type AuthPlugin = {
  readonly id: string;
  readonly hooks?: { readonly after?: readonly { readonly handler: AuditHook }[] };
};
type AuthOptions = { readonly plugins: readonly AuthPlugin[] };

const mockLogInfo = vi.fn();
const mockLogWarn = vi.fn();
const mockBetterAuth = vi.fn((options: AuthOptions) => ({ options }));

/** Load the real auth composition while capturing its options without external services. */
const setupAuthModule = async (): Promise<{ options: AuthOptions; auditAfter: AuditHook }> => {
  vi.doMock("better-auth", () => ({ betterAuth: mockBetterAuth }));
  vi.doMock("better-auth/api", async (importOriginal) => {
    const actual = await importOriginal<Record<string, unknown>>();
    return { ...actual, createAuthMiddleware: (handler: AuditHook) => handler };
  });
  vi.doMock("better-auth/adapters/drizzle", () => ({
    drizzleAdapter: vi.fn(() => ({ adapter: "drizzle" })),
  }));
  vi.doMock("better-auth/plugins/jwt", () => ({ jwt: vi.fn(() => ({ id: "jwt" })) }));
  vi.doMock("better-auth/plugins/two-factor", () => ({
    twoFactor: vi.fn(() => ({ id: "two-factor" })),
  }));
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
  const plugin = options.plugins.find((candidate) => candidate.id === "security-audit");
  const auditAfter = plugin?.hooks?.after?.[0]?.handler;
  if (!auditAfter) throw new Error("Security audit after-hook was not configured");
  return { options, auditAfter };
};

afterEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
});

describe("authentication audit plugin ordering", () => {
  it("runs MFA before OIDC and observes both before auditing", async () => {
    const { options } = await setupAuthModule();

    expect(options.plugins.map((plugin) => plugin.id)).toEqual([
      "jwt",
      "two-factor",
      "oauth-provider",
      "email-otp",
      "two-factor-guard",
      "hibp-password-guard",
      "security-audit",
    ]);
  });
});

describe("authentication audit logging", () => {
  it.each(["/sign-in/email", "/sign-in/email-otp"])(
    "logs a successful %s login with an id and no credentials",
    async (path) => {
      const { auditAfter } = await setupAuthModule();

      await auditAfter({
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

  it("logs an OIDC redirect as a successful login from its new session", async () => {
    const { auditAfter } = await setupAuthModule();

    await auditAfter({
      path: "/sign-in/email",
      context: {
        returned: new Error("OIDC redirect"),
        newSession: { user: { id: "user-123" } },
      },
    });

    expect(mockLogInfo).toHaveBeenCalledExactlyOnceWith(
      {
        event: "auth_login_succeeded",
        userId: "user-123",
        path: "/sign-in/email",
        method: "POST",
      },
      "Login succeeded",
    );
    expect(mockLogWarn).not.toHaveBeenCalled();
  });

  it("does not prematurely audit an MFA-pending credential sign-in", async () => {
    const { auditAfter } = await setupAuthModule();

    await auditAfter({
      path: "/sign-in/email",
      context: { returned: { twoFactorRedirect: true, twoFactorMethods: ["totp"] }, newSession: null },
    });

    expect(mockLogInfo).not.toHaveBeenCalled();
    expect(mockLogWarn).not.toHaveBeenCalled();
  });

  it.each(["/sign-in/email", "/sign-in/email-otp"])(
    "logs a failed %s login without credentials, raw errors, or a pre-existing session user",
    async (path) => {
      const { auditAfter } = await setupAuthModule();

      await auditAfter({
        path,
        context: {
          returned: new Error("Invalid credentials for private@example.com: not-for-logs"),
          session: { user: { id: "pre-existing-user" } },
        },
      });

      expect(mockLogWarn).toHaveBeenCalledExactlyOnceWith(
        { event: "auth_login_failed", path, method: "POST" },
        "Login failed",
      );
      expect(mockLogInfo).not.toHaveBeenCalled();
      expect(JSON.stringify(mockLogWarn.mock.calls)).not.toContain("private@example.com");
      expect(JSON.stringify(mockLogWarn.mock.calls)).not.toContain("not-for-logs");
      expect(JSON.stringify(mockLogWarn.mock.calls)).not.toContain("pre-existing-user");
    },
  );

  it("logs a successful password change with the authenticated user id only", async () => {
    const { auditAfter } = await setupAuthModule();

    await auditAfter({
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
    const { auditAfter } = await setupAuthModule();

    await auditAfter({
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
    const { auditAfter } = await setupAuthModule();

    await auditAfter({
      path,
      context: { returned: { status: true }, session: { user: { id: "user-123" } } },
    });

    expect(mockLogInfo).toHaveBeenCalledExactlyOnceWith(
      { event: "sessions_revoked", userId: "user-123", path, method: "POST", scope },
      "Sessions revoked",
    );
  });
});

describe("MFA audit logging", () => {
  it("distinguishes initial TOTP enrollment from later verification", async () => {
    const { auditAfter } = await setupAuthModule();

    await auditAfter({
      path: "/two-factor/verify-totp",
      context: {
        newSession: { user: { id: "user-123", twoFactorEnabled: true } },
        returned: { user: { id: "user-123", twoFactorEnabled: false } },
      },
    });

    expect(mockLogInfo).toHaveBeenCalledExactlyOnceWith(
      {
        event: "mfa_enabled",
        userId: "user-123",
        factor: "totp",
        path: "/two-factor/verify-totp",
        method: "POST",
      },
      "MFA enabled",
    );
  });

  it.each([
    ["/two-factor/verify-totp", "totp"],
    ["/two-factor/verify-backup-code", "backup_code"],
  ] as const)("logs successful %s verification without the submitted code", async (path, factor) => {
    const { auditAfter } = await setupAuthModule();

    await auditAfter({
      path,
      context: {
        newSession: { user: { id: "user-123", twoFactorEnabled: true } },
        returned: { user: { id: "user-123", twoFactorEnabled: true } },
      },
    });

    expect(mockLogInfo).toHaveBeenCalledExactlyOnceWith(
      { event: "mfa_verified", userId: "user-123", factor, path, method: "POST" },
      "MFA verified",
    );
  });

  it("logs failed TOTP verification without the raw error", async () => {
    const { auditAfter } = await setupAuthModule();

    await auditAfter({
      path: "/two-factor/verify-totp",
      context: { returned: new Error("invalid code 123456") },
    });

    expect(mockLogWarn).toHaveBeenCalledExactlyOnceWith(
      {
        event: "mfa_failed",
        factor: "totp",
        path: "/two-factor/verify-totp",
        method: "POST",
      },
      "MFA verification failed",
    );
    expect(JSON.stringify(mockLogWarn.mock.calls)).not.toContain("123456");
  });

  it("logs backup-code regeneration and MFA disable after success", async () => {
    const { auditAfter } = await setupAuthModule();

    await auditAfter({
      path: "/two-factor/generate-backup-codes",
      context: { returned: { backupCodes: ["not-for-logs"] }, session: { user: { id: "user-123" } } },
    });
    await auditAfter({
      path: "/two-factor/disable",
      context: { returned: { status: true }, session: { user: { id: "user-123" } } },
    });

    expect(mockLogInfo).toHaveBeenNthCalledWith(
      1,
      {
        event: "mfa_backup_codes_regenerated",
        userId: "user-123",
        path: "/two-factor/generate-backup-codes",
        method: "POST",
      },
      "MFA backup codes regenerated",
    );
    expect(mockLogInfo).toHaveBeenNthCalledWith(
      2,
      {
        event: "mfa_disabled",
        userId: "user-123",
        path: "/two-factor/disable",
        method: "POST",
      },
      "MFA disabled",
    );
    expect(JSON.stringify(mockLogInfo.mock.calls)).not.toContain("not-for-logs");
  });
});
