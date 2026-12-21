import { useEffect, useRef, useState } from "react";
import type React from "react";
import { Link } from "@tanstack/react-router";
import { clsx } from "clsx/lite";
import { email, maxLength, minLength, safeParse, z } from "zod/mini";

import {
  CONSENT_TEXT_REGISTRY,
  CURRENT_MAILING_LIST_CONSENT_TEXT_VERSION,
  PRIVACY_POLICY_VERSION,
} from "@snc/shared";
import type { SubscribeMailingListRequest, SubscribeMailingListResponse } from "@snc/shared";

import { isApiServerError } from "../../lib/errors.js";
import { apiMutate } from "../../lib/fetch-utils.js";
import { extractFieldErrors } from "../../lib/form-utils.js";
import errorStyles from "../../styles/error-alert.module.css";
import formStyles from "../../styles/form.module.css";
import successStyles from "../../styles/success-alert.module.css";
import styles from "./mailing-list-signup-form.module.css";

// ── Private Constants ──

/** Rate limit of the subscribe endpoint: refusals say so instead of looking like an outage. */
const RATE_LIMIT_STATUS = 429;

const COPY = {
  name: "Name",
  email: "Email",
  submit: "Subscribe",
  submitting: "Subscribing…",
  confirmed: "Check your email to confirm your subscription.",
  errors: {
    name: "Enter your name.",
    nameTooLong: "Name must be 200 characters or less.",
    email: "Enter a valid email address.",
    emailTooLong: "Email must be 254 characters or less.",
    consent: "Please agree to receiving updates before subscribing.",
  },
  serverErrors: {
    /** A 400 means the server refused the payload itself, which a reload refreshes. */
    refused: "The signup could not be accepted. Reload this page and try again.",
    rateLimited: "Too many signups in a short time. Please wait a minute and try again.",
    failed: "Your signup did not go through. Please try again.",
  },
} as const;

const SIGNUP_SCHEMA = z.object({
  name: z.string().check(
    minLength(1, COPY.errors.name),
    maxLength(200, COPY.errors.nameTooLong),
  ),
  email: email(COPY.errors.email).check(maxLength(254, COPY.errors.emailTooLong)),
});

const FIELD_NAMES = ["name", "email"] as const;
type FieldName = (typeof FIELD_NAMES)[number];

const CONSENT_TEXT = CONSENT_TEXT_REGISTRY[CURRENT_MAILING_LIST_CONSENT_TEXT_VERSION];

type Status = "idle" | "submitting" | "submitted";

// ── Private Helpers ──

/** Why the endpoint refused, in words the visitor can act on. */
const serverErrorMessage = (error: unknown): string => {
  if (!isApiServerError(error)) return COPY.serverErrors.failed;
  if (error.statusCode === RATE_LIMIT_STATUS) return COPY.serverErrors.rateLimited;
  if (error.statusCode === 400) return COPY.serverErrors.refused;
  return COPY.serverErrors.failed;
};

// ── Public API ──

/**
 * Mailing-list signup: name, email and a required consent checkbox, posted to the
 * double-opt-in subscribe endpoint. Nothing is subscribed here: the confirmation email is
 * what opts the address in, so success reads as "check your email", and the endpoint's answer
 * is the same whether the address was new, pending, active or unsubscribed.
 *
 * It expects a heading from its parent (the landing page's "Stay in the loop").
 */
