import { describe, expect, it } from "vitest";

import {
  MINIMUM_ACCOUNT_AGE,
  SIGNUP_AGE_CONFIRMATION_ERROR,
  SIGNUP_AGE_CONFIRMATION_FIELD,
  SIGNUP_AGE_CONSENT_SOURCE,
  TERMS_OF_SERVICE_VERSION,
} from "../src/account-policy-constants.js";

describe("account age policy", () => {
  it("isolates the current 18+ threshold and its versioned signup capture", () => {
    expect(MINIMUM_ACCOUNT_AGE).toBe(18);
    expect(TERMS_OF_SERVICE_VERSION).toBe("2026-12-28");
    expect(SIGNUP_AGE_CONFIRMATION_FIELD).toBe("ageEligibilityConfirmed");
    expect(SIGNUP_AGE_CONSENT_SOURCE).toBe("signup:age-18-plus");
    expect(SIGNUP_AGE_CONFIRMATION_ERROR).toContain("at least 18 years old");
  });
});
