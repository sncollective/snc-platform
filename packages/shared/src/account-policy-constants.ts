/** Minimum age for holding an S/NC account under the current account policy. */
export const MINIMUM_ACCOUNT_AGE = 18;

/** Current Terms of Service revision recorded with account eligibility confirmation. */
export const TERMS_OF_SERVICE_VERSION = "2026-12-28";

/** Better Auth preserves this additional signup body key; the API requires its value to be true. */
export const SIGNUP_AGE_CONFIRMATION_FIELD = "ageEligibilityConfirmed";

/** Consent-log conventions for the email/password account eligibility capture. */
export const SIGNUP_AGE_CONSENT_SOURCE = "signup:age-18-plus";
export const SIGNUP_AGE_CONSENT_TYPE = "account-eligibility";

export const SIGNUP_AGE_CONFIRMATION_ERROR =
  `Confirm that you are at least ${MINIMUM_ACCOUNT_AGE} years old and agree to the Terms of Service.`;
