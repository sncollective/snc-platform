import {
  MAILING_LIST_CONFIRM_TOKEN_TTL_HOURS,
  STUDIO_BUDGET_RANGE_LABELS,
  STUDIO_INQUIRY_SERVICE_LABELS,
  STUDIO_PROJECT_TYPE_LABELS,
  STUDIO_REFERRAL_SOURCE_LABELS,
} from "@snc/shared";
import type { StudioInquiryRecord, StudioInquiryService } from "@snc/shared";

import { config } from "../config.js";

/** Visitor- and stakeholder-facing studio inquiry email copy, centralized for copy review. */
export const STUDIO_INQUIRY_EMAIL_COPY = {
  notificationSubject: "New S/NC Studio client inquiry",
  notificationHeading: "New S/NC Studio client inquiry",
  notificationInboxLink: "Open in the stakeholder inbox",
  confirmationSubject: "We received your S/NC Studio inquiry",
  confirmationHeading: "Thanks for contacting Signal to Noise Collective",
  confirmationIntro: "We received your studio inquiry and are excited to see if you're a good match to collaborate! Madeline will be reviewing your details and will reach out using your preferred contact method.",
  confirmationServices: "You asked about:",
  confirmationOutro: "You do not need to take any further action. We will be in touch soon.",
  notProvided: "Not provided",
} as const;

/** Escape a user-supplied string for safe embedding in an HTML email body. */
export const escapeHtml = (str: string): string =>
  str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

/** Link text of the plain opt-out every marketing email carries. */
export const UNSUBSCRIBE_LINK_TEXT = "Unsubscribe from all emails";

/**
 * Mailing-list double-opt-in copy. Every word is fixed: the address is not verified yet, so
 * nothing the submitter typed is repeated back to it. That keeps S/NC mail from being usable
 * as a relay for a third party's text.
 */
export const MAILING_LIST_CONFIRM_EMAIL_COPY = {
  subject: "Confirm your subscription to S/NC updates",
  heading: "Confirm your subscription",
  intro:
    "Someone asked to receive occasional email updates from Signal to Noise Collective at this address.",
  instruction: `Press the button within ${MAILING_LIST_CONFIRM_TOKEN_TTL_HOURS} hours to confirm your subscription.`,
  buttonText: "Confirm subscription",
  ignore:
    "If you did not ask for this, ignore this email: nothing is sent to this address until you confirm.",
} as const;

/**
 * Format the mailing-list confirmation email from the confirmation page address alone.
 *
 * @param confirmUrl - The `/mailing-list/confirm?token=` address built by the service.
 * @returns Subject, HTML and plain-text bodies with fixed copy only. Transactional: it carries
 *   no `unsubscribeUrl`, so no marketing headers are set on it.
 */
export const buildMailingListConfirmEmail = (input: {
  readonly confirmUrl: string;
}): { subject: string; html: string; text: string } => {
  const confirmUrl = escapeHtml(input.confirmUrl);
  const copy = MAILING_LIST_CONFIRM_EMAIL_COPY;
  return {
    subject: copy.subject,
    html: `<h2>${copy.heading}</h2>
<p>${copy.intro}</p>
<p>${copy.instruction}</p>
<p><a href="${confirmUrl}">${copy.buttonText}</a></p>
<p>${copy.ignore}</p>`,
    text: [
      copy.heading,
      "",
      copy.intro,
      "",
      `${copy.instruction} ${copy.buttonText}: ${input.confirmUrl}`,
      "",
      copy.ignore,
    ].join("\n"),
  };
};

/**
 * Footer of a marketing email: why the recipient is being written to, the configured physical
 * postal address when present, then the plain "Unsubscribe from all emails" link in both body
 * formats. One link opts out of everything without sign-in or a preference center.
 *
 * @param reasonHtml - The "you received this because" sentence, already HTML-escaped.
 * @param postalAddress - Optional override; defaults to the configured organization address.
 */
export const formatUnsubscribeFooter = (
  reasonHtml: string,
  unsubscribeUrl: string,
  postalAddress: string | undefined = config.ORGANIZATION_POSTAL_ADDRESS,
): { html: string; text: string } => {
  const postalAddressHtml = postalAddress === undefined
    ? ""
    : `\n<p style="color: #666; font-size: 12px;">${escapeHtml(postalAddress)}</p>`;
  const unsubscribeText = `${UNSUBSCRIBE_LINK_TEXT}: ${unsubscribeUrl}`;

  return {
    html: `<p style="color: #666; font-size: 12px; margin-top: 24px;">
        ${reasonHtml} <a href="${escapeHtml(unsubscribeUrl)}">${UNSUBSCRIBE_LINK_TEXT}</a>
      </p>${postalAddressHtml}`,
    text: postalAddress === undefined
      ? unsubscribeText
      : `${postalAddress}\n${unsubscribeText}`,
  };
};

