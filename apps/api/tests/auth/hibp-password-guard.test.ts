import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockConfig,
  mockCheckPasswordCompromised,
  mockLogWarn,
} = vi.hoisted(() => ({
  mockConfig: { HIBP_PASSWORD_CHECK_ENABLED: true },
  mockCheckPasswordCompromised: vi.fn(),
  mockLogWarn: vi.fn(),
}));

vi.mock("better-auth/api", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return { ...actual, createAuthMiddleware: (handler: unknown) => handler };
});
vi.mock("../../src/config.js", () => ({ config: mockConfig }));
vi.mock("../../src/lib/hibp.js", () => ({
  checkPasswordCompromised: mockCheckPasswordCompromised,
}));
vi.mock("../../src/logging/logger.js", () => ({
  rootLogger: { info: vi.fn(), warn: mockLogWarn, error: vi.fn(), debug: vi.fn() },
}));

import { APIError } from "better-auth/api";

import {
  hibpPasswordGuardPlugin,
  rejectCompromisedPassword,
} from "../../src/auth/hibp-password-guard.js";

const TEST_PASSWORD = "low-entropy-guard-test-password";
const COMPROMISED_MESSAGE =
  "This password has appeared in a known data breach. Please choose a different password.";

const context = (path: string, body: unknown) => ({ path, body });

beforeEach(() => {
  vi.clearAllMocks();
  mockConfig.HIBP_PASSWORD_CHECK_ENABLED = true;
  mockCheckPasswordCompromised.mockResolvedValue({ status: "clean" });
});

describe("rejectCompromisedPassword", () => {
  it("skips the HIBP lookup when the opt-in flag is disabled", async () => {
    mockConfig.HIBP_PASSWORD_CHECK_ENABLED = false;

    await rejectCompromisedPassword(
      context("/sign-up/email", { password: TEST_PASSWORD }) as never,
    );

    expect(mockCheckPasswordCompromised).not.toHaveBeenCalled();
    expect(mockLogWarn).not.toHaveBeenCalled();
  });

  it.each([
    ["/sign-up/email", "password"],
    ["/change-password", "newPassword"],
    ["/email-otp/reset-password", "password"],
  ] as const)("rejects a compromised candidate on %s with no credential audit data", async (path, field) => {
    mockCheckPasswordCompromised.mockResolvedValue({ status: "compromised", count: 23 });
    const body = {
      [field]: TEST_PASSWORD,
      email: "private@example.test",
      currentPassword: "another-low-entropy-test-password",
    };

    const failure = await rejectCompromisedPassword(context(path, body) as never)
      .catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(APIError);
    expect(failure).toMatchObject({
      status: "BAD_REQUEST",
      body: { code: "PASSWORD_COMPROMISED", message: COMPROMISED_MESSAGE },
    });
    expect(mockCheckPasswordCompromised).toHaveBeenCalledExactlyOnceWith(TEST_PASSWORD);
    expect(mockLogWarn).toHaveBeenCalledExactlyOnceWith(
      { event: "password_compromised_rejected", path, method: "POST" },
      "Compromised password rejected",
    );
    const logs = JSON.stringify(mockLogWarn.mock.calls);
    expect(logs).not.toContain(TEST_PASSWORD);
    expect(logs).not.toContain(body.currentPassword);
    expect(logs).not.toContain(body.email);
  });

  it("leaves malformed, non-string, and empty candidates to Better Auth validation", async () => {
    const bodies = [
      null,
      {},
      { password: null },
      { password: 42 },
      { password: "" },
      { newPassword: ["not", "a", "string"] },
      { newPassword: "" },
    ];
    for (const path of ["/sign-up/email", "/change-password", "/email-otp/reset-password"]) {
      for (const body of bodies) {
        await rejectCompromisedPassword(context(path, body) as never);
      }
    }

    expect(mockCheckPasswordCompromised).not.toHaveBeenCalled();
    expect(mockLogWarn).not.toHaveBeenCalled();
  });

  it("fails open and allows signup when HIBP is unavailable", async () => {
    mockCheckPasswordCompromised.mockResolvedValue({
      status: "unavailable",
      reason: "network_error",
    });

    await expect(
      rejectCompromisedPassword(
        context("/sign-up/email", { password: TEST_PASSWORD }) as never,
      ),
    ).resolves.toBeUndefined();

    expect(mockCheckPasswordCompromised).toHaveBeenCalledExactlyOnceWith(TEST_PASSWORD);
    expect(mockLogWarn).not.toHaveBeenCalled();
  });

  it("does not inspect unrelated auth endpoints", async () => {
    await rejectCompromisedPassword(
      context("/sign-in/email", { password: TEST_PASSWORD }) as never,
    );

    expect(mockCheckPasswordCompromised).not.toHaveBeenCalled();
  });
});

describe("hibpPasswordGuardPlugin", () => {
  it("registers the guard as a local Better Auth before hook", () => {
    const plugin = hibpPasswordGuardPlugin();

    expect(plugin.id).toBe("hibp-password-guard");
    expect(plugin.hooks?.before?.[0]?.handler).toBe(rejectCompromisedPassword);
  });
});
