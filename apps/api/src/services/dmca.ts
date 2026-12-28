import { randomUUID } from "node:crypto";

import {
  and,
  asc,
  desc,
  eq,
  gt,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  ne,
  or,
  sql,
} from "drizzle-orm";
import type { SQL } from "drizzle-orm";

import {
  addUsFederalBusinessDays,
  ConflictError,
  DMCA_ACTIVE_TAKEDOWN_STATUSES,
  DMCA_COUNTER_NOTICE_MAX_BUSINESS_DAYS,
  DMCA_COUNTER_NOTICE_MIN_BUSINESS_DAYS,
  DMCA_REPEAT_INFRINGER_THRESHOLD,
  DMCA_REPEAT_INFRINGER_WINDOW_DAYS,
  err,
  isAllowedDmcaNoticeTransition,
  isLibraryAssetKey,
  NotFoundError,
  ok,
  ValidationError,
} from "@snc/shared";
import type {
  CreateDmcaNotice,
  DmcaNotice,
  DmcaNoticeResponse,
  DmcaNoticeStatus,
  DmcaRestoreResponse,
  DmcaStrike,
  DmcaStrikeResponse,
  DmcaTakedownResponse,
  ExecuteDmcaTakedown,
  ListDmcaNoticesQuery,
  ListDmcaNoticesResponse,
  ListDmcaStrikesQuery,
  ListDmcaStrikesResponse,
  RecordDmcaCounterNotice,
  RecordDmcaLitigationHold,
  RecordDmcaNotifications,
  RejectDmcaNotice,
  ResolveDmcaNotice,
  RestoreDmcaNotice,
  Result,
  RetractDmcaStrike,
} from "@snc/shared";

import { config } from "../config.js";
import { db } from "../db/connection.js";
import type { DbTransaction } from "../db/connection.js";
import { content } from "../db/schema/content.schema.js";
import { creatorMembers, creatorProfiles } from "../db/schema/creator.schema.js";
import { dmcaNotices, dmcaStrikes } from "../db/schema/dmca.schema.js";
import type { DmcaNoticeRow, DmcaStrikeRow } from "../db/schema/dmca.schema.js";
import { channelContent } from "../db/schema/playout-queue.schema.js";
import { users } from "../db/schema/user.schema.js";
import { buildCursorCondition, buildPaginatedResponse, decodeCursor, decodeRawCursor } from "../lib/cursor.js";
import { deriveSubjectHash } from "../lib/privacy-subject.js";
import { toISO, toISOOrNull } from "../lib/response-helpers.js";
import { clearFeaturedLiveCreator } from "./broadcast-carry.js";

const DAY_MS = 86_400_000;
const INVALID_STATE_TRANSITION = "INVALID_STATE_TRANSITION";

const stateConflict = (from: DmcaNoticeStatus, to: DmcaNoticeStatus): ConflictError =>
  new ConflictError(`Cannot change DMCA notice status from ${from} to ${to}`, INVALID_STATE_TRANSITION);

const toNotice = (row: DmcaNoticeRow, now: Date = new Date()): DmcaNotice => ({
  id: row.id,
  status: row.status,
  contentId: row.contentId,
  targetCreatorId: row.targetCreatorId,
  targetUserId: row.targetUserId,
  targetSubjectHash: row.targetSubjectHash,
  targetSubjectHashVersion: row.targetSubjectHashVersion,
  reportedUrl: row.reportedUrl,
  workDescription: row.workDescription,
  claimantName: row.claimantName,
  claimantEmail: row.claimantEmail,
  claimantReference: row.claimantReference,
  receivedAt: toISO(row.receivedAt),
  previousPublishedAt: toISOOrNull(row.previousPublishedAt),
  alreadyRemovedByCreator: row.alreadyRemovedByCreator,
  takedownExecutedAt: toISOOrNull(row.takedownExecutedAt),
  subjectNotifiedAt: toISOOrNull(row.subjectNotifiedAt),
  counterNoticeReceivedAt: toISOOrNull(row.counterNoticeReceivedAt),
  counterNoticeReference: row.counterNoticeReference,
  claimantForwardedAt: toISOOrNull(row.claimantForwardedAt),
  putBackEarliestAt: toISOOrNull(row.putBackEarliestAt),
  putBackLatestAt: toISOOrNull(row.putBackLatestAt),
  litigationHoldAt: toISOOrNull(row.litigationHoldAt),
  litigationReference: row.litigationReference,
  restoredAt: toISOOrNull(row.restoredAt),
  restoreBasis: row.restoreBasis,
  resolutionNotes: row.resolutionNotes,
  handledByUserId: row.handledByUserId,
  overduePutBack: row.status === "counter_notice_received"
    && row.putBackLatestAt !== null
    && row.putBackLatestAt.getTime() < now.getTime(),
  createdAt: toISO(row.createdAt),
  updatedAt: toISO(row.updatedAt),
});

