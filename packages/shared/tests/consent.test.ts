import { describe, expect, it } from "vitest";

import {
  CONSENT_TEXT_REGISTRY,
  CURRENT_JOIN_CONSENT_TEXT_VERSION,
  CURRENT_MAILING_LIST_CONSENT_TEXT_VERSION,
  CURRENT_NOTIFY_CONSENT_TEXT_VERSION,
  CURRENT_STUDIO_NEWSLETTER_CONSENT_TEXT_VERSION,
  CURRENT_SIGNUP_AGE_CONSENT_TEXT_VERSION,
  PRIVACY_POLICY_VERSION,
} from "../src/index.js";

describe("PRIVACY_POLICY_VERSION", () => {
  it("is the 2026-12-28 revision with local controls and explicit retention", () => {
    expect(PRIVACY_POLICY_VERSION).toBe("2026-12-28");
  });
});

describe("CONSENT_TEXT_REGISTRY", () => {
  it("resolves the current join version to the exact linked checkbox copy", () => {
    const consentText = CONSENT_TEXT_REGISTRY[CURRENT_JOIN_CONSENT_TEXT_VERSION];

    expect(CURRENT_JOIN_CONSENT_TEXT_VERSION).toBe("join-email-contact-v1");
    expect(
      `${consentText.beforePrivacyPolicyLink}${consentText.privacyPolicyLinkText}${consentText.afterPrivacyPolicyLink}`,
    ).toBe("I agree to be contacted by email. See our privacy policy.");
  });

  it("resolves the current notify version to the exact checkbox copy", () => {
    const consentText = CONSENT_TEXT_REGISTRY[CURRENT_NOTIFY_CONSENT_TEXT_VERSION];

    expect(CURRENT_NOTIFY_CONSENT_TEXT_VERSION).toBe("notify-email-contact-v1");
    expect(consentText.text).toBe(
      "I agree to receive an email when this channel goes live.",
    );
  });

  it("resolves the current mailing-list version to the operator's approved copy, with its privacy-policy link", () => {
    const consentText = CONSENT_TEXT_REGISTRY[CURRENT_MAILING_LIST_CONSENT_TEXT_VERSION];

    expect(CURRENT_MAILING_LIST_CONSENT_TEXT_VERSION).toBe("mailing-list-v1");
    expect(
      `${consentText.beforePrivacyPolicyLink}${consentText.privacyPolicyLinkText}${consentText.afterPrivacyPolicyLink}`,
    ).toBe(
      "I agree to receive occasional email updates from Signal to Noise Collective. See our privacy policy.",
    );
  });

  it("resolves the signup version to the neutral age, Terms, and Privacy Policy notice", () => {
    const consentText = CONSENT_TEXT_REGISTRY[CURRENT_SIGNUP_AGE_CONSENT_TEXT_VERSION];

    expect(CURRENT_SIGNUP_AGE_CONSENT_TEXT_VERSION).toBe("signup-age-18-plus-v2");
    expect(
      `${consentText.beforeTermsLink}${consentText.termsLinkText}${consentText.betweenTermsAndPrivacyLinks}${consentText.privacyPolicyLinkText}${consentText.afterPrivacyPolicyLink}`,
    ).toBe("I confirm I am at least 18 years old and agree to the Terms of Service. See our Privacy Policy.");
  });

  it("keeps every registered version beside the current one, so historical captures stay readable", () => {
    expect(Object.keys(CONSENT_TEXT_REGISTRY).sort()).toStrictEqual(
      [
        CURRENT_JOIN_CONSENT_TEXT_VERSION,
        CURRENT_MAILING_LIST_CONSENT_TEXT_VERSION,
        CURRENT_NOTIFY_CONSENT_TEXT_VERSION,
        CURRENT_STUDIO_NEWSLETTER_CONSENT_TEXT_VERSION,
        "signup-age-18-plus-v1",
        CURRENT_SIGNUP_AGE_CONSENT_TEXT_VERSION,
      ].sort(),
    );
  });
});
