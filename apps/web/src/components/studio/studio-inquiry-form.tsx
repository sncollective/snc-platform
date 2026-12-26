import { useState } from "react";
import type React from "react";
import { Link } from "@tanstack/react-router";
import { clsx } from "clsx/lite";
import { email, maxLength, minLength, safeParse, z } from "zod/mini";

import {
  CONSENT_TEXT_REGISTRY,
  CURRENT_STUDIO_NEWSLETTER_CONSENT_TEXT_VERSION,
  STUDIO_BUDGET_RANGE_LABELS,
  STUDIO_BUDGET_RANGES,
  STUDIO_CONTACT_METHODS,
  STUDIO_DEMO_INTEREST_VALUES,
  STUDIO_INQUIRY_SERVICE_LABELS,
  STUDIO_INQUIRY_SERVICES,
  STUDIO_PROJECT_TYPE_LABELS,
  STUDIO_PROJECT_TYPES,
  STUDIO_REFERRAL_SOURCE_LABELS,
  STUDIO_REFERRAL_SOURCES,
} from "@snc/shared";
import type { StudioContactMethod } from "@snc/shared";

import { apiMutate } from "../../lib/fetch-utils.js";
import { extractFieldErrors } from "../../lib/form-utils.js";
import formStyles from "../../styles/form.module.css";
import { STUDIO_INQUIRY_COPY as COPY } from "./studio-inquiry-copy.js";
import styles from "./studio-inquiry-form.module.css";

const INQUIRY_FORM_SCHEMA = z.object({
  name: z.string().check(
    minLength(1, COPY.errors.name),
    maxLength(100, "Name must be 100 characters or less"),
  ),
  email: email(COPY.errors.email).check(
    maxLength(254, "Email must be 254 characters or less"),
  ),
  services: z.array(z.enum(STUDIO_INQUIRY_SERVICES)).check(
    minLength(1, COPY.errors.services),
  ),
});

const CONSENT_TEXT = CONSENT_TEXT_REGISTRY[CURRENT_STUDIO_NEWSLETTER_CONSENT_TEXT_VERSION];
const FIELD_NAMES = ["name", "email", "phone", "services"] as const;
type FieldName = (typeof FIELD_NAMES)[number];

interface StudioInquiryFormProps {
  readonly freeDemoEnabled?: boolean;
  /** Heading level for the form title; section legends nest beneath it. */
  readonly headingLevel?: "h2" | "h3";
  /** Render the form's own heading and short intro (disable when a page supplies its own preamble). */
  readonly showHeading?: boolean;
}

const optionalValue = (value: FormDataEntryValue | null): string | undefined => {
  const text = typeof value === "string" ? value.trim() : "";
  return text || undefined;
};
/** Visual asterisk for a required field; the control's `required` attribute carries the semantics. */
function RequiredMarker(): React.ReactElement {
  return <span className={formStyles.requiredMarker} aria-hidden="true">*</span>;
}