const toStrike = (row: DmcaStrikeRow): DmcaStrike => ({
  id: row.id,
  noticeId: row.noticeId,
  creatorId: row.creatorId,
  userId: row.userId,
  subjectHash: row.subjectHash,
  subjectHashVersion: row.subjectHashVersion,
  status: row.status,
  issuedAt: toISO(row.issuedAt),
  issuedByUserId: row.issuedByUserId,
  retractedAt: toISOOrNull(row.retractedAt),
  retractedByUserId: row.retractedByUserId,
  retractionReason: row.retractionReason,
  createdAt: toISO(row.createdAt),
  updatedAt: toISO(row.updatedAt),
});

const noticeResponse = (row: DmcaNoticeRow, now: Date): DmcaNoticeResponse => ({
  notice: toNotice(row, now),
});

const rollingCutoff = (now: Date): Date =>
  new Date(now.getTime() - DMCA_REPEAT_INFRINGER_WINDOW_DAYS * DAY_MS);

const activeStrikeCount = async (
  tx: { select: DbTransaction["select"] },
  column: typeof dmcaStrikes.creatorId | typeof dmcaStrikes.userId,
  targetId: string,
  now: Date,
): Promise<number> => {
  const [row] = await tx.select({ count: sql<number>`count(*)::int` })
    .from(dmcaStrikes)
    .where(and(
      eq(column, targetId),
      eq(dmcaStrikes.status, "active"),
      gte(dmcaStrikes.issuedAt, rollingCutoff(now)),
    ));
  return row?.count ?? 0;
};

const decodePutBackCursor = (cursor: string): { timestamp: Date | null; id: string } => {
  const decoded = decodeRawCursor(cursor);
  const timestamp = decoded.putBackLatestAt;
  const id = decoded.id;
  if (timestamp === undefined || id === undefined) throw new ValidationError("Invalid cursor format");
  if (timestamp === "") return { timestamp: null, id };
  const parsed = new Date(timestamp);
  if (Number.isNaN(parsed.getTime())) throw new ValidationError("Invalid cursor date");
  return { timestamp: parsed, id };
};

const putBackCursorCondition = (
  decoded: { timestamp: Date | null; id: string },
): SQL => {
  if (decoded.timestamp === null) {
    return and(isNull(dmcaNotices.putBackLatestAt), gt(dmcaNotices.id, decoded.id)) as SQL;
  }
  return or(
    gt(dmcaNotices.putBackLatestAt, decoded.timestamp),
    and(
      eq(dmcaNotices.putBackLatestAt, decoded.timestamp),
      gt(dmcaNotices.id, decoded.id),
    ),
    isNull(dmcaNotices.putBackLatestAt),
  ) as SQL;
};