const display = (value: string | null): string => value ?? STUDIO_INQUIRY_EMAIL_COPY.notProvided;

/** Format a complete inquiry for the trusted internal stakeholder notification email. */
export const formatStudioInquiryNotificationEmail = (
  inquiry: StudioInquiryRecord,
  inboxUrl: string,
): { subject: string; html: string; text: string } => {
  const services = inquiry.services.map((service) => STUDIO_INQUIRY_SERVICE_LABELS[service]).join(", ");
  const rows: ReadonlyArray<readonly [string, string]> = [
    ["Name", inquiry.name],
    ["Band / artist / project", display(inquiry.bandOrProjectName)],
    ["Email", inquiry.email],
    ["Phone", display(inquiry.phone)],
    ["Preferred contact", inquiry.preferredContactMethod],
    ["Music / project links", display(inquiry.musicLinks)],
    ["Musical background", display(inquiry.background)],
    ["Services", services],
    ["Project type", inquiry.projectType === null ? STUDIO_INQUIRY_EMAIL_COPY.notProvided : STUDIO_PROJECT_TYPE_LABELS[inquiry.projectType]],
    ["Project details", display(inquiry.projectDetails)],
    ["Timeline & availability", display(inquiry.availability)],
    ["Budget / access needs", inquiry.budgetRange === null ? STUDIO_INQUIRY_EMAIL_COPY.notProvided : STUDIO_BUDGET_RANGE_LABELS[inquiry.budgetRange]],
    ["Free demo", display(inquiry.demoInterest)],
    ["Referral source", inquiry.referralSource === null ? STUDIO_INQUIRY_EMAIL_COPY.notProvided : STUDIO_REFERRAL_SOURCE_LABELS[inquiry.referralSource]],
    ["Newsletter opt-in", inquiry.newsletterOptIn ? "Yes" : "No"],
    ["Newsletter consent text version", display(inquiry.newsletterConsentTextVersion)],
    ["Privacy policy version", display(inquiry.newsletterPolicyVersion)],
  ];
  const text = [
    STUDIO_INQUIRY_EMAIL_COPY.notificationHeading,
    "",
    ...rows.map(([label, value]) => `${label}: ${value}`),
    "",
    `${STUDIO_INQUIRY_EMAIL_COPY.notificationInboxLink}: ${inboxUrl}`,
  ].join("\n");
  const htmlRows = rows.map(([label, value]) =>
    `<p><strong>${escapeHtml(label)}:</strong> ${escapeHtml(value).replace(/\n/g, "<br>")}</p>`
  ).join("\n");
  const html = `<h2>${STUDIO_INQUIRY_EMAIL_COPY.notificationHeading}</h2>
${htmlRows}
<p><a href="${escapeHtml(inboxUrl)}">${STUDIO_INQUIRY_EMAIL_COPY.notificationInboxLink}</a></p>`;
  return { subject: STUDIO_INQUIRY_EMAIL_COPY.notificationSubject, html, text };
};

/**
 * Format an abuse-hardened submitter confirmation using fixed copy and enumerated
 * service labels only. No user-supplied free text is echoed to an unverified address.
 */
export const formatStudioInquiryConfirmationEmail = (
  services: readonly StudioInquiryService[],
): { subject: string; html: string; text: string } => {
  const labels = services.map((service) => STUDIO_INQUIRY_SERVICE_LABELS[service]);
  const text = [
    STUDIO_INQUIRY_EMAIL_COPY.confirmationHeading,
    "",
    STUDIO_INQUIRY_EMAIL_COPY.confirmationIntro,
    "",
    STUDIO_INQUIRY_EMAIL_COPY.confirmationServices,
    ...labels.map((label) => `- ${label}`),
    "",
    STUDIO_INQUIRY_EMAIL_COPY.confirmationOutro,
  ].join("\n");
  const html = `<h2>${STUDIO_INQUIRY_EMAIL_COPY.confirmationHeading}</h2>
<p>${STUDIO_INQUIRY_EMAIL_COPY.confirmationIntro}</p>
<p>${STUDIO_INQUIRY_EMAIL_COPY.confirmationServices}</p>
<ul>${labels.map((label) => `<li>${label}</li>`).join("")}</ul>
<p>${STUDIO_INQUIRY_EMAIL_COPY.confirmationOutro}</p>`;
  return { subject: STUDIO_INQUIRY_EMAIL_COPY.confirmationSubject, html, text };
};
