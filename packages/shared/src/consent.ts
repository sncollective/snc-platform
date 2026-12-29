import { MINIMUM_ACCOUNT_AGE } from "./account-policy-constants.js";

/**
 * Current privacy-policy version. Bump when the policy changes materially so new
 * consent captures record the version the user agreed to. Web and API reference this
 * one value (no drift between the consent checkbox and the server-recorded version).
 */
export const PRIVACY_POLICY_VERSION = "2026-12-28";

/** Current consent-checkbox copy versions accepted by each capture surface. */
export const CURRENT_JOIN_CONSENT_TEXT_VERSION = "join-email-contact-v1";
export const CURRENT_NOTIFY_CONSENT_TEXT_VERSION = "notify-email-contact-v1";
export const CURRENT_STUDIO_NEWSLETTER_CONSENT_TEXT_VERSION = "studio-newsletter-v1";
export const CURRENT_MAILING_LIST_CONSENT_TEXT_VERSION = "mailing-list-v1";
export const CURRENT_SIGNUP_AGE_CONSENT_TEXT_VERSION = "signup-age-18-plus-v2";

/**
 * Exact consent-checkbox copy keyed by the version persisted in the consent log.
 * Keep superseded entries when copy changes so historical captures remain readable.
 * The join entry is segmented only to preserve its privacy-policy link in the UI.
 */
export const CONSENT_TEXT_REGISTRY = {
  [CURRENT_JOIN_CONSENT_TEXT_VERSION]: {
    beforePrivacyPolicyLink: "I agree to be contacted by email. See our ",
    privacyPolicyLinkText: "privacy policy",
    afterPrivacyPolicyLink: ".",
  },
  [CURRENT_NOTIFY_CONSENT_TEXT_VERSION]: {
    text: "I agree to receive an email when this channel goes live.",
  },
  [CURRENT_STUDIO_NEWSLETTER_CONSENT_TEXT_VERSION]: {
    beforePrivacyPolicyLink: "I would like to receive occasional S/NC Studio news and updates by email. See our ",
    privacyPolicyLinkText: "privacy policy",
    afterPrivacyPolicyLink: ".",
  },
  [CURRENT_MAILING_LIST_CONSENT_TEXT_VERSION]: {
    beforePrivacyPolicyLink: "I agree to receive occasional email updates from Signal to Noise Collective. See our ",
    privacyPolicyLinkText: "privacy policy",
    afterPrivacyPolicyLink: ".",
  },
  "signup-age-18-plus-v1": {
    beforeTermsLink: `I confirm I am at least ${MINIMUM_ACCOUNT_AGE} years old and agree to the `,
    termsLinkText: "Terms of Service",
    afterTermsLink: ".",
  },
  [CURRENT_SIGNUP_AGE_CONSENT_TEXT_VERSION]: {
    beforeTermsLink: `I confirm I am at least ${MINIMUM_ACCOUNT_AGE} years old and agree to the `,
    termsLinkText: "Terms of Service",
    betweenTermsAndPrivacyLinks: ". See our ",
    privacyPolicyLinkText: "Privacy Policy",
    afterPrivacyPolicyLink: ".",
  },
} as const;

export type ConsentTextVersion = keyof typeof CONSENT_TEXT_REGISTRY;