/** List notices with lifecycle/target filters, overdue filtering, and stable keyset pagination. */
export const listDmcaNotices = async (
  query: ListDmcaNoticesQuery,
  now: Date = new Date(),
): Promise<Result<ListDmcaNoticesResponse>> => {
  const conditions: SQL[] = [];
  if (query.status) conditions.push(eq(dmcaNotices.status, query.status));
  if (query.contentId) conditions.push(eq(dmcaNotices.contentId, query.contentId));
  if (query.creatorId) conditions.push(eq(dmcaNotices.targetCreatorId, query.creatorId));
  if (query.userId) conditions.push(eq(dmcaNotices.targetUserId, query.userId));
  if (query.overduePutBack === true) {
    conditions.push(eq(dmcaNotices.status, "counter_notice_received"));
    conditions.push(lt(dmcaNotices.putBackLatestAt, now));
  } else if (query.overduePutBack === false) {
    conditions.push(or(
      ne(dmcaNotices.status, "counter_notice_received"),
      isNull(dmcaNotices.putBackLatestAt),
      gte(dmcaNotices.putBackLatestAt, now),
    ) as SQL);
  }
  if (query.cursor) {
    try {
      conditions.push(query.sort === "created_desc"
        ? buildCursorCondition(
          dmcaNotices.createdAt,
          dmcaNotices.id,
          decodeCursor(query.cursor, { timestampField: "createdAt", idField: "id" }),
          "desc",
        )
        : putBackCursorCondition(decodePutBackCursor(query.cursor)));
    } catch (error) {
      if (error instanceof ValidationError) return err(error);
      throw error;
    }
  }

  const order = query.sort === "created_desc"
    ? [desc(dmcaNotices.createdAt), desc(dmcaNotices.id)]
    : [sql`${dmcaNotices.putBackLatestAt} ASC NULLS LAST`, asc(dmcaNotices.id)];
  const rows = await db.select().from(dmcaNotices)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(...order)
    .limit(query.limit + 1);
  const page = buildPaginatedResponse(rows, query.limit, (last) => query.sort === "created_desc"
    ? { createdAt: last.createdAt.toISOString(), id: last.id }
    : { putBackLatestAt: last.putBackLatestAt?.toISOString() ?? "", id: last.id });
  return ok({ items: page.items.map((row) => toNotice(row, now)), nextCursor: page.nextCursor });
};

/** Fetch one notice for an administrator, including claimant details and overdue state. */
export const getDmcaNotice = async (
  id: string,
  now: Date = new Date(),
): Promise<Result<DmcaNoticeResponse>> => {
  const [row] = await db.select().from(dmcaNotices).where(eq(dmcaNotices.id, id));
  if (!row) return err(new NotFoundError("DMCA notice not found"));
  return ok(noticeResponse(row, now));
};

/**
 * Create a received notice, deriving content ownership and the primary owner from the database.
 * Returns NotFoundError for unknown targets and ValidationError for contradictory creator input.
 */
export const createDmcaNotice = async (
  input: CreateDmcaNotice,
  actorUserId: string,
  now: Date = new Date(),
): Promise<Result<DmcaNoticeResponse>> => {
  let targetCreatorId = input.targetCreatorId ?? null;
  if (input.contentId) {
    const [contentRow] = await db.select({ creatorId: content.creatorId })
      .from(content).where(eq(content.id, input.contentId));
    if (!contentRow) return err(new NotFoundError("Content not found"));
    if (targetCreatorId !== null && targetCreatorId !== contentRow.creatorId) {
      return err(new ValidationError("targetCreatorId does not own the identified content"));
    }
    targetCreatorId = contentRow.creatorId;
  } else if (targetCreatorId !== null) {
    const [creator] = await db.select({ id: creatorProfiles.id })
      .from(creatorProfiles).where(eq(creatorProfiles.id, targetCreatorId));
    if (!creator) return err(new NotFoundError("Creator profile not found"));
  }

  let targetUserId = input.targetUserId ?? null;
  if (targetUserId === null && targetCreatorId !== null) {
    const [owner] = await db.select({ userId: creatorMembers.userId })
      .from(creatorMembers)
      .where(and(eq(creatorMembers.creatorId, targetCreatorId), eq(creatorMembers.role, "owner")))
      .orderBy(asc(creatorMembers.userId))
      .limit(1);
    targetUserId = owner?.userId ?? null;
  }

  let targetSubjectHash: string | null = null;
  let targetSubjectHashVersion: number | null = null;
  if (targetUserId !== null) {
    const [user] = await db.select({ email: users.email }).from(users).where(eq(users.id, targetUserId));
    if (!user) return err(new NotFoundError("Target user not found"));
    const derived = deriveSubjectHash(user.email, config);
    targetSubjectHash = derived.subjectHash;
    targetSubjectHashVersion = derived.hashVersion;
  }

  const [row] = await db.insert(dmcaNotices).values({
    id: randomUUID(),
    status: "received",
    contentId: input.contentId ?? null,
    targetCreatorId,
    targetUserId,
    targetSubjectHash,
    targetSubjectHashVersion,
    reportedUrl: input.reportedUrl,
    workDescription: input.workDescription,
    claimantName: input.claimantName,
    claimantEmail: input.claimantEmail,
    claimantReference: input.claimantReference ?? null,
    receivedAt: input.receivedAt ?? now,
    handledByUserId: actorUserId,
    createdAt: now,
    updatedAt: now,
  }).returning();
  if (!row) return err(new NotFoundError("DMCA notice insert returned no row"));
  return ok(noticeResponse(row, now));
};

