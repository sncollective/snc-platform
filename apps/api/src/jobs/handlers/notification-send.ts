import type { Job } from "pg-boss";

import { eq, sql } from "drizzle-orm";
import type { NotificationEventType } from "@snc/shared";

import { db } from "../../db/connection.js";
import { notificationJobs } from "../../db/schema/notification.schema.js";
import { sendEmail, isEmailConfigured } from "../../email/send.js";
import { formatGoLiveEmail } from "../../email/templates/go-live.js";
import { formatChannelGoLiveEmail } from "../../email/templates/channel-go-live.js";
import { formatNewContentEmail } from "../../email/templates/new-content.js";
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

const formatEmail = (
  eventType: NotificationEventType,
  payload: Record<string, unknown>,
): { subject: string; html: string; text: string } => {
  switch (eventType) {
    case "go_live":
      return formatGoLiveEmail({
        creatorName: payload.creatorName as string,
        liveUrl: payload.liveUrl as string,
      });
    case "new_content":
      return formatNewContentEmail({
        creatorName: payload.creatorName as string,
        contentTitle: payload.contentTitle as string,
        contentUrl: payload.contentUrl as string,
      });
    case "channel_go_live":
      return formatChannelGoLiveEmail({
        channelName: payload.channelName as string,
        liveUrl: payload.liveUrl as string,
      });
  }
};

// ── Public API ──

/**
 * Send one notification email and record its delivery. Send failures are rethrown for retry;
 * post-send status failures are only logged so a retry cannot deliver the same email again.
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
    const emailContent = formatEmail(eventType, payload);

    await sendEmail({
      to: email,
      subject: emailContent.subject,
      html: emailContent.html,
      text: emailContent.text,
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
