import { z } from "zod";

import { CURRENT_MAILING_LIST_CONSENT_TEXT_VERSION, PRIVACY_POLICY_VERSION } from "./consent.js";

// ── Constants ──

/**
 * Subscriber lifecycle: `pending` from the signup until the confirmation link is used,
 * `active` until an opt-out, and `unsubscribed` from then on.
 */
export const MAILING_LIST_STATUSES = ["pending", "active", "unsubscribed"] as const;
export type MailingListStatus = (typeof MAILING_LIST_STATUSES)[number];
export const MailingListStatusSchema = z.enum(MAILING_LIST_STATUSES);

/** Every state transition the append-only consent history records. */
export const MAILING_LIST_CONSENT_EVENT_TYPES = [
  "requested",
  "confirmed",
  "unsubscribed",
  "admin_unsubscribed",
] as const;
export type MailingListConsentEventType = (typeof MAILING_LIST_CONSENT_EVENT_TYPES)[number];
export const MailingListConsentEventTypeSchema = z.enum(MAILING_LIST_CONSENT_EVENT_TYPES);

/** Where a consent event came from: the signup form, the confirmation link or an opt-out. */
export const MAILING_LIST_CONSENT_SOURCES = [
  "web_subscribe",
  "email_confirm",
  "one_click_unsubscribe",
  "web_unsubscribe",
  "admin",
] as const;
export type MailingListConsentSource = (typeof MAILING_LIST_CONSENT_SOURCES)[number];
export const MailingListConsentSourceSchema = z.enum(MAILING_LIST_CONSENT_SOURCES);

/** How long a confirmation link stays usable after the signup email goes out. */
export const MAILING_LIST_CONFIRM_TOKEN_TTL_HOURS = 48;

// ── Public Schemas ──

/**
 * Signup form body. Consent must be the literal `true`, and the policy and consent-text
 * versions must be the current ones, so a submission records exactly the copy that was shown.
 */
export const SubscribeMailingListSchema = z.object({
  name: z.string().trim().min(1).max(200),
  email: z.string().trim().email().max(254),
  consent: z.literal(true),
  policyVersion: z.literal(PRIVACY_POLICY_VERSION),
  consentTextVersion: z.literal(CURRENT_MAILING_LIST_CONSENT_TEXT_VERSION),
});
export type SubscribeMailingListRequest = z.infer<typeof SubscribeMailingListSchema>;

/** The same answer for every accepted submission, whether or not anything was sent. */
export const SubscribeMailingListResponseSchema = z.object({ submitted: z.literal(true) });
export type SubscribeMailingListResponse = z.infer<typeof SubscribeMailingListResponseSchema>;

export const ConfirmMailingListSchema = z.object({
  token: z.string().min(1).max(2048),
});
export type ConfirmMailingListRequest = z.infer<typeof ConfirmMailingListSchema>;

export const ConfirmMailingListResponseSchema = z.object({ confirmed: z.literal(true) });
export type ConfirmMailingListResponse = z.infer<typeof ConfirmMailingListResponseSchema>;

// ── Admin Schemas ──

export const ListMailingListQuerySchema = z.object({
  status: z.enum(["active", "pending", "unsubscribed", "all"]).default("active"),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.string().optional(),
});
export type ListMailingListQuery = z.infer<typeof ListMailingListQuerySchema>;

export const MailingListSubscriberItemSchema = z.object({
  id: z.string(),
  email: z.string(),
  name: z.string(),
  status: MailingListStatusSchema,
  confirmedAt: z.string().nullable(),
  unsubscribedAt: z.string().nullable(),
  lastConfirmationSentAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type MailingListSubscriberItem = z.infer<typeof MailingListSubscriberItemSchema>;

/** Counts across every subscriber, whatever the list filter is. */
export const MailingListCountsSchema = z.object({
  active: z.number().int().nonnegative(),
  pending: z.number().int().nonnegative(),
  unsubscribed: z.number().int().nonnegative(),
  total: z.number().int().nonnegative(),
});
export type MailingListCounts = z.infer<typeof MailingListCountsSchema>;

export const ListMailingListResponseSchema = z.object({
  items: z.array(MailingListSubscriberItemSchema),
  nextCursor: z.string().nullable(),
  counts: MailingListCountsSchema,
});
export type ListMailingListResponse = z.infer<typeof ListMailingListResponseSchema>;

export const AdminUnsubscribeMailingListResponseSchema = z.object({
  unsubscribed: z.literal(true),
});
export type AdminUnsubscribeMailingListResponse = z.infer<
  typeof AdminUnsubscribeMailingListResponseSchema
>;

export const AdminDeleteMailingListResponseSchema = z.object({ deleted: z.literal(true) });
export type AdminDeleteMailingListResponse = z.infer<typeof AdminDeleteMailingListResponseSchema>;