/**
 * Execute a reversible takedown and issue at most one strike. Locks content, then notice, then
 * creator profile; content-ID changes and invalid states return deterministic 409 conflicts.
 * Missing/hard-deleted content still transitions the notice and records an available target strike.
 */
export const executeDmcaTakedown = async (
  id: string,
  input: ExecuteDmcaTakedown,
  actorUserId: string,
  now: Date = new Date(),
): Promise<Result<DmcaTakedownResponse>> => {
  let featuredCreatorToClear: string | null = null;
  const result = await db.transaction(async (tx): Promise<Result<DmcaTakedownResponse>> => {
    const [identity] = await tx.select({ id: dmcaNotices.id, contentId: dmcaNotices.contentId })
      .from(dmcaNotices).where(eq(dmcaNotices.id, id));
    if (!identity) return err(new NotFoundError("DMCA notice not found"));
    const contentId = identity.contentId;

    let contentRow: typeof content.$inferSelect | undefined;
    if (contentId !== null) {
      [contentRow] = await tx.select().from(content).where(eq(content.id, contentId)).for("update");
    }

    const [notice] = await tx.select().from(dmcaNotices).where(eq(dmcaNotices.id, id)).for("update");
    if (!notice) return err(new NotFoundError("DMCA notice not found"));
    if (notice.contentId !== contentId) {
      return err(new ConflictError("DMCA notice content target changed concurrently", "DMCA_CONTENT_TARGET_CHANGED"));
    }
    if (notice.status !== "received") return err(stateConflict(notice.status, "takedown_executed"));

    let alreadyRemovedByCreator = false;
    let previousPublishedAt: Date | null = null;
    let sharedAssetContentIds: string[] = [];
    if (contentId !== null && contentRow) {
      const sharedKeys = [contentRow.mediaKey, contentRow.thumbnailKey]
        .filter((key): key is string => key !== null && isLibraryAssetKey(key));
      if (sharedKeys.length > 0) {
        const siblings = await tx.select({ id: content.id }).from(content).where(and(
          ne(content.id, contentRow.id),
          isNull(content.deletedAt),
          or(inArray(content.mediaKey, sharedKeys), inArray(content.thumbnailKey, sharedKeys)),
        ));
        sharedAssetContentIds = siblings.map((sibling) => sibling.id);
      }

      await tx.delete(channelContent).where(eq(channelContent.contentId, contentId));
      if (contentRow.deletedAt !== null && contentRow.dmcaDisabledAt === null) {
        alreadyRemovedByCreator = true;
      } else {
        if (contentRow.dmcaDisabledAt === null) {
          previousPublishedAt = contentRow.publishedAt;
        } else {
          const [earliest] = await tx.select({ previousPublishedAt: dmcaNotices.previousPublishedAt })
            .from(dmcaNotices)
            .where(and(
              eq(dmcaNotices.contentId, contentId),
              inArray(dmcaNotices.status, DMCA_ACTIVE_TAKEDOWN_STATUSES),
            ))
            .orderBy(asc(dmcaNotices.takedownExecutedAt), asc(dmcaNotices.id))
            .limit(1);
          previousPublishedAt = earliest?.previousPublishedAt ?? null;
        }
        await tx.update(content).set({
          deletedAt: contentRow.deletedAt ?? now,
          dmcaDisabledAt: contentRow.dmcaDisabledAt ?? now,
          publishedAt: null,
          updatedAt: now,
        }).where(eq(content.id, contentId));
      }
    }

    const [updatedNotice] = await tx.update(dmcaNotices).set({
      status: "takedown_executed",
      takedownExecutedAt: now,
      previousPublishedAt,
      alreadyRemovedByCreator,
      subjectNotifiedAt: input.subjectNotifiedAt ?? null,
      resolutionNotes: input.resolutionNotes ?? notice.resolutionNotes,
      handledByUserId: actorUserId,
      updatedAt: now,
    }).where(eq(dmcaNotices.id, id)).returning();
    if (!updatedNotice) return err(new NotFoundError("DMCA notice not found"));

    let strike: DmcaStrikeRow | undefined;
    const hasTarget = notice.targetCreatorId !== null
      || notice.targetUserId !== null
      || notice.targetSubjectHash !== null;
    if (input.issueStrike && hasTarget) {
      const [inserted] = await tx.insert(dmcaStrikes).values({
        id: randomUUID(),
        noticeId: notice.id,
        creatorId: notice.targetCreatorId,
        userId: notice.targetUserId,
        subjectHash: notice.targetSubjectHash,
        subjectHashVersion: notice.targetSubjectHashVersion,
        status: "active",
        issuedAt: now,
        issuedByUserId: actorUserId,
        createdAt: now,
        updatedAt: now,
      }).onConflictDoNothing().returning();
      if (inserted) {
        strike = inserted;
      } else {
        [strike] = await tx.select().from(dmcaStrikes).where(eq(dmcaStrikes.noticeId, notice.id));
      }
    }

    let creatorRow: typeof creatorProfiles.$inferSelect | undefined;
    if (notice.targetCreatorId !== null) {
      [creatorRow] = await tx.select().from(creatorProfiles)
        .where(eq(creatorProfiles.id, notice.targetCreatorId)).for("update");
    }
    const [creatorActiveStrikes, userActiveStrikes] = await Promise.all([
      notice.targetCreatorId === null
        ? Promise.resolve(0)
        : activeStrikeCount(tx, dmcaStrikes.creatorId, notice.targetCreatorId, now),
      notice.targetUserId === null
        ? Promise.resolve(0)
        : activeStrikeCount(tx, dmcaStrikes.userId, notice.targetUserId, now),
    ]);

    let creatorDeactivated = false;
    if (
      notice.targetCreatorId !== null
      && creatorActiveStrikes >= DMCA_REPEAT_INFRINGER_THRESHOLD
      && creatorRow?.status === "active"
    ) {
      await tx.update(creatorProfiles).set({ status: "inactive", updatedAt: now })
        .where(eq(creatorProfiles.id, notice.targetCreatorId));
      creatorDeactivated = true;
      featuredCreatorToClear = notice.targetCreatorId;
    }

    const userRepeatInfringerThresholdReached = userActiveStrikes >= DMCA_REPEAT_INFRINGER_THRESHOLD;
    return ok({
      notice: toNotice(updatedNotice, now),
      strike: strike ? toStrike(strike) : null,
      activeStrikeCount: Math.max(creatorActiveStrikes, userActiveStrikes),
      repeatInfringerThresholdReached: creatorActiveStrikes >= DMCA_REPEAT_INFRINGER_THRESHOLD
        || userRepeatInfringerThresholdReached,
      userRepeatInfringerThresholdReached,
      creatorDeactivated,
      alreadyRemovedByCreator,
      sharedAssetContentIds,
    });
  });

  if (result.ok && featuredCreatorToClear !== null) {
    await clearFeaturedLiveCreator(featuredCreatorToClear);
  }
  return result;
};

