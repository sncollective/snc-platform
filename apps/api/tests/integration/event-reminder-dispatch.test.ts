/**
 * Integration test: event reminder dispatch against real PostgreSQL.
 *
 * Which reminders are due — and which were already sent — is decided by one anti-joined
 * query, and the notifications go in through one batch insert. Only a real database can
 * show that the SQL picks the right reminders and that repeat runs stay idempotent.
 *
 * The clock is pinned to a fixed far-future instant, so the fixtures are due only for this
 * process: on the real clock the running dev API's reminder cron never sees one of these
 * events inside its 15-minute window and cannot dispatch a fixture underneath the test.
 *
 * Requires: real dev DB (PostgreSQL) accessible via DATABASE_URL in .env.
 * Run with: bun run --filter @snc/api test:integration
 */

import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { inArray } from "drizzle-orm";

afterEach(() => {
  vi.useRealTimers();
  vi.resetModules();
});

// ── Stable test IDs ──

const PREFIX = "test-reminder";
const ORGANIZER_ID = `${PREFIX}-organizer`;
const DUE_1_ID = `${PREFIX}-due-1`;
const DUE_2_ID = `${PREFIX}-due-2`;
const DUE_3_ID = `${PREFIX}-due-3`;
const DUE_IDS = [DUE_1_ID, DUE_2_ID, DUE_3_ID];
const REMINDED_ID = `${PREFIX}-reminded`;
const FAR_OFF_ID = `${PREFIX}-far-off`;
const STARTED_ID = `${PREFIX}-started`;
const DELETED_EVENT_USER_ID = `${PREFIX}-deleted-event-user`;
const USER_IDS = [
  ORGANIZER_ID,
  ...DUE_IDS,
  REMINDED_ID,
  FAR_OFF_ID,
  STARTED_ID,
  DELETED_EVENT_USER_ID,
];

const DUE_EVENT_ID = `${PREFIX}-due-event`;
const REMINDED_EVENT_ID = `${PREFIX}-reminded-event`;
const FAR_OFF_EVENT_ID = `${PREFIX}-far-off-event`;
const STARTED_EVENT_ID = `${PREFIX}-started-event`;
const DELETED_EVENT_ID = `${PREFIX}-deleted-event`;

const MINUTE = 60_000;
/** Far enough ahead that only a process pinned to it ever sees the fixtures as due. */
const NOW = new Date("2031-06-01T12:00:00Z");
const at = (offsetMs: number): Date => new Date(NOW.getTime() + offsetMs);

// ── Fixtures ──

const cleanup = async (): Promise<void> => {
  const { db } = await import("../../src/db/connection.js");
  const { users } = await import("../../src/db/schema/user.schema.js");

  // Reminders, the organizer's events and inbox notifications all cascade from the users.
  await db.delete(users).where(inArray(users.id, USER_IDS));
};

const seedUsers = async (): Promise<void> => {
  const { db } = await import("../../src/db/connection.js");
  const { users } = await import("../../src/db/schema/user.schema.js");

  const now = new Date();
  await db.insert(users).values(
    USER_IDS.map((id) => ({
      id,
      name: id,
      email: `${id}@snc-test.invalid`,
      createdAt: now,
      updatedAt: now,
    })),
  );
};

type EventSeed = {
  id: string;
  title: string;
  startAt: Date;
  deletedAt?: Date;
  /** Users who asked to be reminded of the event. */
  remindedUsers: readonly string[];
};

const dueEvent = (remindedUsers: readonly string[]): EventSeed => ({
  id: DUE_EVENT_ID,
  title: "Due show",
  startAt: at(10 * MINUTE),
  remindedUsers,
});

const seedCalendar = async (events: readonly EventSeed[]): Promise<void> => {
  const { db } = await import("../../src/db/connection.js");
  const { calendarEvents } = await import(
    "../../src/db/schema/calendar.schema.js"
  );
  const { eventReminders } = await import(
    "../../src/db/schema/event-reminder.schema.js"
  );

  await db.insert(calendarEvents).values(
    events.map((event) => ({
      id: event.id,
      title: event.title,
      startAt: event.startAt,
      deletedAt: event.deletedAt ?? null,
      eventType: "show",
      createdBy: ORGANIZER_ID,
    })),
  );
  await db.insert(eventReminders).values(
    events.flatMap((event) =>
      event.remindedUsers.map((userId) => ({ userId, eventId: event.id })),
    ),
  );
};

/** An `event_reminder` inbox notification exactly as an earlier dispatch leaves it. */
const seedSentReminder = async (
  userId: string,
  eventId: string,
  title: string,
): Promise<void> => {
  const { db } = await import("../../src/db/connection.js");
  const { inboxNotifications } = await import(
    "../../src/db/schema/notification-inbox.schema.js"
  );

  await db.insert(inboxNotifications).values({
    id: randomUUID(),
    userId,
    type: "event_reminder",
    title: `Reminder: ${title}`,
    body: "Starting in 15 minutes",
    actionUrl: `/calendar?event=${eventId}`,
  });
};

type StoredNotification = {
  userId: string;
  type: string;
  title: string;
  body: string;
  actionUrl: string | null;
};

