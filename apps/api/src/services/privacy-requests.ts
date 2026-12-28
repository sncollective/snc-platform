import { randomUUID } from "node:crypto";

import { and, desc, eq, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";

import {
  AppError,
  computePrivacyDueDate,
  ConflictError,
  err,
  isAllowedPrivacyStatusTransition,
  NotFoundError,
  ok,
  ValidationError,
} from "@snc/shared";
import type {
  CreatePrivacyRequest,
  ListPrivacyRequestsQuery,
  ListPrivacyRequestsResponse,
  PrivacyRequest,
  PrivacyRequestResponse,
  Result,
  UpdatePrivacyRequest,
} from "@snc/shared";

import { config } from "../config.js";
import { db } from "../db/connection.js";
import type { DbTransaction } from "../db/connection.js";
import { privacyRequests } from "../db/schema/privacy-request.schema.js";
import type { PrivacyRequestRow } from "../db/schema/privacy-request.schema.js";
import { buildCursorCondition, buildPaginatedResponse, decodeCursor } from "../lib/cursor.js";
import { deriveSubjectHash } from "../lib/privacy-subject.js";
import { toISO, toISOOrNull } from "../lib/response-helpers.js";

// ── Private Helpers ──

const toPrivacyRequest = (row: PrivacyRequestRow): PrivacyRequest => ({
  id: row.id,
  subjectHash: row.subjectHash,
  hashVersion: row.hashVersion,
  userId: row.userId,
  requestType: row.requestType,
  jurisdiction: row.jurisdiction,
  source: row.source,
  status: row.status,
  receivedAt: toISO(row.receivedAt),
  dueAt: toISO(row.dueAt),
  completedAt: toISOOrNull(row.completedAt),
  appealedAt: toISOOrNull(row.appealedAt),
  appealDueAt: toISOOrNull(row.appealDueAt),
  appealResolvedAt: toISOOrNull(row.appealResolvedAt),
  resolutionSummary: row.resolutionSummary,
  handledByUserId: row.handledByUserId,
  exportDayUtc: row.exportDayUtc,
  createdAt: toISO(row.createdAt),
  updatedAt: toISO(row.updatedAt),
});

const responseFor = (row: PrivacyRequestRow): PrivacyRequestResponse => ({
  request: toPrivacyRequest(row),
});

// ── Admin API ──

/** List privacy requests newest-first with optional closed-registry filters and keyset pagination. */
export const listPrivacyRequests = async (
  query: ListPrivacyRequestsQuery,
): Promise<Result<ListPrivacyRequestsResponse>> => {
  const conditions: SQL[] = [];
  if (query.status) conditions.push(eq(privacyRequests.status, query.status));
  if (query.requestType) conditions.push(eq(privacyRequests.requestType, query.requestType));
  if (query.cursor) {
    try {
      const decoded = decodeCursor(query.cursor, { timestampField: "createdAt", idField: "id" });
      conditions.push(buildCursorCondition(privacyRequests.createdAt, privacyRequests.id, decoded, "desc"));
    } catch (error) {
      if (error instanceof ValidationError) return err(error);
      throw error;
    }
  }

  const rows = await db
    .select()
    .from(privacyRequests)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(privacyRequests.createdAt), desc(privacyRequests.id))
    .limit(query.limit + 1);
  const page = buildPaginatedResponse(rows, query.limit, (last) => ({
    createdAt: last.createdAt.toISOString(),
    id: last.id,
  }));
  return ok({
    items: page.items.map(toPrivacyRequest),
    nextCursor: page.nextCursor,
  });
};

/** Create an email-admin request using only the keyed subject hash; the submitted email is not persisted. */
export const createPrivacyRequest = async (
  input: CreatePrivacyRequest,
  actorUserId: string,
  now: Date = new Date(),
): Promise<PrivacyRequestResponse> => {
  const { subjectHash, hashVersion } = deriveSubjectHash(input.subjectEmail, config);
  const [row] = await db.insert(privacyRequests).values({
    id: randomUUID(),
    subjectHash,
    hashVersion,
    requestType: input.requestType,
    jurisdiction: input.jurisdiction,
    source: "email_admin",
    status: "received",
    receivedAt: now,
    dueAt: computePrivacyDueDate(input.jurisdiction, now),
    resolutionSummary: input.resolutionSummary ?? null,
    handledByUserId: actorUserId,
    createdAt: now,
    updatedAt: now,
  }).returning();
  if (!row) throw new AppError("INTERNAL_ERROR", "Privacy request insert returned no row", 500);
  return responseFor(row);
};