/** Record subject/claimant statutory notification timestamps without changing lifecycle state. */
export const recordDmcaNotifications = async (
  id: string,
  input: RecordDmcaNotifications,
  actorUserId: string,
  now: Date = new Date(),
): Promise<Result<DmcaNoticeResponse>> => db.transaction(async (tx) => {
  const [notice] = await tx.select().from(dmcaNotices).where(eq(dmcaNotices.id, id)).for("update");
  if (!notice) return err(new NotFoundError("DMCA notice not found"));
  if (input.subjectNotifiedAt !== undefined && notice.takedownExecutedAt === null) {
    return err(new ConflictError("Subject notification requires an executed takedown", INVALID_STATE_TRANSITION));
  }
  if (input.claimantForwardedAt !== undefined && notice.counterNoticeReceivedAt === null) {
    return err(new ConflictError("Claimant forwarding requires a counter-notice", INVALID_STATE_TRANSITION));
  }
  const [row] = await tx.update(dmcaNotices).set({
    subjectNotifiedAt: input.subjectNotifiedAt ?? notice.subjectNotifiedAt,
    claimantForwardedAt: input.claimantForwardedAt ?? notice.claimantForwardedAt,
    handledByUserId: actorUserId,
    updatedAt: now,
  }).where(eq(dmcaNotices.id, id)).returning();
  if (!row) return err(new NotFoundError("DMCA notice not found"));
  return ok(noticeResponse(row, now));
});

