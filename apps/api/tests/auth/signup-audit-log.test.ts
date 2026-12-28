import { afterEach, describe, expect, it, vi } from "vitest";

import { TEST_CONFIG } from "../helpers/test-constants.js";

type SignupUser = {
  id: string;
  email: string;
};

type AuthOptions = {
  databaseHooks: {
    user: {
      create: {
        after: (user: SignupUser) => Promise<void>;
      };
    };
  };
};

const mockLogInfo = vi.fn();
const mockBetterAuth = vi.fn((options: AuthOptions) => ({ options }));

const setupAuthModule = async () => {
  vi.doMock("better-auth", () => ({ betterAuth: mockBetterAuth }));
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
    oauthProvider: vi.fn(() => ({ id: "oauth-provider" })),
  }));
  vi.doMock("better-auth/plugins/email-otp", () => ({
    emailOTP: vi.fn(() => ({ id: "email-otp" })),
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
    sendEmail: vi.fn(),
  }));
  vi.doMock("../../src/logging/logger.js", () => ({
    rootLogger: { info: mockLogInfo, warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
  }));
  vi.doMock("../../src/auth/user-roles.js", () => ({
    getUserRoles: vi.fn().mockResolvedValue([]),
  }));

  await import("../../src/auth/auth.js");
};

const getCapturedAuthOptions = (): AuthOptions => {
  const options = mockBetterAuth.mock.calls[0]?.[0];
  if (!options) throw new Error("Better Auth was not configured");
  return options;
};

afterEach(() => {
  vi.resetModules();
});

describe("signup audit logging", () => {
  it("logs only the user id and event metadata after signup", async () => {
    await setupAuthModule();
    const authOptions = getCapturedAuthOptions();

    await authOptions.databaseHooks.user.create.after({
      id: "user-123",
      email: "private@example.com",
    });

    expect(mockLogInfo).toHaveBeenCalledExactlyOnceWith(
      {
        event: "user_signup",
        userId: "user-123",
        roles: ["subscriber"],
      },
      "New user registered",
    );
  });
});
