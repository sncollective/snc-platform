import { randomUUID } from "node:crypto";

import { and, eq, inArray } from "drizzle-orm";
import type {
  NotificationChannel,
  NotificationEventType,
  InboxNotificationType,
} from "@snc/shared";

import { db } from "../db/connection.js";
import { notificationPreferences, notificationJobs } from "../db/schema/notification.schema.js";
import type { NotificationSendJobData } from "../jobs/handlers/notification-send.js";
import { getBoss } from "../jobs/boss.js";
import { JOB_QUEUES } from "../jobs/queue-names.js";
import { resolveAudience } from "./follows.js";
import { createNotifications } from "./notification-inbox.js";
import { rootLogger } from "../logging/logger.js";

// ── Public Types ──

export interface NotificationEvent {
  eventType: NotificationEventType;
  creatorId: string;
  payload: Record<string, unknown>;
}

// ── Private Helpers ──

/** Derive inbox notification title from event type and payload. */
const deriveNotificationTitle = (
  eventType: NotificationEventType,
  _payload: Record<string, unknown>,
): string => {
  if (eventType === "go_live") return "Stream is live!";
  return eventType
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
};

/** Derive inbox notification body from event type and payload. */
const deriveNotificationBody = (
  eventType: NotificationEventType,
  payload: Record<string, unknown>,
): string => {
  if (eventType === "go_live") {
    const creatorName = typeof payload.creatorName === "string" ? payload.creatorName : "";
    const streamTitle = typeof payload.streamTitle === "string" ? payload.streamTitle : "";
    if (creatorName && streamTitle) return `${creatorName} is streaming: ${streamTitle}`;
    if (creatorName) return `${creatorName} is streaming`;
    if (streamTitle) return streamTitle;
  }
  const body = JSON.stringify(payload);
  return body.length > 200 ? body.slice(0, 197) + "..." : body;
};

/** Derive action URL from payload if present. */
const deriveNotificationActionUrl = (
  payload: Record<string, unknown>,
): string | undefined => {
  if (typeof payload.actionUrl === "string") return payload.actionUrl;
  if (typeof payload.channelSlug === "string") return `/creators/${payload.channelSlug}`;
  return undefined;
};

/**
 * Users among `userIds` who have opted out of `eventType` on `channel`. A user
 * without a preference row is opted in, so only explicit opt-outs are returned.
 */
const getOptedOutUserIds = async (
  userIds: readonly string[],
  eventType: NotificationEventType,
  channel: NotificationChannel,
): Promise<Set<string>> => {
  if (userIds.length === 0) return new Set();

  const rows = await db
    .select({ userId: notificationPreferences.userId })
    .from(notificationPreferences)
    .where(
      and(
        inArray(notificationPreferences.userId, [...userIds]),
        eq(notificationPreferences.eventType, eventType),
        eq(notificationPreferences.channel, channel),
        eq(notificationPreferences.enabled, false),
      ),
    );

  return new Set(rows.map((row) => row.userId));
};

// ── Public API ──

/**
 * Dispatch a notification event to the creator's audience, one batch per step.
 *
 * Resolves the audience and reads the email opt-outs for all of it in one query (no
 * preference row means opted in). Stores one `notification_jobs` audit row per
 * remaining recipient and enqueues one send job per recipient, each as a single
 * statement — the audit rows first, so the send worker always finds the row it
 * updates. Afterwards the same recipients get an in-app notification in one batch; a
 * failure there is logged as a warning and otherwise swallowed, so it cannot affect
 * email delivery. A no-op when pg-boss is not started.
 *
 * @throws When the preference lookup, the audit insert or the queue insert fails.
 * Each step is all-or-nothing, so one rejected row (for example a user deleted after
 * the audience was resolved) stops the dispatch at that step: earlier steps stay
 * written, later ones never run.
 */
export const dispatchNotification = async (
  event: NotificationEvent,
): Promise<void> => {
  const boss = getBoss();
  if (!boss) {
    rootLogger.warn("pg-boss not started, skipping notification dispatch");
    return;
  }

  const audience = await resolveAudience(event.creatorId);

  rootLogger.info(
    { eventType: event.eventType, creatorId: event.creatorId, audienceSize: audience.length },
    "Dispatching notifications",
  );

  const optedOut = await getOptedOutUserIds(
    audience.map((member) => member.userId),
    event.eventType,
    "email",
  );
  const recipients = audience.filter((member) => !optedOut.has(member.userId));

  if (recipients.length > 0) {
    const jobs = recipients.map((member) => ({ member, jobId: randomUUID() }));

    await db.insert(notificationJobs).values(
      jobs.map(({ member, jobId }) => ({
        id: jobId,
        userId: member.userId,
        eventType: event.eventType,
        channel: "email" as const,
        payload: event.payload,
      })),
    );

    // One statement for the whole batch; each job carries the id of its audit row.
    const queueJobs: { data: NotificationSendJobData }[] = jobs.map(
      ({ member, jobId }) => ({
        data: {
          jobId,
          userId: member.userId,
          email: member.email,
          name: member.name,
          eventType: event.eventType,
          payload: event.payload,
        },
      }),
    );
    await boss.insert(JOB_QUEUES.NOTIFICATION_SEND, queueJobs);

    const actionUrl = deriveNotificationActionUrl(event.payload);
    const title = deriveNotificationTitle(event.eventType, event.payload);
    const body = deriveNotificationBody(event.eventType, event.payload);
    const inboxType = event.eventType as InboxNotificationType;

    void createNotifications(
      recipients.map((member) => ({
        userId: member.userId,
        type: inboxType,
        title,
        body,
        ...(actionUrl !== undefined && { actionUrl }),
      })),
    ).catch((error: unknown) => {
      // The email path is already complete, so this must not fail the dispatch — but a
      // failed batch is every recipient's inbox notification, so it is not hidden either.
      rootLogger.warn(
        { err: error, eventType: event.eventType, creatorId: event.creatorId },
        "Inbox notification batch failed",
      );
    });
  }

  rootLogger.info(
    { eventType: event.eventType, creatorId: event.creatorId, enqueued: recipients.length },
    "Notification jobs enqueued",
  );
};
