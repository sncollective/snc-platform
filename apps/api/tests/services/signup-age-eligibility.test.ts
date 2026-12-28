import { afterEach, describe, expect, it, vi } from "vitest";

import {
  CURRENT_SIGNUP_AGE_CONSENT_TEXT_VERSION,
  SIGNUP_AGE_CONSENT_SOURCE,
  SIGNUP_AGE_CONSENT_TYPE,
  TERMS_OF_SERVICE_VERSION,
} from "@snc/shared";

const mockValues = vi.fn();
const CONSENT_LOG = { table: "consent_log" };

const setupService = async () => {
  vi.doMock("../../src/db/connection.js", () => ({
    db: { insert: vi.fn(() => ({ values: mockValues })) },
  }));
  vi.doMock("../../src/db/schema/consent.schema.js", () => ({ consentLog: CONSENT_LOG }));
  return import("../../src/services/signup-age-eligibility.js");
};

afterEach(() => {
  vi.resetModules();
  mockValues.mockReset();
});

describe("recordSignupAgeEligibility", () => {
  it("appends the versioned attestation without a birthdate", async () => {
    const { recordSignupAgeEligibility } = await setupService();

    await recordSignupAgeEligibility("user-123");

    expect(mockValues).toHaveBeenCalledExactlyOnceWith({
      id: expect.any(String),
      userId: "user-123",
      consentType: SIGNUP_AGE_CONSENT_TYPE,
      policyVersion: TERMS_OF_SERVICE_VERSION,
      consentTextVersion: CURRENT_SIGNUP_AGE_CONSENT_TEXT_VERSION,
      source: "signup:age-18-plus",
    });
    expect(mockValues.mock.calls[0]?.[0]).not.toHaveProperty("dateOfBirth");
  });
});
