import { describe, it, expect } from "vitest";

import {
  CompleteJoinRequestSchema,
  CURRENT_JOIN_CONSENT_TEXT_VERSION,
  CURRENT_NOTIFY_CONSENT_TEXT_VERSION,
  PRIVACY_POLICY_VERSION,
} from "../src/index.js";

// ── CompleteJoinRequestSchema ──

describe("CompleteJoinRequestSchema", () => {
  it("accepts explicit consent with the current privacy policy version", () => {
    const result = CompleteJoinRequestSchema.parse({
      consent: true,
      policyVersion: PRIVACY_POLICY_VERSION,
      consentTextVersion: CURRENT_JOIN_CONSENT_TEXT_VERSION,
    });

    expect(result).toStrictEqual({
      consent: true,
      policyVersion: PRIVACY_POLICY_VERSION,
      consentTextVersion: CURRENT_JOIN_CONSENT_TEXT_VERSION,
    });
  });

  it("rejects stale privacy policy versions", () => {
    const result = CompleteJoinRequestSchema.safeParse({
      consent: true,
      policyVersion: "privacy-policy-1900-01-01",
      consentTextVersion: CURRENT_JOIN_CONSENT_TEXT_VERSION,
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ path: ["policyVersion"] }),
        ]),
      );
    }
  });

  it.each(["join-email-contact-v0", "unregistered-consent-copy"])(
    "rejects stale or unknown consent text version %s",
    (consentTextVersion) => {
      const result = CompleteJoinRequestSchema.safeParse({
        consent: true,
        policyVersion: PRIVACY_POLICY_VERSION,
        consentTextVersion,
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues).toEqual(
          expect.arrayContaining([
            expect.objectContaining({ path: ["consentTextVersion"] }),
          ]),
        );
      }
    },
  );

  it("rejects the registered notify-when-live consent text version", () => {
    // Being a registry key is not enough: the join surface accepts only the copy
    // its own checkbox showed, never another capture surface's current version.
    const result = CompleteJoinRequestSchema.safeParse({
      consent: true,
      policyVersion: PRIVACY_POLICY_VERSION,
      consentTextVersion: CURRENT_NOTIFY_CONSENT_TEXT_VERSION,
    });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: ["consentTextVersion"] })]),
    );
  });
});
