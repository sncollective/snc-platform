import { afterEach, describe, expect, it, vi } from "vitest";
import type { Config } from "../../src/config.js";

import { TEST_CONFIG } from "../helpers/test-constants.js";

// ── Captured OAuth Provider Config ──

type OAuthProviderOptions = {
  loginPage: string;
  consentPage: string;
  cachedTrustedClients?: Set<string>;
  schema?: {
    oauthAccessToken?: { modelName: string };
    oauthConsent?: { modelName: string };
  };
  customUserInfoClaims?: (info: { user: { id: string } }) => Promise<Record<string, unknown>>;
};

const SEAFILE_CLIENT_ID = "seafile-client-id";
const SEAFILE_CLIENT_SECRET = "a-secret-that-is-at-least-thirty-two-chars";

const mockOAuthProvider = vi.fn((options: OAuthProviderOptions) => ({ id: "oauth-provider" }));
const mockGetUserRoles = vi.fn().mockResolvedValue(["admin"]);

/**
 * Load the auth module with the OAuth provider plugin mocked, so the options it
 * was configured with can be inspected for `overrides` of the runtime config.
 */
const setupAuthModule = async (overrides: Partial<Config> = {}): Promise<OAuthProviderOptions> => {
  mockOAuthProvider.mockClear();
  mockGetUserRoles.mockReset().mockResolvedValue(["admin"]);
  vi.doMock("better-auth", () => ({ betterAuth: vi.fn(() => ({})) }));
  vi.doMock("better-auth/adapters/drizzle", () => ({
    drizzleAdapter: vi.fn(() => ({ adapter: "drizzle" })),
  }));
  vi.doMock("better-auth/plugins/jwt", () => ({
    jwt: vi.fn(() => ({ id: "jwt" })),
  }));
  vi.doMock("better-auth/plugins/two-factor", () => ({
    twoFactor: vi.fn(() => ({ id: "two-factor" })),
  }));
  vi.doMock("@better-auth/oauth-provider", () => ({
    oauthProvider: mockOAuthProvider,
  }));
  vi.doMock("better-auth/plugins/email-otp", () => ({
    emailOTP: vi.fn(() => ({ id: "email-otp" })),
  }));
  vi.doMock("../../src/db/connection.js", () => ({ db: {} }));
  vi.doMock("../../src/config.js", () => ({
    config: { ...TEST_CONFIG, ...overrides },
    parseOrigins: (raw: string) =>
      raw
        .split(",")
        .map((origin) => origin.trim())
        .filter(Boolean),
  }));
  vi.doMock("../../src/email/send.js", () => ({
    sendEmail: vi.fn(),
    isEmailConfigured: vi.fn().mockReturnValue(true),
  }));
  vi.doMock("../../src/logging/logger.js", () => ({
    rootLogger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
  }));
  vi.doMock("../../src/auth/user-roles.js", () => ({
    getUserRoles: mockGetUserRoles,
  }));

  await import("../../src/auth/auth.js");

  const options = mockOAuthProvider.mock.calls[0]?.[0];
  if (!options) throw new Error("The OAuth provider plugin was not configured");
  return options;
};

afterEach(() => {
  vi.resetModules();
});

// ── Tests ──

describe("OIDC / OAuth provider configuration", () => {
  it("configures login/consent pages and dedicated provider schema models", async () => {
    const options = await setupAuthModule();

    expect(options.loginPage).toBe("/login");
    expect(options.consentPage).toBe("/consent");
    expect(options.schema).toEqual({
      oauthAccessToken: { modelName: "oauthProviderAccessToken" },
      oauthConsent: { modelName: "oauthProviderConsent" },
    });
  });

  it("caches Seafile as a trusted client when SEAFILE_OIDC_CLIENT_ID is configured", async () => {
    const options = await setupAuthModule({
      SEAFILE_OIDC_CLIENT_ID: SEAFILE_CLIENT_ID,
      SEAFILE_OIDC_CLIENT_SECRET: SEAFILE_CLIENT_SECRET,
    });

    expect(options.cachedTrustedClients).toEqual(new Set([SEAFILE_CLIENT_ID]));
  });

  it("omits cachedTrustedClients without Seafile configuration", async () => {
    const options = await setupAuthModule();

    expect(options.cachedTrustedClients).toBeUndefined();
  });

  it("exposes user roles via customUserInfoClaims", async () => {
    const options = await setupAuthModule();

    expect(options.customUserInfoClaims).toBeDefined();
    const claims = await options.customUserInfoClaims!({ user: { id: "user-123" } });
    expect(mockGetUserRoles).toHaveBeenCalledWith("user-123");
    expect(claims).toEqual({ roles: ["admin"] });
  });
});