const readNotifications = async (): Promise<StoredNotification[]> => {
  const { db } = await import("../../src/db/connection.js");
  const { inboxNotifications } = await import(
    "../../src/db/schema/notification-inbox.schema.js"
  );

  return db
    .select({
      userId: inboxNotifications.userId,
      type: inboxNotifications.type,
      title: inboxNotifications.title,
      body: inboxNotifications.body,
      actionUrl: inboxNotifications.actionUrl,
    })
    .from(inboxNotifications)
    .where(inArray(inboxNotifications.userId, USER_IDS));
};

const reminderOf = (
  userId: string,
  title: string,
  eventId: string,
): StoredNotification => ({
  userId,
  type: "event_reminder",
  title: `Reminder: ${title}`,
  body: "Starting in 15 minutes",
  actionUrl: `/calendar?event=${eventId}`,
});

const dispatchReminders = async (): Promise<void> => {
  const { handleEventReminderDispatch } = await import(
    "../../src/jobs/handlers/event-reminder.js"
  );
  await handleEventReminderDispatch();
};

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  await cleanup();
  await seedUsers();
});
afterAll(cleanup);

// ── Tests ──

describe("handleEventReminderDispatch (real DB)", () => {
  it("notifies a due reminder with the event title and a link to the event", async () => {
    await seedCalendar([dueEvent([DUE_1_ID])]);

    await dispatchReminders();

    expect(await readNotifications()).toEqual([
      reminderOf(DUE_1_ID, "Due show", DUE_EVENT_ID),
    ]);
  });

  it("skips events outside the 15-minute window, deleted events and users already reminded", async () => {
    await seedCalendar([
      dueEvent([DUE_1_ID]),
      {
        id: REMINDED_EVENT_ID,
        title: "Reminded show",
        startAt: at(10 * MINUTE),
        remindedUsers: [REMINDED_ID],
      },
      {
        id: FAR_OFF_EVENT_ID,
        title: "Far-off show",
        startAt: at(2 * 60 * MINUTE),
        remindedUsers: [FAR_OFF_ID],
      },
      {
        id: STARTED_EVENT_ID,
        title: "Started show",
        startAt: at(-MINUTE),
        remindedUsers: [STARTED_ID],
      },
      {
        id: DELETED_EVENT_ID,
        title: "Deleted show",
        startAt: at(10 * MINUTE),
        deletedAt: at(-MINUTE),
        remindedUsers: [DELETED_EVENT_USER_ID],
      },
    ]);
    await seedSentReminder(REMINDED_ID, REMINDED_EVENT_ID, "Reminded show");

    await dispatchReminders();

    // One new notification for the due reminder; the already-reminded user still has
    // exactly the one seeded above.
    const notifications = await readNotifications();
    expect(notifications).toHaveLength(2);
    expect(notifications).toEqual(
      expect.arrayContaining([
        reminderOf(DUE_1_ID, "Due show", DUE_EVENT_ID),
        reminderOf(REMINDED_ID, "Reminded show", REMINDED_EVENT_ID),
      ]),
    );
  });

  it("adds nothing on a second run", async () => {
    await seedCalendar([dueEvent([DUE_1_ID])]);
    const { db } = await import("../../src/db/connection.js");
    const insertSpy = vi.spyOn(db, "insert");

    await dispatchReminders();
    await dispatchReminders();

    expect(await readNotifications()).toEqual([
      reminderOf(DUE_1_ID, "Due show", DUE_EVENT_ID),
    ]);
    expect(insertSpy).toHaveBeenCalledTimes(1);
  });

  it("writes nothing when no reminder is due", async () => {
    await seedCalendar([
      {
        id: FAR_OFF_EVENT_ID,
        title: "Far-off show",
        startAt: at(2 * 60 * MINUTE),
        remindedUsers: [FAR_OFF_ID],
      },
    ]);
    const { db } = await import("../../src/db/connection.js");
    const insertSpy = vi.spyOn(db, "insert");

    await dispatchReminders();

    expect(insertSpy).not.toHaveBeenCalled();
    expect(await readNotifications()).toEqual([]);
  });

  it("reads due reminders with one lookup and writes them with one insert however many are due", async () => {
    await seedCalendar([dueEvent(DUE_IDS)]);
    const { db } = await import("../../src/db/connection.js");
    const selectSpy = vi.spyOn(db, "select");
    const insertSpy = vi.spyOn(db, "insert");

    await dispatchReminders();

    expect(await readNotifications()).toHaveLength(DUE_IDS.length);
    expect(insertSpy).toHaveBeenCalledTimes(1);
    // Before that insert: the due lookup and its already-reminded check — not one per
    // reminder. (The per-user unread-count pushes only select after the insert.)
    const lookupsBeforeInsert = insertSpy.mock.invocationCallOrder.reduce(
      (count, insertOrder) =>
        count +
        selectSpy.mock.invocationCallOrder.filter((order) => order < insertOrder)
          .length,
      0,
    );
    expect(lookupsBeforeInsert).toBe(2);
  });

  it("leaves every reminder due when the batch insert fails, so the next run sends them", async () => {
    await seedCalendar([dueEvent([DUE_1_ID, DUE_2_ID])]);
    const { db } = await import("../../src/db/connection.js");
    vi.spyOn(db, "insert").mockImplementationOnce(() => {
      throw new Error("inbox insert failed");
    });

    await dispatchReminders();
    expect(await readNotifications()).toEqual([]);

    await dispatchReminders();
    const notified = (await readNotifications()).map(
      (notification) => notification.userId,
    );
    expect(notified).toEqual(expect.arrayContaining([DUE_1_ID, DUE_2_ID]));
    expect(notified).toHaveLength(2);
  });
});