export function MailingListSignupForm(): React.ReactElement {
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldName, string>>>({});
  const [consentError, setConsentError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const confirmationRef = useRef<HTMLParagraphElement>(null);

  // The form gives way to the confirmation, so focus follows the message that replaced it.
  useEffect(() => {
    if (status === "submitted") confirmationRef.current?.focus();
  }, [status]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setServerError(null);

    const formData = new FormData(event.currentTarget);
    const result = safeParse(SIGNUP_SCHEMA, {
      name: String(formData.get("name") ?? "").trim(),
      email: String(formData.get("email") ?? "").trim(),
    });
    const errors = result.success
      ? ({} as Partial<Record<FieldName, string>>)
      : extractFieldErrors(result.error.issues, FIELD_NAMES);
    const consented = formData.get("consent") === "on";
    setFieldErrors(errors);
    setConsentError(consented ? null : COPY.errors.consent);
    if (!result.success || !consented) return;

    const body: SubscribeMailingListRequest = {
      ...result.data,
      consent: true,
      policyVersion: PRIVACY_POLICY_VERSION,
      consentTextVersion: CURRENT_MAILING_LIST_CONSENT_TEXT_VERSION,
    };

    setStatus("submitting");
    try {
      await apiMutate<SubscribeMailingListResponse>("/api/mailing-list/subscribe", {
        body,
      });
      setStatus("submitted");
    } catch (error) {
      setServerError(serverErrorMessage(error));
      setStatus("idle");
    }
  };

  return (
    <div className={styles.signup}>
      {/* Both regions stay mounted, so a message is announced rather than silently inserted. */}
      <div role="status" aria-live="polite" className={styles.region}>
        {status === "submitting" && <p className={styles.progress}>{COPY.submitting}</p>}
        {status === "submitted" && (
          <p ref={confirmationRef} tabIndex={-1} className={successStyles.success}>
            {COPY.confirmed}
          </p>
        )}
      </div>

      <div role="alert" className={styles.region}>
        {serverError !== null && <p className={errorStyles.error}>{serverError}</p>}
      </div>

      {status !== "submitted" && (
        <form
          className={styles.form}
          aria-label="Mailing list signup"
          onSubmit={(event) => { void handleSubmit(event); }}
          noValidate
        >
          <div className={formStyles.fieldGroup}>
            <label htmlFor="mailing-list-name" className={formStyles.label}>
              {COPY.name}
            </label>
            <input
              id="mailing-list-name"
              name="name"
              type="text"
              autoComplete="name"
              required
              maxLength={200}
              aria-invalid={fieldErrors.name ? true : undefined}
              aria-describedby={fieldErrors.name ? "mailing-list-name-error" : undefined}
              className={clsx(formStyles.input, fieldErrors.name && formStyles.inputError)}
            />
            {fieldErrors.name && (
              <span id="mailing-list-name-error" className={formStyles.fieldError} role="alert">
                {fieldErrors.name}
              </span>
            )}
          </div>

          <div className={formStyles.fieldGroup}>
            <label htmlFor="mailing-list-email" className={formStyles.label}>
              {COPY.email}
            </label>
            <input
              id="mailing-list-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              maxLength={254}
              aria-invalid={fieldErrors.email ? true : undefined}
              aria-describedby={fieldErrors.email ? "mailing-list-email-error" : undefined}
              className={clsx(formStyles.input, fieldErrors.email && formStyles.inputError)}
            />
            {fieldErrors.email && (
              <span id="mailing-list-email-error" className={formStyles.fieldError} role="alert">
                {fieldErrors.email}
              </span>
            )}
          </div>

          <div className={formStyles.fieldGroup}>
            <label className={styles.consent}>
              <input
                type="checkbox"
                name="consent"
                required
                aria-invalid={consentError ? true : undefined}
                aria-describedby={consentError ? "mailing-list-consent-error" : undefined}
              />
              <span>
                {CONSENT_TEXT.beforePrivacyPolicyLink}
                <Link to="/privacy" className={styles.privacyLink}>
                  {CONSENT_TEXT.privacyPolicyLinkText}
                </Link>
                {CONSENT_TEXT.afterPrivacyPolicyLink}
              </span>
            </label>
            {consentError && (
              <span id="mailing-list-consent-error" className={formStyles.fieldError} role="alert">
                {consentError}
              </span>
            )}
          </div>

          {/* The label stays put while in flight; progress is announced by the status region. */}
          <button type="submit" className={formStyles.submitButton} disabled={status === "submitting"}>
            {COPY.submit}
          </button>
        </form>
      )}
    </div>
  );
}
