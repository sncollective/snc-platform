import { sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import { DMCA_NOTICE_STATUSES, DMCA_STRIKE_STATUSES } from "@snc/shared";
import type { DmcaNoticeStatus, DmcaRestoreBasis, DmcaStrikeStatus } from "@snc/shared";

import { content } from "./content.schema.js";
import { creatorProfiles } from "./creator.schema.js";
import { users } from "./user.schema.js";

/** Inline registry values so drizzle-kit emits literal check-constraint DDL. */
const sqlStringList = (values: readonly string[]): SQL => sql.join(
  values.map((value) => sql.raw(`'${value}'`)),
  sql.raw(", "),
);

export const dmcaNotices = pgTable(
  "dmca_notices",
  {
    id: text("id").primaryKey(),
    status: text("status").$type<DmcaNoticeStatus>().notNull().default("received"),
    contentId: text("content_id").references(() => content.id, { onDelete: "set null" }),
    targetCreatorId: text("target_creator_id").references(() => creatorProfiles.id, { onDelete: "set null" }),
    targetUserId: text("target_user_id").references(() => users.id, { onDelete: "set null" }),
    targetSubjectHash: text("target_subject_hash"),
    targetSubjectHashVersion: integer("target_subject_hash_version"),
    reportedUrl: text("reported_url").notNull(),
    workDescription: text("work_description").notNull(),
    claimantName: text("claimant_name").notNull(),
    claimantEmail: text("claimant_email").notNull(),
    claimantReference: text("claimant_reference"),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull(),
    previousPublishedAt: timestamp("previous_published_at", { withTimezone: true }),
    alreadyRemovedByCreator: boolean("already_removed_by_creator").notNull().default(false),
    takedownExecutedAt: timestamp("takedown_executed_at", { withTimezone: true }),
    subjectNotifiedAt: timestamp("subject_notified_at", { withTimezone: true }),
    counterNoticeReceivedAt: timestamp("counter_notice_received_at", { withTimezone: true }),
    counterNoticeReference: text("counter_notice_reference"),
    claimantForwardedAt: timestamp("claimant_forwarded_at", { withTimezone: true }),
    putBackEarliestAt: timestamp("put_back_earliest_at", { withTimezone: true }),
    putBackLatestAt: timestamp("put_back_latest_at", { withTimezone: true }),
    litigationHoldAt: timestamp("litigation_hold_at", { withTimezone: true }),
    litigationReference: text("litigation_reference"),
    restoredAt: timestamp("restored_at", { withTimezone: true }),
    restoreBasis: text("restore_basis").$type<DmcaRestoreBasis>(),
    resolutionNotes: text("resolution_notes"),
    handledByUserId: text("handled_by_user_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("dmca_notices_created_id_idx").on(table.createdAt, table.id),
    index("dmca_notices_status_putback_idx").on(table.status, table.putBackLatestAt),
    index("dmca_notices_content_status_idx").on(table.contentId, table.status),
    index("dmca_notices_creator_idx").on(table.targetCreatorId),
    index("dmca_notices_user_idx").on(table.targetUserId),
    check("dmca_notices_status_check", sql`status IN (${sqlStringList(DMCA_NOTICE_STATUSES)})`),
    check(
      "dmca_notices_restore_basis_check",
      sql`(status = 'restored' AND restore_basis IN ('no_action_filed', 'claimant_withdrawn', 'court_resolved')) OR (status <> 'restored' AND restore_basis IS NULL)`,
    ),
    check(
      "dmca_notices_putback_window_check",
      sql`counter_notice_received_at IS NULL OR (put_back_earliest_at IS NOT NULL AND put_back_latest_at IS NOT NULL AND put_back_earliest_at < put_back_latest_at)`,
    ),
    check(
      "dmca_notices_subject_hash_check",
      sql`(target_subject_hash IS NULL AND target_subject_hash_version IS NULL) OR (target_subject_hash IS NOT NULL AND target_subject_hash_version IS NOT NULL)`,
    ),
  ],
);

export const dmcaStrikes = pgTable(
  "dmca_strikes",
  {
    id: text("id").primaryKey(),
    noticeId: text("notice_id").notNull().references(() => dmcaNotices.id, { onDelete: "cascade" }),
    creatorId: text("creator_id").references(() => creatorProfiles.id, { onDelete: "set null" }),
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    subjectHash: text("subject_hash"),
    subjectHashVersion: integer("subject_hash_version"),
    status: text("status").$type<DmcaStrikeStatus>().notNull().default("active"),
    issuedAt: timestamp("issued_at", { withTimezone: true }).notNull().defaultNow(),
    issuedByUserId: text("issued_by_user_id").references(() => users.id, { onDelete: "set null" }),
    retractedAt: timestamp("retracted_at", { withTimezone: true }),
    retractedByUserId: text("retracted_by_user_id").references(() => users.id, { onDelete: "set null" }),
    retractionReason: text("retraction_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("dmca_strikes_notice_uidx").on(table.noticeId),
    index("dmca_strikes_creator_status_issued_idx").on(table.creatorId, table.status, table.issuedAt),
    index("dmca_strikes_user_status_issued_idx").on(table.userId, table.status, table.issuedAt),
    index("dmca_strikes_subject_status_issued_idx").on(table.subjectHash, table.status, table.issuedAt),
    check("dmca_strikes_status_check", sql`status IN (${sqlStringList(DMCA_STRIKE_STATUSES)})`),
    check(
      "dmca_strikes_retracted_consistency_check",
      sql`(status = 'active' AND retracted_at IS NULL) OR (status = 'retracted' AND retracted_at IS NOT NULL)`,
    ),
    check(
      "dmca_strikes_subject_hash_check",
      sql`(subject_hash IS NULL AND subject_hash_version IS NULL) OR (subject_hash IS NOT NULL AND subject_hash_version IS NOT NULL)`,
    ),
  ],
);

export type DmcaNoticeRow = typeof dmcaNotices.$inferSelect;
export type DmcaStrikeRow = typeof dmcaStrikes.$inferSelect;