/** Record a counter-notice and persist its 10/14 federal-business-day put-back window. */
export const recordDmcaCounterNotice = async (
  id: string,
  input: RecordDmcaCounterNotice,
  actorUserId: string,
  now: Date = new Date(),
): Promise<Result<DmcaNoticeResponse>> => db.transaction(async (tx) => {
  const [notice] = await tx.select().from(dmcaNotices).where(eq(dmcaNotices.id, id)).for("update");
  if (!notice) return err(new NotFoundError("DMCA notice not found"));
  if (notice.status !== "takedown_executed") {
    return err(stateConflict(notice.status, "counter_notice_received"));
  }
  const receivedAt = input.receivedAt ?? now;
  const [row] = await tx.update(dmcaNotices).set({
    status: "counter_notice_received",
    counterNoticeReceivedAt: receivedAt,
    counterNoticeReference: input.counterNoticeReference ?? null,
    claimantForwardedAt: input.claimantForwardedAt ?? notice.claimantForwardedAt,
    putBackEarliestAt: addUsFederalBusinessDays(receivedAt, DMCA_COUNTER_NOTICE_MIN_BUSINESS_DAYS),
    putBackLatestAt: addUsFederalBusinessDays(receivedAt, DMCA_COUNTER_NOTICE_MAX_BUSINESS_DAYS),
    handledByUserId: actorUserId,
    updatedAt: now,
  }).where(eq(dmcaNotices.id, id)).returning();
  if (!row) return err(new NotFoundError("DMCA notice not found"));
  return ok(noticeResponse(row, now));
});

/** Place a counter-noticed work on litigation hold, retaining content disablement and its strike. */
export const recordDmcaLitigationHold = async (
  id: string,
  input: RecordDmcaLitigationHold,
  actorUserId: string,
  now: Date = new Date(),
): Promise<Result<DmcaNoticeResponse>> => db.transaction(async (tx) => {
  const [notice] = await tx.select().from(dmcaNotices).where(eq(dmcaNotices.id, id)).for("update");
  if (!notice) return err(new NotFoundError("DMCA notice not found"));
  if (notice.status !== "counter_notice_received") {
    return err(stateConflict(notice.status, "litigation_hold"));
  }
  const [row] = await tx.update(dmcaNotices).set({
    status: "litigation_hold",
    litigationHoldAt: now,
    litigationReference: input.litigationReference,
    resolutionNotes: input.resolutionNotes ?? notice.resolutionNotes,
    handledByUserId: actorUserId,
    updatedAt: now,
  }).where(eq(dmcaNotices.id, id)).returning();
  if (!row) return err(new NotFoundError("DMCA notice not found"));
  return ok(noticeResponse(row, now));
});

/**
 * Restore a notice under the basis allowed by its state, retract its strike, and restore content
 * only when no overlapping hold remains. Uses content-then-notice locks and never reactivates a creator.
 */
