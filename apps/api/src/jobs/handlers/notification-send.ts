import type { Job } from "pg-boss";

import { eq, sql } from "drizzle-orm";
import type { NotificationEventType } from "@snc/shared";

import { db } from "../../db/connection.js";
import { notificationJobs } from "../../db/schema/notification.schema.js";
import { config } from "../../config.js";
import { sendEmail, isEmailConfigured } from "../../email/send.js";
import { buildOneClickUnsubscribeUrl, buildUnsubscribePageUrl } from "../../email/unsubscribe-links.js";
import { formatGoLiveEmail } from "../../email/templates/go-live.js";
import { formatChannelGoLiveEmail } from "../../email/templates/channel-go-live.js";
import { formatNewContentEmail } from "../../email/templates/new-content.js";
import { signUnsubscribeToken } from "../../lib/unsubscribe-token.js";
import { rootLogger } from "../../logging/logger.js";

// ── Public Types ──

export interface NotificationSendJobData {
  jobId: string;
  userId: string;
  email: string;
  name: string;
  eventType: NotificationEventType;
  payload: Record<string, unknown>;
}

// ── Private Helpers ──

/**
 * Render one notification email. Every event type here is marketing-class, so each one
 * carries the plain "Unsubscribe from all emails" link to `unsubscribeUrl`.
 */
const formatEmail = (
  eventType: NotificationEventType,
  payload: Record<string, unknown>,
  unsubscribeUrl: string,
): { subject: string; html: string; text: string } => {
  switch (eventType) {
    case "go_live":
      return formatGoLiveEmail({
        creatorName: payload.creatorName as string,
        liveUrl: payload.liveUrl as string,
        unsubscribeUrl,
      });
    case "new_content":
      return formatNewContentEmail({
        creatorName: payload.creatorName as string,
        contentTitle: payload.contentTitle as string,
        contentUrl: payload.contentUrl as string,
        unsubscribeUrl,
      });
    case "channel_go_live":
      return formatChannelGoLiveEmail({
        channelName: payload.channelName as string,
        liveUrl: payload.liveUrl as string,
        unsubscribeUrl,
      });
  }
};

// ── Public API ──

/**
 * Send one notification email and record its delivery. The email is marketing-class, so it
 * carries the plain "Unsubscribe from all emails" link in its body and the RFC 8058
 * `List-Unsubscribe` and `List-Unsubscribe-Post` headers, both keyed by a token signed for the
 * recipient. Send failures are rethrown for retry; post-send status failures are only logged so
 * a retry cannot deliver the same email again.
 */
export const handleNotificationSend = async (
  jobs: [Job<NotificationSendJobData>],
): Promise<void> => {
  const [job] = jobs;
  const { jobId, userId, email, eventType, payload } = job.data;

  if (!isEmailConfigured()) {
    rootLogger.warn({ jobId }, "Email not configured, skipping notification");
    await db
      .update(notificationJobs)
      .set({ status: "failed", lastError: "Email not configured" })
      .where(eq(notificationJobs.id, jobId));
    return;
  }

  try {
    const unsubscribeToken = signUnsubscribeToken(userId, config);
    const emailContent = formatEmail(
      eventType,
      payload,
      buildUnsubscribePageUrl(unsubscribeToken),
    );

    await sendEmail({
      to: email,
      subject: emailContent.subject,
      html: emailContent.html,
      text: emailContent.text,
      unsubscribeUrl: buildOneClickUnsubscribeUrl(unsubscribeToken),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await db
      .update(notificationJobs)
      .set({
        status: "failed",
        lastError: message,
        attempts: sql`${notificationJobs.attempts} + 1`,
      })
      .where(eq(notificationJobs.id, jobId));

    rootLogger.error(
      { jobId, userId, eventType, error: message },
      "Notification send failed",
    );
    throw err;
  }

  try {
    await db
      .update(notificationJobs)
      .set({
        status: "sent",
        sentAt: new Date(),
        attempts: sql`${notificationJobs.attempts} + 1`,
      })
      .where(eq(notificationJobs.id, jobId));

    rootLogger.info({ jobId, userId, eventType }, "Notification sent");
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    rootLogger.error(
      { jobId, userId, eventType, error: message },
      "Notification sent but status update failed",
    );
  }
};