/** Apply one allowed lifecycle transition and its statutory timestamps, refusing unknown ids and invalid transitions. */
export const updatePrivacyRequest = async (
  id: string,
  input: UpdatePrivacyRequest,
  actorUserId: string,
  now: Date = new Date(),
): Promise<Result<PrivacyRequestResponse>> => db.transaction(async (tx) => {
  const [current] = await tx.select().from(privacyRequests).where(eq(privacyRequests.id, id)).for("update");
  if (!current) return err(new NotFoundError("Privacy request not found"));
  if (!isAllowedPrivacyStatusTransition(current.status, input.status)) {
    return err(new ConflictError(`Cannot change privacy request status from ${current.status} to ${input.status}`));
  }

  const appealedAt = input.status === "appealed" ? now : current.appealedAt;
  const [row] = await tx.update(privacyRequests).set({
    status: input.status,
    completedAt: input.status === "completed" ? now : current.completedAt,
    appealedAt,
    appealDueAt: input.status === "appealed"
      ? computePrivacyDueDate(current.jurisdiction, now, "appeal")
      : current.appealDueAt,
    appealResolvedAt: input.status === "appeal_resolved" ? now : current.appealResolvedAt,
    resolutionSummary: input.resolutionSummary ?? current.resolutionSummary,
    handledByUserId: actorUserId,
    updatedAt: now,
  }).where(eq(privacyRequests.id, id)).returning();
  if (!row) return err(new NotFoundError("Privacy request not found"));
  return ok(responseFor(row));
});

// ── Self-service audit records ──

/** Atomically insert or refresh the single self-service export record for this subject and UTC day. */
export const recordSelfServiceExport = async (
  user: { readonly id: string; readonly email: string },
  now: Date = new Date(),
): Promise<void> => {
  const { subjectHash, hashVersion } = deriveSubjectHash(user.email, config);
  const exportDayUtc = now.toISOString().slice(0, 10);
  await db.insert(privacyRequests).values({
    id: randomUUID(),
    subjectHash,
    hashVersion,
    userId: user.id,
    requestType: "export",
    jurisdiction: "co_cpa",
    source: "self_service",
    status: "completed",
    receivedAt: now,
    dueAt: computePrivacyDueDate("co_cpa", now),
    completedAt: now,
    exportDayUtc,
    createdAt: now,
    updatedAt: now,
  }).onConflictDoUpdate({
    target: [privacyRequests.subjectHash, privacyRequests.exportDayUtc],
    targetWhere: sql`${privacyRequests.source} = 'self_service' AND ${privacyRequests.requestType} = 'export' AND ${privacyRequests.exportDayUtc} IS NOT NULL`,
    set: {
      completedAt: sql`EXCLUDED.completed_at`,
      updatedAt: sql`EXCLUDED.updated_at`,
    },
  });
};

/** Insert a completed self-service deletion record inside erasure; the subsequent user delete nulls its user FK. */
export const recordSelfServiceDeletion = async (
  tx: DbTransaction,
  user: { readonly id: string; readonly email: string },
  now: Date,
): Promise<void> => {
  const { subjectHash, hashVersion } = deriveSubjectHash(user.email, config);
  await tx.insert(privacyRequests).values({
    id: randomUUID(),
    subjectHash,
    hashVersion,
    userId: user.id,
    requestType: "deletion",
    jurisdiction: "co_cpa",
    source: "self_service",
    status: "completed",
    receivedAt: now,
    dueAt: computePrivacyDueDate("co_cpa", now),
    completedAt: now,
    exportDayUtc: null,
    createdAt: now,
    updatedAt: now,
  });
};
