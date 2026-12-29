import type React from "react";

import { Link } from "@tanstack/react-router";

import {
  CONSENT_TEXT_REGISTRY,
  CURRENT_SIGNUP_AGE_CONSENT_TEXT_VERSION,
} from "@snc/shared/consent";

import formStyles from "../../styles/form.module.css";
import styles from "./auth-form.module.css";

const CONSENT_TEXT = CONSENT_TEXT_REGISTRY[CURRENT_SIGNUP_AGE_CONSENT_TEXT_VERSION];

export interface AgeEligibilityConfirmationProps {
  readonly checked: boolean;
  readonly error?: string | undefined;
  readonly onChange: (checked: boolean) => void;
}

/**
 * Neutral account-age and Terms confirmation. The shared threshold and copy version isolate the
 * current policy; no birthdate or birth year is requested. A future birth-year flow replaces this
 * control without changing the rest of the registration form.
 */
export function AgeEligibilityConfirmation({
  checked,
  error,
  onChange,
}: AgeEligibilityConfirmationProps): React.ReactElement {
  return (
    <div className={formStyles.fieldGroup}>
      <label className={styles.consent} htmlFor="register-age-eligibility">
        <input
          id="register-age-eligibility"
          name="ageEligibilityConfirmed"
          type="checkbox"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
          required
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "register-age-eligibility-error" : undefined}
        />
        <span>
          {CONSENT_TEXT.beforeTermsLink}
          <Link to="/terms" className={styles.consentLink}>
            {CONSENT_TEXT.termsLinkText}
          </Link>
          {CONSENT_TEXT.betweenTermsAndPrivacyLinks}
          <Link to="/privacy" className={styles.consentLink}>
            {CONSENT_TEXT.privacyPolicyLinkText}
          </Link>
          {CONSENT_TEXT.afterPrivacyPolicyLink}
        </span>
      </label>
      <span
        id="register-age-eligibility-error"
        className={formStyles.fieldError}
        role={error ? "alert" : undefined}
        aria-live="polite"
      >
        {error ?? ""}
      </span>
    </div>
  );
}
