import { check, index, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";

import {
  MAILING_LIST_CONSENT_EVENT_TYPES,
  MAILING_LIST_CONSENT_SOURCES,
  MAILING_LIST_STATUSES,
} from "@snc/shared";
import type {
  MailingListConsentEventType,
  MailingListConsentSource,
  MailingListStatus,
} from "@snc/shared";

// ── Private Helpers ──

/**
 * `'a', 'b'` from a shared registry tuple, inlined rather than bound, so drizzle-kit writes
 * literal DDL and the generated migration carries the values. The registry entries are plain
 * snake-case identifiers; anything else is a programming error, not a value to escape.
 */
const sqlStringList = (values: readonly string[]): SQL => {
  for (const value of values) {
    if (!/^[a-z_]+$/.test(value)) {
      throw new Error(`Registry value is not a plain identifier: ${JSON.stringify(value)}`);
    }
  }
  return sql.join(
    values.map((value) => sql.raw(`'${value}'`)),
    sql.raw(", "),
  );
};

// ── Mailing List Subscribers ──

/**
 * The current state of one mailing-list address. `email` is unique case-insensitively through
 * the `lower(email)` unique index, so a resubmission in another casing resolves to this row.
 * The state-timestamp `CHECK` keeps `status` and its evidence in step: a `pending` row has
 * confirmed nothing and withdrawn nothing, an `active` row has a confirmation and no
 * withdrawal, and an `unsubscribed` row carries the instant it was withdrawn.
 */
export const mailingListSubscribers = pgTable(
  "mailing_list_subscribers",
  {
    id: text("id").primaryKey(),
    email: text("email").notNull(),
    name: text("name").notNull(),
    status: text("status").$type<MailingListStatus>().notNull().default("pending"),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    unsubscribedAt: timestamp("unsubscribed_at", { withTimezone: true }),
    lastConfirmationSentAt: timestamp("last_confirmation_sent_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("mailing_list_subscribers_lower_email_uidx").on(sql`lower(${table.email})`),
    index("mailing_list_subscribers_status_created_idx").on(
      table.status,
      table.createdAt,
      table.id,
    ),
    check(
      "mailing_list_subscribers_status_check",
      sql`status IN (${sqlStringList(MAILING_LIST_STATUSES)})`,
    ),
    check(
      "mailing_list_subscribers_state_timestamps_check",
      sql`(status = 'pending' AND confirmed_at IS NULL AND unsubscribed_at IS NULL) OR (status = 'active' AND confirmed_at IS NOT NULL AND unsubscribed_at IS NULL) OR (status = 'unsubscribed' AND unsubscribed_at IS NOT NULL)`,
    ),
  ],
);

// ── Mailing List Consent Events ──

/**
 * Append-only consent history for the mailing list: one row per `requested`, `confirmed`,
 * `unsubscribed` or `admin_unsubscribed` transition. Rows are never updated, and are removed
 * only with their subscriber. `policyVersion` and `consentTextVersion` record the copy a
 * confirmation agreed to; a withdrawal writes no text version, because nobody agreed to
 * checkbox copy on the way out.
 */
export const mailingListConsentEvents = pgTable(
  "mailing_list_consent_events",
  {
    id: text("id").primaryKey(),
    subscriberId: text("subscriber_id")
      .notNull()
      .references(() => mailingListSubscribers.id, { onDelete: "cascade" }),
    eventType: text("event_type").$type<MailingListConsentEventType>().notNull(),
    policyVersion: text("policy_version").notNull(),
    consentTextVersion: text("consent_text_version"),
    source: text("source").$type<MailingListConsentSource>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("mailing_list_consent_events_sub_created_idx").on(
      table.subscriberId,
      table.createdAt,
      table.id,
    ),
    check(
      "mailing_list_consent_events_event_type_check",
      sql`event_type IN (${sqlStringList(MAILING_LIST_CONSENT_EVENT_TYPES)})`,
    ),
    check(
      "mailing_list_consent_events_source_check",
      sql`source IN (${sqlStringList(MAILING_LIST_CONSENT_SOURCES)})`,
    ),
  ],
);

// ── Row Types ──

export type MailingListSubscriberRow = typeof mailingListSubscribers.$inferSelect;
export type MailingListConsentEventRow = typeof mailingListConsentEvents.$inferSelect;
