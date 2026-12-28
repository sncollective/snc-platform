import { describe, expect, it } from "vitest";

import {
  ALLOWED_PRIVACY_STATUS_TRANSITIONS,
  computePrivacyDueDate,
  isAllowedPrivacyStatusTransition,
  PRIVACY_REQUEST_STATUSES,
} from "../src/privacy-request.js";

const FROM = new Date("2026-01-01T00:00:00.000Z");

describe("privacy statutory deadlines", () => {
  it("uses 30 days for GDPR requests and 45 days for CPA, CCPA, other, and appeals", () => {
    expect(computePrivacyDueDate("eu_uk_gdpr", FROM).toISOString()).toBe("2026-01-31T00:00:00.000Z");
    expect(computePrivacyDueDate("co_cpa", FROM).toISOString()).toBe("2026-02-15T00:00:00.000Z");
    expect(computePrivacyDueDate("ca_ccpa", FROM).toISOString()).toBe("2026-02-15T00:00:00.000Z");
    expect(computePrivacyDueDate("other", FROM).toISOString()).toBe("2026-02-15T00:00:00.000Z");
    expect(computePrivacyDueDate("eu_uk_gdpr", FROM, "appeal").toISOString()).toBe("2026-02-15T00:00:00.000Z");
  });
});

describe("privacy request status transitions", () => {
  it("permits every declared edge and rejects same-state, skipped, and terminal transitions", () => {
    for (const current of PRIVACY_REQUEST_STATUSES) {
      for (const next of ALLOWED_PRIVACY_STATUS_TRANSITIONS[current]) {
        expect(isAllowedPrivacyStatusTransition(current, next)).toBe(true);
      }
      expect(isAllowedPrivacyStatusTransition(current, current)).toBe(false);
    }
    expect(isAllowedPrivacyStatusTransition("received", "appeal_resolved")).toBe(false);
    expect(isAllowedPrivacyStatusTransition("in_progress", "appealed")).toBe(false);
    expect(isAllowedPrivacyStatusTransition("appeal_resolved", "appealed")).toBe(false);
    expect(ALLOWED_PRIVACY_STATUS_TRANSITIONS.appeal_resolved).toEqual([]);
  });
});
