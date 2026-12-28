import { beforeEach, describe, expect, it, vi } from "vitest";
import { betterAuth } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";
import { memoryAdapter } from "better-auth/adapters/memory";

import {
  SIGNUP_AGE_CONFIRMATION_ERROR,
  SIGNUP_AGE_CONFIRMATION_FIELD,
} from "@snc/shared/account-policy-constants";

const { mockRecordConsent, mockLogError } = vi.hoisted(() => ({
  mockRecordConsent: vi.fn(),
  mockLogError: vi.fn(),
}));

vi.mock("../../src/services/signup-age-eligibility.js", () => ({
  recordSignupAgeEligibility: mockRecordConsent,
}));
vi.mock("../../src/logging/logger.js", () => ({
  rootLogger: { error: mockLogError },
}));

import {
  recordSignupAgeEligibilityConsent,
  requireSignupAgeEligibility,
} from "../../src/auth/signup-age-eligibility.js";

const auth = betterAuth({
  database: memoryAdapter({ user: [], account: [], session: [], verification: [] }),
  secret: "test-secret-".padEnd(32, "0"),
  baseURL: "http://localhost:3000",
  basePath: "/api/auth",
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: false,
    minPasswordLength: 8,
  },
  emailVerification: { sendOnSignUp: false },
  hooks: {
    before: requireSignupAgeEligibility,
    after: createAuthMiddleware(recordSignupAgeEligibilityConsent),
  },
});

const signup = (body: Record<string, unknown>): Promise<Response> =>
  auth.handler(new Request("http://localhost:3000/api/auth/sign-up/email", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "New Listener",
      email: "listener@example.test",
      password: "password123",
      ...body,
    }),
  }));

beforeEach(() => {
  mockRecordConsent.mockReset().mockResolvedValue(undefined);
  mockLogError.mockReset();
});

describe("email signup age eligibility", () => {
  it.each([{}, { [SIGNUP_AGE_CONFIRMATION_FIELD]: false }])(
    "refuses an unconfirmed signup with 400 before creating a user: %o",
    async (confirmation) => {
      const response = await signup(confirmation);

      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({
        code: "AGE_ELIGIBILITY_CONFIRMATION_REQUIRED",
        message: SIGNUP_AGE_CONFIRMATION_ERROR,
      });
      expect(mockRecordConsent).not.toHaveBeenCalled();
    },
  );

  it("preserves the additional body key through Better Auth and records consent after signup", async () => {
    const response = await signup({ [SIGNUP_AGE_CONFIRMATION_FIELD]: true });

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.user).toMatchObject({ email: "listener@example.test" });
    expect(body.user).not.toHaveProperty(SIGNUP_AGE_CONFIRMATION_FIELD);
    expect(mockRecordConsent).toHaveBeenCalledExactlyOnceWith(body.user.id);
  });

  it("keeps a successful account response when consent logging fails, without logging PII", async () => {
    mockRecordConsent.mockRejectedValue(new Error("database values must not reach this log"));
    const response = await signup({
      email: "second-listener@example.test",
      [SIGNUP_AGE_CONFIRMATION_FIELD]: true,
    });

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(mockLogError).toHaveBeenCalledExactlyOnceWith(
      { event: "signup_age_consent_log_failed", userId: body.user.id },
      "Failed to record signup age eligibility consent",
    );
    expect(JSON.stringify(mockLogError.mock.calls)).not.toContain("second-listener@example.test");
    expect(JSON.stringify(mockLogError.mock.calls)).not.toContain("database values");
  });
});
