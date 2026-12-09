import { randomUUID } from "node:crypto";

import { and, eq, lt, desc, sql } from "drizzle-orm";

import { ok } from "@snc/shared";
import type { Result, AppError, InboxNotification, InboxNotificationType } from "@snc/shared";

import { db } from "../db/connection.js";
import { inboxNotifications } from "../db/schema/notification-inbox.schema.js";
import { rootLogger } from "../logging/logger.js";
import { sendToUser } from "./chat-rooms.js";

// ── Public Types ──

/**
 * The recipient-defined fields of a notification; id and timestamps are
 * assigned on insert.
 */
export type NewInboxNotification = Pick<
  typeof inboxNotifications.$inferInsert,
  "userId" | "type" | "title" | "body" | "actionUrl"
>;

// ── Private Helpers ──

const toNotificationResponse = (
  row: typeof inboxNotifications.$inferSelect,
): InboxNotification => ({
  id: row.id,
  type: row.type as InboxNotificationType,
  title: row.title,
  body: row.body,
  actionUrl: row.actionUrl,
  read: row.read,
  createdAt: row.createdAt.toISOString(),
});

/** Push current unread count to the user's connected WebSocket clients. */
const pushUnreadCount = async (userId: string): Promise<void> => {
  const [result] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(inboxNotifications)
    .where(
      and(
        eq(inboxNotifications.userId, userId),
        eq(inboxNotifications.read, false),
      ),
    );

  sendToUser(userId, {
    type: "notification_count",
    count: result?.count ?? 0,
  });
};

const pushUnreadCountInBackground = (userId: string): void => {
  void pushUnreadCount(userId).catch((error: unknown) => {
    rootLogger.error(
      { err: error, userId },
      "Failed to push unread notification count",
    );
  });
};

// ── Public API ──

/**
 * Create an in-app notification for a user. Pushes an updated unread count
 * via WebSocket if the user is currently connected.
 *
 * Called by other services (e.g., streaming, subscription) when events occur.
 */
export const createNotification = async (opts: {
  userId: string;
  type: InboxNotificationType;
  title: string;
  body: string;
  actionUrl?: string;
}): Promise<Result<InboxNotification, AppError>> => {
  const [row] = await db
    .insert(inboxNotifications)
    .values({
      id: randomUUID(),
      userId: opts.userId,
      type: opts.type,
      title: opts.title,
      body: opts.body,
      actionUrl: opts.actionUrl ?? null,
    })
    .returning();

  // Fire-and-forget WebSocket nudge
  pushUnreadCountInBackground(opts.userId);

  return ok(toNotificationResponse(row!));
};

/**
 * Create in-app notifications with a single insert, then push each recipient's unread
 * count to their connected WebSocket clients — once per user, in the background. An
 * empty list stores nothing and pushes to no one. Returns `ok` once the rows are
 * stored; it never returns `err`.
 *
 * @throws When the insert fails. Nothing is stored in that case: the batch is
 * all-or-nothing, so one rejected row (for example a user deleted mid-dispatch)
 * rolls back the others.
 */
export const createNotifications = async (
  notifications: readonly NewInboxNotification[],
): Promise<Result<void, AppError>> => {
  if (notifications.length === 0) return ok(undefined);

  await db
    .insert(inboxNotifications)
    .values(
      notifications.map((notification) => ({
        id: randomUUID(),
        userId: notification.userId,
        type: notification.type,
        title: notification.title,
        body: notification.body,
        actionUrl: notification.actionUrl ?? null,
      })),
    );

  for (const userId of new Set(notifications.map((notification) => notification.userId))) {
    pushUnreadCountInBackground(userId);
  }

  return ok(undefined);
};

/**
 * Get paginated notifications for a user, newest first.
 * Uses cursor-based pagination (before timestamp).
 */
export const getNotifications = async (opts: {
  userId: string;
  before?: string;
  limit: number;
}): Promise<Result<{ notifications: InboxNotification[]; hasMore: boolean }, AppError>> => {
  const conditions = [eq(inboxNotifications.userId, opts.userId)];
  if (opts.before) {
    conditions.push(lt(inboxNotifications.createdAt, new Date(opts.before)));
  }

  const rows = await db
    .select()
    .from(inboxNotifications)
    .where(and(...conditions))
    .orderBy(desc(inboxNotifications.createdAt))
    .limit(opts.limit + 1);

  const hasMore = rows.length > opts.limit;
  const notifications = rows.slice(0, opts.limit).map(toNotificationResponse);

  return ok({ notifications, hasMore });
};

/** Get the unread notification count for a user. */
export const getUnreadCount = async (
  userId: string,
): Promise<Result<number, AppError>> => {
  const [result] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(inboxNotifications)
    .where(
      and(
        eq(inboxNotifications.userId, userId),
        eq(inboxNotifications.read, false),
      ),
    );

  return ok(result?.count ?? 0);
};

/**
 * Mark a single notification as read. Returns ok(undefined) whether or not
 * the notification exists — idempotent and prevents information leakage.
 */
export const markRead = async (
  userId: string,
  notificationId: string,
): Promise<Result<void, AppError>> => {
  const [updated] = await db
    .update(inboxNotifications)
    .set({ read: true })
    .where(
      and(
        eq(inboxNotifications.id, notificationId),
        eq(inboxNotifications.userId, userId),
      ),
    )
    .returning({ id: inboxNotifications.id });

  if (!updated) {
    return ok(undefined); // Idempotent — already read or doesn't exist for this user
  }

  pushUnreadCountInBackground(userId);
  return ok(undefined);
};

/** Mark all notifications as read for a user. */
export const markAllRead = async (
  userId: string,
): Promise<Result<void, AppError>> => {
  await db
    .update(inboxNotifications)
    .set({ read: true })
    .where(
      and(
        eq(inboxNotifications.userId, userId),
        eq(inboxNotifications.read, false),
      ),
    );

  pushUnreadCountInBackground(userId);
  return ok(undefined);
};