export const restoreDmcaNotice = async (
  id: string,
  input: RestoreDmcaNotice,
  actorUserId: string,
  now: Date = new Date(),
): Promise<Result<DmcaRestoreResponse>> => db.transaction(async (tx): Promise<Result<DmcaRestoreResponse>> => {
  const [identity] = await tx.select({ id: dmcaNotices.id, contentId: dmcaNotices.contentId })
    .from(dmcaNotices).where(eq(dmcaNotices.id, id));
  if (!identity) return err(new NotFoundError("DMCA notice not found"));
  const contentId = identity.contentId;

  let contentRow: typeof content.$inferSelect | undefined;
  if (contentId !== null) {
    [contentRow] = await tx.select().from(content).where(eq(content.id, contentId)).for("update");
  }

  const [notice] = await tx.select().from(dmcaNotices).where(eq(dmcaNotices.id, id)).for("update");
  if (!notice) return err(new NotFoundError("DMCA notice not found"));
  if (notice.contentId !== contentId) {
    return err(new ConflictError("DMCA notice content target changed concurrently", "DMCA_CONTENT_TARGET_CHANGED"));
  }
  if (!isAllowedDmcaNoticeTransition(notice.status, "restored")) {
    return err(stateConflict(notice.status, "restored"));
  }

  if (notice.status === "counter_notice_received") {
    if (input.restoreBasis === "no_action_filed") {
      if (notice.putBackEarliestAt === null || now.getTime() < notice.putBackEarliestAt.getTime()) {
        return err(new ConflictError("The 10-business-day put-back floor has not elapsed", "DMCA_PUT_BACK_WINDOW_NOT_ELAPSED"));
      }
    } else if (input.restoreBasis !== "claimant_withdrawn") {
      return err(new ConflictError("Counter-notice restoration requires no_action_filed or claimant_withdrawn", "DMCA_RESTORE_BASIS_INVALID"));
    }
  } else if (notice.status === "takedown_executed" && input.restoreBasis !== "claimant_withdrawn") {
    return err(new ConflictError("Restoration before a counter-notice requires claimant withdrawal", "DMCA_WITHDRAWAL_REQUIRED"));
  } else if (notice.status === "litigation_hold"
    && input.restoreBasis !== "claimant_withdrawn"
    && input.restoreBasis !== "court_resolved") {
    return err(new ConflictError("Litigation-hold restoration requires claimant withdrawal or court resolution", "DMCA_RESTORE_BASIS_INVALID"));
  }

  const claimantForwardUnrecorded = input.restoreBasis === "no_action_filed"
    && notice.claimantForwardedAt === null;
  const [updatedNotice] = await tx.update(dmcaNotices).set({
    status: "restored",
    restoredAt: now,
    restoreBasis: input.restoreBasis,
    resolutionNotes: input.resolutionNotes ?? notice.resolutionNotes,
    handledByUserId: actorUserId,
    updatedAt: now,
  }).where(eq(dmcaNotices.id, id)).returning();
  if (!updatedNotice) return err(new NotFoundError("DMCA notice not found"));

  const retracted = await tx.update(dmcaStrikes).set({
    status: "retracted",
    retractedAt: now,
    retractedByUserId: actorUserId,
    retractionReason: input.restoreBasis,
    updatedAt: now,
  }).where(and(eq(dmcaStrikes.noticeId, id), eq(dmcaStrikes.status, "active"))).returning({ id: dmcaStrikes.id });

  let contentRestored = false;
  let contentRestoreReason: DmcaRestoreResponse["contentRestoreReason"] = null;
  if (contentId === null || !contentRow) {
    contentRestoreReason = "no_content_linked";
  } else if (notice.alreadyRemovedByCreator || contentRow.dmcaDisabledAt === null) {
    contentRestoreReason = "already_removed_by_creator";
  } else {
    const [overlap] = await tx.select({ id: dmcaNotices.id }).from(dmcaNotices).where(and(
      eq(dmcaNotices.contentId, contentId),
      ne(dmcaNotices.id, notice.id),
      or(
        inArray(dmcaNotices.status, DMCA_ACTIVE_TAKEDOWN_STATUSES),
        and(eq(dmcaNotices.status, "closed"), isNotNull(dmcaNotices.takedownExecutedAt)),
      ),
    )).limit(1);
    if (overlap) {
      contentRestoreReason = "overlapping_hold";
    } else {
      await tx.update(content).set({
        deletedAt: null,
        dmcaDisabledAt: null,
        publishedAt: notice.previousPublishedAt,
        updatedAt: now,
      }).where(eq(content.id, contentId));
      contentRestored = true;
    }
  }

  return ok({
    notice: toNotice(updatedNotice, now),
    strikeRetracted: retracted.length > 0,
    contentRestored,
    contentRestoreReason,
    claimantForwardUnrecorded,
  });
});

/** Reject a received notice with required resolution notes; no content or strike is changed. */
export const rejectDmcaNotice = async (
  id: string,
  input: RejectDmcaNotice,
  actorUserId: string,
  now: Date = new Date(),
): Promise<Result<DmcaNoticeResponse>> => db.transaction(async (tx) => {
  const [notice] = await tx.select().from(dmcaNotices).where(eq(dmcaNotices.id, id)).for("update");
  if (!notice) return err(new NotFoundError("DMCA notice not found"));
  if (notice.status !== "received") return err(stateConflict(notice.status, "rejected"));
  const [row] = await tx.update(dmcaNotices).set({
    status: "rejected",
    resolutionNotes: input.resolutionNotes,
    handledByUserId: actorUserId,
    updatedAt: now,
  }).where(eq(dmcaNotices.id, id)).returning();
  if (!row) return err(new NotFoundError("DMCA notice not found"));
  return ok(noticeResponse(row, now));
});

