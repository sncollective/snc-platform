import { and, eq, lt, lte, sql } from "drizzle-orm";

import { db } from "../db/connection.js";
import { inviteTokens } from "../db/schema/invite.schema.js";
import { mailingListSubscribers } from "../db/schema/mailing-list.schema.js";
import { studioInquiries } from "../db/schema/studio.schema.js";
import { sessions, verifications } from "../db/schema/user.schema.js";

export const PENDING_MAILING_LIST_RETENTION_MS = 48 * 60 * 60 * 1_000;
export const UNSUBSCRIBED_MAILING_LIST_RETENTION_MS = 90 * 24 * 60 * 60 * 1_000;
export const ARCHIVED_STUDIO_INQUIRY_RETENTION_MS = 365 * 24 * 60 * 60 * 1_000;
export const EXPIRED_INVITE_RETENTION_MS = 30 * 24 * 60 * 60 * 1_000;

export interface ExpiredRecordCleanupCounts {
  readonly pendingMailingListSubscribers: number;
  readonly unsubscribedMailingListSubscribers: number;
  readonly archivedStudioInquiries: number;
  readonly expiredInviteTokens: number;
  readonly sessions: number;
  readonly verifications: number;
}

/**
 * Delete expired authentication rows, pending mailing-list signups whose latest confirmation
 * email (or legacy creation timestamp) is over 48 hours old, unsubscribed rows over 90 days
 * after withdrawal, archived Studio inquiries over 365 days after their last update, and invite
 * rows over 30 days after expiry. Subscriber deletion cascades to consent events. Active
 * subscribers, non-archived inquiries, and unexpired or recently expired invites are preserved.
 * All six independent deletes run concurrently; a database error propagates for job retry.
 */
export const cleanupExpiredRecords = async (
  now: Date = new Date(),
): Promise<ExpiredRecordCleanupCounts> => {
  const pendingCutoff = new Date(now.getTime() - PENDING_MAILING_LIST_RETENTION_MS);
  const unsubscribedCutoff = new Date(now.getTime() - UNSUBSCRIBED_MAILING_LIST_RETENTION_MS);
  const archivedInquiryCutoff = new Date(now.getTime() - ARCHIVED_STUDIO_INQUIRY_RETENTION_MS);
  const expiredInviteCutoff = new Date(now.getTime() - EXPIRED_INVITE_RETENTION_MS);
  const latestConfirmationAt = sql<Date>`coalesce(
    ${mailingListSubscribers.lastConfirmationSentAt},
    ${mailingListSubscribers.createdAt}
  )`;
  const [
    pending,
    unsubscribed,
    archivedInquiries,
    expiredInvites,
    expiredSessions,
    expiredVerifications,
  ] = await Promise.all([
    db
      .delete(mailingListSubscribers)
      .where(and(
        eq(mailingListSubscribers.status, "pending"),
        // A raw SQL expression does not carry a column codec, so bind the timestamp as ISO.
        lt(latestConfirmationAt, pendingCutoff.toISOString()),
      ))
      .returning({ id: mailingListSubscribers.id }),
    db
      .delete(mailingListSubscribers)
      .where(and(
        eq(mailingListSubscribers.status, "unsubscribed"),
        lt(mailingListSubscribers.unsubscribedAt, unsubscribedCutoff),
      ))
      .returning({ id: mailingListSubscribers.id }),
    db
      .delete(studioInquiries)
      .where(and(
        eq(studioInquiries.status, "archived"),
        lt(studioInquiries.updatedAt, archivedInquiryCutoff),
      ))
      .returning({ id: studioInquiries.id }),
    db
      .delete(inviteTokens)
      .where(lt(inviteTokens.expiresAt, expiredInviteCutoff))
      .returning({ id: inviteTokens.id }),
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
    unsubscribedMailingListSubscribers: unsubscribed.length,
    archivedStudioInquiries: archivedInquiries.length,
    expiredInviteTokens: expiredInvites.length,
    sessions: expiredSessions.length,
    verifications: expiredVerifications.length,
  };
};
