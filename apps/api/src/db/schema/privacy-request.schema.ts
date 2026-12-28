import { sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import {
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import {
  PRIVACY_REQUEST_JURISDICTIONS,
  PRIVACY_REQUEST_SOURCES,
  PRIVACY_REQUEST_STATUSES,
  PRIVACY_REQUEST_TYPES,
} from "@snc/shared";
import type {
  PrivacyRequestJurisdiction,
  PrivacyRequestSource,
  PrivacyRequestStatus,
  PrivacyRequestType,
} from "@snc/shared";

import { users } from "./user.schema.js";

/** Inline simple shared registry values so drizzle-kit emits literal check-constraint DDL. */
const sqlStringList = (values: readonly string[]): SQL => sql.join(
  values.map((value) => sql.raw(`'${value}'`)),
  sql.raw(", "),
);

/** Pseudonymous privacy-request and appeal log retained after account erasure. */
export const privacyRequests = pgTable(
  "privacy_requests",
  {
    id: text("id").primaryKey(),
    subjectHash: text("subject_hash").notNull(),
    hashVersion: integer("hash_version").notNull().default(1),
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    requestType: text("request_type").$type<PrivacyRequestType>().notNull(),
    jurisdiction: text("jurisdiction").$type<PrivacyRequestJurisdiction>().notNull().default("co_cpa"),
    source: text("source").$type<PrivacyRequestSource>().notNull(),
    status: text("status").$type<PrivacyRequestStatus>().notNull().default("received"),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull(),
    dueAt: timestamp("due_at", { withTimezone: true }).notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    appealedAt: timestamp("appealed_at", { withTimezone: true }),
    appealDueAt: timestamp("appeal_due_at", { withTimezone: true }),
    appealResolvedAt: timestamp("appeal_resolved_at", { withTimezone: true }),
    resolutionSummary: text("resolution_summary"),
    handledByUserId: text("handled_by_user_id").references(() => users.id, { onDelete: "set null" }),
    exportDayUtc: text("export_day_utc"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("privacy_requests_created_id_idx").on(table.createdAt, table.id),
    index("privacy_requests_status_due_idx").on(table.status, table.dueAt),
    index("privacy_requests_subject_created_idx").on(table.subjectHash, table.createdAt),
    uniqueIndex("privacy_requests_self_export_day_uidx")
      .on(table.subjectHash, table.exportDayUtc)
      .where(sql`${table.source} = 'self_service' AND ${table.requestType} = 'export' AND ${table.exportDayUtc} IS NOT NULL`),
    check("privacy_requests_type_check", sql`request_type IN (${sqlStringList(PRIVACY_REQUEST_TYPES)})`),
    check("privacy_requests_jurisdiction_check", sql`jurisdiction IN (${sqlStringList(PRIVACY_REQUEST_JURISDICTIONS)})`),
    check("privacy_requests_source_check", sql`source IN (${sqlStringList(PRIVACY_REQUEST_SOURCES)})`),
    check("privacy_requests_status_check", sql`status IN (${sqlStringList(PRIVACY_REQUEST_STATUSES)})`),
    check(
      "privacy_requests_export_day_check",
      sql`(source = 'self_service' AND request_type = 'export') OR export_day_utc IS NULL`,
    ),
  ],
);

export type PrivacyRequestRow = typeof privacyRequests.$inferSelect;
