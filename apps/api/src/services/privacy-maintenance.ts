import { and, eq, lt, lte, sql } from "drizzle-orm";

import { db } from "../db/connection.js";
import { mailingListSubscribers } from "../db/schema/mailing-list.schema.js";
import { sessions, verifications } from "../db/schema/user.schema.js";

export const PENDING_MAILING_LIST_RETENTION_MS = 48 * 60 * 60 * 1_000;

export interface ExpiredRecordCleanupCounts {
  readonly pendingMailingListSubscribers: number;
  readonly sessions: number;
  readonly verifications: number;
}

/**
 * Delete expired authentication rows and pending mailing-list signups whose latest confirmation
 * email (or legacy creation timestamp) is more than 48 hours old. A resend therefore starts a
 * fresh retention window. Active and unsubscribed mailing-list rows are retained; each delete
 * is independent, and a database error propagates so the scheduled job can retry.
 */
export const cleanupExpiredRecords = async (
  now: Date = new Date(),
): Promise<ExpiredRecordCleanupCounts> => {
  const pendingCutoff = new Date(now.getTime() - PENDING_MAILING_LIST_RETENTION_MS);
  const latestConfirmationAt = sql<Date>`coalesce(
    ${mailingListSubscribers.lastConfirmationSentAt},
    ${mailingListSubscribers.createdAt}
  )`;
  const [pending, expiredSessions, expiredVerifications] = await Promise.all([
    db
      .delete(mailingListSubscribers)
      .where(and(
        eq(mailingListSubscribers.status, "pending"),
        // A raw SQL expression does not carry a column codec, so bind the timestamp as ISO.
        lt(latestConfirmationAt, pendingCutoff.toISOString()),
      ))
      .returning({ id: mailingListSubscribers.id }),
    db
      .delete(sessions)
      .where(lte(sessions.expiresAt, now))
      .returning({ id: sessions.id }),
    db
      .delete(verifications)
      .where(lte(verifications.expiresAt, now))
      .returning({ id: verifications.id }),
  ]);

  return {
    pendingMailingListSubscribers: pending.length,
    sessions: expiredSessions.length,
    verifications: expiredVerifications.length,
  };
};
