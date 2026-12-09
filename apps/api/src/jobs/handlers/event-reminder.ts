import { and, eq, gt, isNull, lte, notExists, sql } from "drizzle-orm";

import { db } from "../../db/connection.js";
import { eventReminders } from "../../db/schema/event-reminder.schema.js";
import { calendarEvents } from "../../db/schema/calendar.schema.js";
import { inboxNotifications } from "../../db/schema/notification-inbox.schema.js";
import { createNotifications } from "../../services/notification-inbox.js";
import { rootLogger } from "../../logging/logger.js";

// ── Constants ──

/**
 * Inbox link of an event reminder. An existing notification with this link
 * marks the reminder as sent.
 */
const REMINDER_ACTION_URL_PREFIX = "/calendar?event=";

// ── Public API ──

/**
 * Dispatch inbox notifications for event reminders due within the next 15 minutes.
 * Intended to run as a periodic job (every 5 minutes).
 *
 * The due reminders nobody has been notified for yet are read in one query: an
 * `event_reminder` notification linking to the event marks that user's reminder as
 * sent, so repeat runs add nothing. All notifications are then created in one batch.
 * When that batch fails, nothing is marked as sent, the failure is logged and the
 * reminders stay due for the next run.
 */
export const handleEventReminderDispatch = async (): Promise<void> => {
  const now = new Date();
  const fifteenMinutesFromNow = new Date(now.getTime() + 15 * 60 * 1000);

  const pending = await db
    .select({
      userId: eventReminders.userId,
      eventId: eventReminders.eventId,
      eventTitle: calendarEvents.title,
    })
    .from(eventReminders)
    .innerJoin(calendarEvents, eq(eventReminders.eventId, calendarEvents.id))
    .where(
      and(
        gt(calendarEvents.startAt, now),
        lte(calendarEvents.startAt, fifteenMinutesFromNow),
        isNull(calendarEvents.deletedAt),
        notExists(
          db
            .select({ id: inboxNotifications.id })
            .from(inboxNotifications)
            .where(
              and(
                eq(inboxNotifications.userId, eventReminders.userId),
                eq(inboxNotifications.type, "event_reminder"),
                eq(
                  inboxNotifications.actionUrl,
                  sql`${REMINDER_ACTION_URL_PREFIX} || ${eventReminders.eventId}`,
                ),
              ),
            ),
        ),
      ),
    );

  if (pending.length === 0) return;

  try {
    await createNotifications(
      pending.map((reminder) => ({
        userId: reminder.userId,
        type: "event_reminder",
        title: `Reminder: ${reminder.eventTitle}`,
        body: "Starting in 15 minutes",
        actionUrl: `${REMINDER_ACTION_URL_PREFIX}${reminder.eventId}`,
      })),
    );
  } catch (err) {
    rootLogger.error(
      {
        reminders: pending.length,
        error: err instanceof Error ? err.message : String(err),
      },
      "Failed to create event reminder notification",
    );
    return;
  }

  rootLogger.info({ sent: pending.length }, "Event reminder notifications dispatched");
};