export function StudioInquiryForm({
  freeDemoEnabled = true,
  headingLevel = "h2",
  showHeading = true,
}: StudioInquiryFormProps): React.ReactElement {
  const [preferredContactMethod, setPreferredContactMethod] = useState<StudioContactMethod>("email");
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldName, string>>>({});
  const [serverError, setServerError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const Heading = headingLevel;
  const phoneRequired = preferredContactMethod === "phone" || preferredContactMethod === "sms";

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setServerError("");
    const formData = new FormData(event.currentTarget);
    const candidate = {
      name: String(formData.get("name") ?? "").trim(),
      email: String(formData.get("email") ?? "").trim(),
      services: formData.getAll("services").map(String),
    };
    const result = safeParse(INQUIRY_FORM_SCHEMA, candidate);
    const errors = result.success
      ? {} as Partial<Record<FieldName, string>>
      : extractFieldErrors(result.error.issues, FIELD_NAMES);
    const phone = optionalValue(formData.get("phone"));
    if (phoneRequired && (phone?.length ?? 0) < 7) errors.phone = COPY.errors.phone;
    setFieldErrors(errors);
    if (!result.success || Object.keys(errors).length > 0) return;

    const newsletterOptIn = formData.get("newsletterOptIn") === "on";
    const body = {
      ...result.data,
      bandOrProjectName: optionalValue(formData.get("bandOrProjectName")),
      phone,
      preferredContactMethod,
      musicLinks: optionalValue(formData.get("musicLinks")),
      background: optionalValue(formData.get("background")),
      projectType: optionalValue(formData.get("projectType")),
      projectDetails: optionalValue(formData.get("projectDetails")),
      availability: optionalValue(formData.get("availability")),
      budgetRange: optionalValue(formData.get("budgetRange")),
      ...(freeDemoEnabled && { demoInterest: optionalValue(formData.get("demoInterest")) }),
      referralSource: optionalValue(formData.get("referralSource")),
      newsletterOptIn,
      ...(newsletterOptIn && {
        newsletterConsentTextVersion: CURRENT_STUDIO_NEWSLETTER_CONSENT_TEXT_VERSION,
      }),
      contactRef: optionalValue(formData.get("contactRef")),
    };

    setIsSubmitting(true);
    try {
      await apiMutate("/api/studio/inquiries", { method: "POST", body });
      setIsSubmitted(true);
    } catch {
      setServerError(COPY.serverError);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isSubmitted) {
    return (
      <section className={styles.section}>
        <div className={styles.success} role="status">
          <Heading className={styles.successHeading}>{COPY.successHeading}</Heading>
          <p className={styles.successMessage}>{COPY.successMessage}</p>
        </div>
      </section>
    );
  }

  return (
    <section className={styles.section}>
      {showHeading && (
        <>
          <Heading className={styles.heading}>{COPY.heading}</Heading>
          <p className={styles.subheading}>{COPY.intro}</p>
        </>
      )}
      <form className={styles.form} onSubmit={(event) => { void handleSubmit(event); }} noValidate>
        <div className={styles.honeypot} aria-hidden="true">
          <label htmlFor="inquiry-contact-ref">Contact reference</label>
          <input id="inquiry-contact-ref" name="contactRef" type="text" tabIndex={-1} autoComplete="off" />
        </div>

        <p className={formStyles.fieldHint}>Fields marked * are required.</p>

        <fieldset className={styles.fieldset}>
          <legend className={styles.legend}>{COPY.aboutHeading}</legend>
          <div className={formStyles.fieldGroup}>
            <label htmlFor="inquiry-name" className={formStyles.label}>
              {COPY.name}
              <RequiredMarker />
            </label>
            <input
              id="inquiry-name" name="name" type="text" autoComplete="name" required
              aria-describedby={clsx("inquiry-name-hint", fieldErrors.name && "inquiry-name-error")}
              className={clsx(formStyles.input, fieldErrors.name && formStyles.inputError)}
            />
            <span id="inquiry-name-hint" className={formStyles.fieldHint}>{COPY.nameHint}</span>
            {fieldErrors.name && <span id="inquiry-name-error" className={formStyles.fieldError} role="alert">{fieldErrors.name}</span>}
          </div>
          <div className={formStyles.fieldGroup}>
            <label htmlFor="inquiry-band" className={formStyles.label}>{COPY.bandOrProjectName}</label>
            <input id="inquiry-band" name="bandOrProjectName" type="text" aria-describedby="inquiry-band-hint" className={formStyles.input} />
            <span id="inquiry-band-hint" className={formStyles.fieldHint}>{COPY.bandOrProjectHint}</span>
          </div>
          <div className={formStyles.fieldGroup}>
            <label htmlFor="inquiry-email" className={formStyles.label}>
              {COPY.email}
              <RequiredMarker />
            </label>
            <input
              id="inquiry-email" name="email" type="email" autoComplete="email" required
              aria-describedby={fieldErrors.email ? "inquiry-email-error" : undefined}
              className={clsx(formStyles.input, fieldErrors.email && formStyles.inputError)}
            />
            {fieldErrors.email && <span id="inquiry-email-error" className={formStyles.fieldError} role="alert">{fieldErrors.email}</span>}
          </div>
          <div className={formStyles.fieldGroup}>
            <label htmlFor="inquiry-phone" className={formStyles.label}>
              {COPY.phone}
              {phoneRequired && <RequiredMarker />}
            </label>
            <input
              id="inquiry-phone" name="phone" type="tel" autoComplete="tel" required={phoneRequired}
              aria-describedby={clsx("inquiry-phone-hint", fieldErrors.phone && "inquiry-phone-error")}
              className={clsx(formStyles.input, fieldErrors.phone && formStyles.inputError)}
            />
            <span id="inquiry-phone-hint" className={formStyles.fieldHint}>{COPY.phoneHint}</span>
            {fieldErrors.phone && <span id="inquiry-phone-error" className={formStyles.fieldError} role="alert">{fieldErrors.phone}</span>}
          </div>
          <div className={formStyles.fieldGroup}>
            <label htmlFor="inquiry-contact" className={formStyles.label}>{COPY.preferredContact}</label>
            <select
              id="inquiry-contact" name="preferredContactMethod" value={preferredContactMethod}
              onChange={(event) => setPreferredContactMethod(event.target.value as StudioContactMethod)}
              className={formStyles.select}
            >
              {STUDIO_CONTACT_METHODS.map((method) => <option key={method} value={method}>{COPY.contactMethods[method]}</option>)}
            </select>
          </div>
          <div className={formStyles.fieldGroup}>
            <label htmlFor="inquiry-links" className={formStyles.label}>{COPY.musicLinks}</label>
            <textarea id="inquiry-links" name="musicLinks" aria-describedby="inquiry-links-hint" className={formStyles.textarea} />
            <span id="inquiry-links-hint" className={formStyles.fieldHint}>{COPY.musicLinksHint}</span>
          </div>
          <div className={formStyles.fieldGroup}>
            <label htmlFor="inquiry-background" className={formStyles.label}>{COPY.background}</label>
            <textarea id="inquiry-background" name="background" aria-describedby="inquiry-background-hint" className={formStyles.textarea} />
            <span id="inquiry-background-hint" className={formStyles.fieldHint}>{COPY.backgroundHint}</span>
          </div>
        </fieldset>

        <fieldset className={styles.fieldset} aria-describedby={clsx("inquiry-services-hint", fieldErrors.services && "inquiry-services-error")}>
          <legend className={styles.legend}>{COPY.projectHeading}</legend>
          <span className={styles.groupLabel}>
            {COPY.services}
            <RequiredMarker />
          </span>
          <div className={styles.choiceGrid}>
            {STUDIO_INQUIRY_SERVICES.map((service) => (
              <label key={service} className={styles.choice}>
                <input type="checkbox" name="services" value={service} />
                <span>{STUDIO_INQUIRY_SERVICE_LABELS[service]}</span>
              </label>
            ))}
          </div>
          <span id="inquiry-services-hint" className={formStyles.fieldHint}>{COPY.servicesHint}</span>
          {fieldErrors.services && <span id="inquiry-services-error" className={formStyles.fieldError} role="alert">{fieldErrors.services}</span>}
          <div className={formStyles.fieldGroup}>
            <label htmlFor="inquiry-project-type" className={formStyles.label}>{COPY.projectType}</label>
            <select id="inquiry-project-type" name="projectType" defaultValue="" className={formStyles.select}>
              <option value="">{COPY.selectPlaceholder}</option>
              {STUDIO_PROJECT_TYPES.map((type) => <option key={type} value={type}>{STUDIO_PROJECT_TYPE_LABELS[type]}</option>)}
            </select>
          </div>
          <div className={formStyles.fieldGroup}>
            <label htmlFor="inquiry-details" className={formStyles.label}>{COPY.projectDetails}</label>
            <textarea id="inquiry-details" name="projectDetails" aria-describedby="inquiry-details-hint" className={formStyles.textarea} />
            <span id="inquiry-details-hint" className={formStyles.fieldHint}>{COPY.projectDetailsHint}</span>
          </div>
          <div className={formStyles.fieldGroup}>
            <label htmlFor="inquiry-availability" className={formStyles.label}>{COPY.availability}</label>
            <textarea id="inquiry-availability" name="availability" aria-describedby="inquiry-availability-hint" className={formStyles.textarea} />
            <span id="inquiry-availability-hint" className={formStyles.fieldHint}>{COPY.availabilityHint}</span>
          </div>
          <div className={formStyles.fieldGroup}>
            <label htmlFor="inquiry-budget" className={formStyles.label}>{COPY.budgetRange}</label>
            <select
              id="inquiry-budget"
              name="budgetRange"
              defaultValue=""
              aria-describedby="inquiry-budget-hint"
              className={formStyles.select}
            >
              <option value="">{COPY.selectPlaceholder}</option>
              {STUDIO_BUDGET_RANGES.map((range) => <option key={range} value={range}>{STUDIO_BUDGET_RANGE_LABELS[range]}</option>)}
            </select>
            <span id="inquiry-budget-hint" className={formStyles.fieldHint}>{COPY.budgetRangeHint}</span>
          </div>
        </fieldset>

        <fieldset className={styles.fieldset}>
          <legend className={styles.legend}>{COPY.contactHeading}</legend>
          {freeDemoEnabled && (
            <fieldset className={styles.nestedFieldset}>
              <legend className={styles.groupLabel}>{COPY.demoLegend}</legend>
              <div className={styles.choiceRow}>
                {STUDIO_DEMO_INTEREST_VALUES.map((value) => (
                  <label key={value} className={styles.choice}>
                    <input type="radio" name="demoInterest" value={value} />
                    <span>{COPY.demoOptions[value]}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <div className={formStyles.fieldGroup}>
            <label htmlFor="inquiry-referral" className={formStyles.label}>{COPY.referralSource}</label>
            <select id="inquiry-referral" name="referralSource" defaultValue="" className={formStyles.select}>
              <option value="">{COPY.selectPlaceholder}</option>
              {STUDIO_REFERRAL_SOURCES.map((source) => <option key={source} value={source}>{STUDIO_REFERRAL_SOURCE_LABELS[source]}</option>)}
            </select>
          </div>
          <label className={styles.consent}>
            <input
              type="checkbox"
              name="newsletterOptIn"
              aria-describedby="inquiry-newsletter-confirmation"
            />
            <span>
              {CONSENT_TEXT.beforePrivacyPolicyLink}
              <Link to="/privacy" className={styles.privacyLink}>{CONSENT_TEXT.privacyPolicyLinkText}</Link>
              {CONSENT_TEXT.afterPrivacyPolicyLink}
            </span>
          </label>
          <span id="inquiry-newsletter-confirmation" className={formStyles.fieldHint}>
            If you opt in, look for a separate confirmation email. Your subscription starts only
            after you confirm it.
          </span>
        </fieldset>

        <div
          className={formStyles.serverError}
          role={serverError ? "alert" : undefined}
          aria-live="polite"
          style={serverError ? undefined : { visibility: "hidden" }}
        >
          {serverError || "\u00A0"}
        </div>
        <button
          type="submit"
          className={clsx(formStyles.submitButton, styles.submitButton)}
          disabled={isSubmitting}
        >
          {isSubmitting ? COPY.submitting : COPY.submit}
        </button>
      </form>
    </section>
  );
}
