import { describe, expect, it } from "vitest";

import {
  CONSENT_TEXT_REGISTRY,
  CURRENT_JOIN_CONSENT_TEXT_VERSION,
  CURRENT_NOTIFY_CONSENT_TEXT_VERSION,
} from "../src/index.js";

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
});