/** Close an eligible notice permanently; counter-notices must instead restore or enter litigation hold. */
export const closeDmcaNotice = async (
  id: string,
  input: ResolveDmcaNotice,
  actorUserId: string,
  now: Date = new Date(),
): Promise<Result<DmcaNoticeResponse>> => db.transaction(async (tx) => {
  const [notice] = await tx.select().from(dmcaNotices).where(eq(dmcaNotices.id, id)).for("update");
  if (!notice) return err(new NotFoundError("DMCA notice not found"));
  if (!["received", "takedown_executed", "litigation_hold"].includes(notice.status)) {
    return err(stateConflict(notice.status, "closed"));
  }
  const [row] = await tx.update(dmcaNotices).set({
    status: "closed",
    resolutionNotes: input.resolutionNotes ?? notice.resolutionNotes,
    handledByUserId: actorUserId,
    updatedAt: now,
  }).where(eq(dmcaNotices.id, id)).returning();
  if (!row) return err(new NotFoundError("DMCA notice not found"));
  return ok(noticeResponse(row, now));
});

/** List strike records with target/status filters and a rolling active count for one target. */
export const listDmcaStrikes = async (
  query: ListDmcaStrikesQuery,
  now: Date = new Date(),
): Promise<Result<ListDmcaStrikesResponse>> => {
  const conditions: SQL[] = [];
  if (query.creatorId) conditions.push(eq(dmcaStrikes.creatorId, query.creatorId));
  if (query.userId) conditions.push(eq(dmcaStrikes.userId, query.userId));
  if (query.status) conditions.push(eq(dmcaStrikes.status, query.status));
  if (query.cursor) {
    try {
      conditions.push(buildCursorCondition(
        dmcaStrikes.issuedAt,
        dmcaStrikes.id,
        decodeCursor(query.cursor, { timestampField: "issuedAt", idField: "id" }),
        "desc",
      ));
    } catch (error) {
      if (error instanceof ValidationError) return err(error);
      throw error;
    }
  }

  const activeCount = query.creatorId && !query.userId
    ? activeStrikeCount(db, dmcaStrikes.creatorId, query.creatorId, now)
    : query.userId && !query.creatorId
      ? activeStrikeCount(db, dmcaStrikes.userId, query.userId, now)
      : Promise.resolve(null);
  const [rows, activeRollingCount] = await Promise.all([
    db.select().from(dmcaStrikes)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(dmcaStrikes.issuedAt), desc(dmcaStrikes.id))
      .limit(query.limit + 1),
    activeCount,
  ]);
  const page = buildPaginatedResponse(rows, query.limit, (last) => ({
    issuedAt: last.issuedAt.toISOString(),
    id: last.id,
  }));
  return ok({
    items: page.items.map(toStrike),
    nextCursor: page.nextCursor,
    activeRollingCount,
  });
};

/** Retract an active strike with a required reason; creator reinstatement remains manual. */
export const retractDmcaStrike = async (
  id: string,
  input: RetractDmcaStrike,
  actorUserId: string,
  now: Date = new Date(),
): Promise<Result<DmcaStrikeResponse>> => db.transaction(async (tx) => {
  const [strike] = await tx.select().from(dmcaStrikes).where(eq(dmcaStrikes.id, id)).for("update");
  if (!strike) return err(new NotFoundError("DMCA strike not found"));
  if (strike.status === "retracted") {
    return err(new ConflictError("DMCA strike is already retracted", "DMCA_STRIKE_ALREADY_RETRACTED"));
  }
  const [row] = await tx.update(dmcaStrikes).set({
    status: "retracted",
    retractedAt: now,
    retractedByUserId: actorUserId,
    retractionReason: input.reason,
    updatedAt: now,
  }).where(eq(dmcaStrikes.id, id)).returning();
  if (!row) return err(new NotFoundError("DMCA strike not found"));
  return ok({ strike: toStrike(row) });
});
