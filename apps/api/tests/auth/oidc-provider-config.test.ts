import { afterEach, describe, expect, it, vi } from "vitest";
import type { Config } from "../../src/config.js";

import { TEST_CONFIG } from "../helpers/test-constants.js";

// ── Captured OIDC Provider Config ──

type TrustedClient = {
  clientId: string;
  clientSecret: string;
  name: string;
  redirectUrls: string[];
  type: string;
  disabled: boolean;
  skipConsent: boolean;
};

type OidcProviderOptions = {
  requirePKCE: boolean;
  trustedClients: TrustedClient[];
};

const SEAFILE_CLIENT_ID = "seafile-client-id";
const SEAFILE_CLIENT_SECRET = "a-secret-that-is-at-least-thirty-two-chars";

const mockOidcProvider = vi.fn((options: OidcProviderOptions) => ({ id: "oidc" }));

/**
 * Load the auth module with the OIDC provider plugin mocked, so the options it
 * was configured with can be inspected for `overrides` of the runtime config.
 */
const setupAuthModule = async (overrides: Partial<Config> = {}): Promise<OidcProviderOptions> => {
  vi.doMock("better-auth", () => ({ betterAuth: vi.fn(() => ({})) }));
  vi.doMock("better-auth/adapters/drizzle", () => ({
    drizzleAdapter: vi.fn(() => ({ adapter: "drizzle" })),
  }));
  vi.doMock("better-auth/plugins/jwt", () => ({
    jwt: vi.fn(() => ({ id: "jwt" })),
  }));
  vi.doMock("better-auth/plugins/oidc-provider", () => ({
    oidcProvider: mockOidcProvider,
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
    getUserRoles: vi.fn().mockResolvedValue([]),
  }));

  await import("../../src/auth/auth.js");

  const options = mockOidcProvider.mock.calls[0]?.[0];
  if (!options) throw new Error("The OIDC provider plugin was not configured");
  return options;
};

afterEach(() => {
  vi.resetModules();
});

// ── Tests ──

describe("OIDC provider configuration", () => {
  it("keeps PKCE optional: a supplied challenge is still verified, an absent one is accepted", async () => {
    const oidcOptions = await setupAuthModule();

    expect(oidcOptions.requirePKCE).toBe(false);
  });

  it("declares Seafile as a confidential web client with its secret, exact callback and no consent", async () => {
    const oidcOptions = await setupAuthModule({
      SEAFILE_OIDC_CLIENT_ID: SEAFILE_CLIENT_ID,
      SEAFILE_OIDC_CLIENT_SECRET: SEAFILE_CLIENT_SECRET,
    });

    expect(oidcOptions.trustedClients).toHaveLength(1);
    expect(oidcOptions.trustedClients[0]).toMatchObject({
      clientId: SEAFILE_CLIENT_ID,
      clientSecret: SEAFILE_CLIENT_SECRET,
      name: "Seafile",
      redirectUrls: ["https://files.s-nc.org/oauth/callback/"],
      type: "web",
      disabled: false,
      skipConsent: true,
    });
  });

  it("registers no trusted client without Seafile configuration", async () => {
    const oidcOptions = await setupAuthModule();

    expect(oidcOptions.trustedClients).toEqual([]);
  });
});
