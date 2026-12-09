/**
 * Integration test: notification dispatch against real PostgreSQL and a real pg-boss queue.
 *
 * Proves the batched dispatch end to end: one preference lookup decides the recipients,
 * one insert stores their audit rows, one queue insert enqueues their send jobs and one
 * insert adds their in-app notifications. Only the queue name and the boss instance are
 * swapped, so the jobs land on a queue the running dev API's `notification/send` worker
 * never polls.
 *
 * Requires: real dev DB (PostgreSQL) accessible via DATABASE_URL in .env.
 * Run with: bun run --filter @snc/api test:integration
 */

import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { randomUUID } from "node:crypto";
import { PgBoss } from "pg-boss";
import { eq, inArray } from "drizzle-orm";

import type { NotificationSendJobData } from "../../src/jobs/handlers/notification-send.js";

afterEach(() => {
  vi.resetModules();
});

// ── Stable test IDs ──

const PREFIX = "test-dispatch";
const CREATOR_ID = `${PREFIX}-creator`;
/** No preference row: opted in by default. */
const DEFAULT_OPT_IN_ID = `${PREFIX}-default-opt-in`;
const EXPLICIT_OPT_IN_ID = `${PREFIX}-explicit-opt-in`;
const OPTED_OUT_ID = `${PREFIX}-opted-out`;
const OPTED_OUT_OTHER_EVENT_ID = `${PREFIX}-opted-out-other-event`;
const USER_IDS = [
  DEFAULT_OPT_IN_ID,
  EXPLICIT_OPT_IN_ID,
  OPTED_OUT_ID,
  OPTED_OUT_OTHER_EVENT_ID,
];
const RECIPIENT_IDS = [
  DEFAULT_OPT_IN_ID,
  EXPLICIT_OPT_IN_ID,
  OPTED_OUT_OTHER_EVENT_ID,
];
const emailOf = (userId: string): string => `${userId}@snc-test.invalid`;

const PAYLOAD = { creatorName: "Dispatch Creator", liveUrl: "https://s-nc.test/live" };

// ── pg-boss ──

const QUEUE_PREFIX = "test/notification-dispatch-";

let boss: PgBoss;
const testQueues: string[] = [];

beforeAll(async () => {
  const { config } = await import("../../src/config.js");
  boss = new PgBoss({
    connectionString: config.DATABASE_URL,
    schema: "pgboss",
    schedule: false,
  });
  await boss.start();

  // Queues a previously aborted run left behind are removed too.
  for (const queue of await boss.getQueues()) {
    if (queue.name.startsWith(QUEUE_PREFIX)) await boss.deleteQueue(queue.name);
  }
});

afterAll(async () => {
  for (const queueName of testQueues) {
    await boss.deleteQueue(queueName);
  }
  await boss.stop();
});

/** One queued job as pg-boss stores it, data and delivery policy. */
type QueuedJob = Awaited<ReturnType<PgBoss["findJobs"]>>[number];

/** A queue only this test process knows, so no running worker picks up its jobs. */
const createTestQueue = async (): Promise<string> => {
  const queueName = `${QUEUE_PREFIX}${randomUUID()}`;
  // Distinctive values, so the jobs can be shown to inherit the queue's policy.
  await boss.createQueue(queueName, {
    retryLimit: 5,
    retryDelay: 30,
    expireInSeconds: 300,
  });
  testQueues.push(queueName);
  return queueName;
};

// ── Fixtures ──

const cleanup = async (): Promise<void> => {
  const { db } = await import("../../src/db/connection.js");
  const { creatorProfiles } = await import(
    "../../src/db/schema/creator.schema.js"
  );
  const { users } = await import("../../src/db/schema/user.schema.js");

  // Follows, preferences, audit rows and inbox notifications cascade from the users.
  await db.delete(creatorProfiles).where(eq(creatorProfiles.id, CREATOR_ID));
  await db.delete(users).where(inArray(users.id, USER_IDS));
};

const seedAudience = async (): Promise<void> => {
  const { db } = await import("../../src/db/connection.js");
  const { creatorProfiles } = await import(
    "../../src/db/schema/creator.schema.js"
  );
  const { users } = await import("../../src/db/schema/user.schema.js");
  const { creatorFollows, notificationPreferences } = await import(
    "../../src/db/schema/notification.schema.js"
  );

  const now = new Date();
  await db.insert(users).values(
    USER_IDS.map((id) => ({
      id,
      name: id,
      email: emailOf(id),
      createdAt: now,
      updatedAt: now,
    })),
  );
  await db
    .insert(creatorProfiles)
    .values({ id: CREATOR_ID, displayName: "Dispatch test creator" });
  await db.insert(creatorFollows).values(
    USER_IDS.map((userId) => ({ userId, creatorId: CREATOR_ID })),
  );
  await db.insert(notificationPreferences).values([
    { userId: EXPLICIT_OPT_IN_ID, eventType: "go_live", channel: "email", enabled: true },
    { userId: OPTED_OUT_ID, eventType: "go_live", channel: "email", enabled: false },
    // An opt-out for another event type does not reach this dispatch.
    {
      userId: OPTED_OUT_OTHER_EVENT_ID,
      eventType: "new_content",
      channel: "email",
      enabled: false,
    },
  ]);
};

/** The dispatch service wired to this process's boss and its private queue. */
const loadDispatch = async (
  queueName: string,
): Promise<typeof import("../../src/services/notification-dispatch.js")> => {
  vi.doMock("../../src/jobs/boss.js", () => ({ getBoss: () => boss }));
  vi.doMock("../../src/jobs/queue-names.js", () => ({
    JOB_QUEUES: { NOTIFICATION_SEND: queueName },
  }));
  return import("../../src/services/notification-dispatch.js");
};

/** Everything the dispatch wrote for the test users, as stored. */
const readDispatchState = async (
  queueName: string,
): Promise<{
  auditRows: {
    id: string;
    userId: string;
    status: string;
    eventType: string;
    channel: string;
    payload: unknown;
  }[];
  queueJobs: NotificationSendJobData[];
  /** Delivery policy the queue gave each job. */
  queuePolicies: Pick<
    QueuedJob,
    "state" | "retryLimit" | "retryDelay" | "expireInSeconds"
  >[];
  inboxRows: {
    userId: string;
    type: string;
    title: string;
    body: string;
    actionUrl: string | null;
  }[];
}> => {
  const { db } = await import("../../src/db/connection.js");
  const { notificationJobs } = await import(
    "../../src/db/schema/notification.schema.js"
  );
  const { inboxNotifications } = await import(
    "../../src/db/schema/notification-inbox.schema.js"
  );

  const auditRows = await db
    .select({
      id: notificationJobs.id,
      userId: notificationJobs.userId,
      status: notificationJobs.status,
      eventType: notificationJobs.eventType,
      channel: notificationJobs.channel,
      payload: notificationJobs.payload,
    })
    .from(notificationJobs)
    .where(inArray(notificationJobs.userId, USER_IDS));

  const queueJobs = await boss.findJobs<NotificationSendJobData>(queueName, {
    queued: true,
  });

  const inboxRows = await db
    .select({
      userId: inboxNotifications.userId,
      type: inboxNotifications.type,
      title: inboxNotifications.title,
      body: inboxNotifications.body,
      actionUrl: inboxNotifications.actionUrl,
    })
    .from(inboxNotifications)
    .where(inArray(inboxNotifications.userId, USER_IDS));

  return {
    auditRows,
    queueJobs: queueJobs.map((job) => job.data),
    queuePolicies: queueJobs.map(
      ({ state, retryLimit, retryDelay, expireInSeconds }) => ({
        state,
        retryLimit,
        retryDelay,
        expireInSeconds,
      }),
    ),
    inboxRows,
  };
};

beforeEach(async () => {
  await cleanup();
  await seedAudience();
});
afterAll(cleanup);

// ── Tests ──

describe("dispatchNotification (real DB and queue)", () => {
  it("lands one audit row, one send job and one inbox notification for each opted-in recipient only", async () => {
    const queueName = await createTestQueue();
    const { dispatchNotification } = await loadDispatch(queueName);

    await dispatchNotification({
      eventType: "go_live",
      creatorId: CREATOR_ID,
      payload: PAYLOAD,
    });

    const { auditRows, queueJobs, queuePolicies } = await readDispatchState(queueName);

    expect(auditRows.map((row) => row.userId).sort()).toEqual(
      [...RECIPIENT_IDS].sort(),
    );
    expect(auditRows).toEqual(
      RECIPIENT_IDS.map(() => ({
        id: expect.any(String),
        userId: expect.any(String),
        status: "pending",
        eventType: "go_live",
        channel: "email",
        payload: PAYLOAD,
      })),
    );

    // Every job carries the id of an audit row and the address of the user it belongs to.
    expect(queueJobs).toHaveLength(RECIPIENT_IDS.length);
    expect(queueJobs.map((job) => job.userId).sort()).toEqual(
      [...RECIPIENT_IDS].sort(),
    );
    for (const job of queueJobs) {
      const auditRow = auditRows.find((row) => row.id === job.jobId);
      expect(auditRow?.userId).toBe(job.userId);
      expect(job).toEqual({
        jobId: job.jobId,
        userId: job.userId,
        email: emailOf(job.userId),
        name: job.userId,
        eventType: "go_live",
        payload: PAYLOAD,
      });
    }

    // Batched or not, each job carries the delivery policy of its queue.
    expect(queuePolicies).toEqual(
      RECIPIENT_IDS.map(() => ({
        state: "created",
        retryLimit: 5,
        retryDelay: 30,
        expireInSeconds: 300,
      })),
    );

    // Inbox notifications are created after dispatch returns, so rendezvous on them.
    await vi.waitFor(async () => {
      const { inboxRows } = await readDispatchState(queueName);
      expect(inboxRows).toHaveLength(RECIPIENT_IDS.length);
      expect(inboxRows.map((row) => row.userId).sort()).toEqual(
        [...RECIPIENT_IDS].sort(),
      );
      for (const row of inboxRows) {
        expect(row).toEqual({
          userId: row.userId,
          type: "go_live",
          title: "Stream is live!",
          body: "Dispatch Creator is streaming",
          actionUrl: null,
        });
      }
    });
  });

  it("writes the audit rows, the queue jobs and the inbox notifications in one batch each", async () => {
    const queueName = await createTestQueue();
    const { dispatchNotification } = await loadDispatch(queueName);
    const { db } = await import("../../src/db/connection.js");
    const insertSpy = vi.spyOn(db, "insert");
    const queueInsertSpy = vi.spyOn(boss, "insert");

    await dispatchNotification({
      eventType: "go_live",
      creatorId: CREATOR_ID,
      payload: PAYLOAD,
    });

    // Three recipients, but one audit insert, one inbox insert and one queue insert.
    expect(insertSpy).toHaveBeenCalledTimes(2);
    expect(queueInsertSpy).toHaveBeenCalledTimes(1);
    expect(queueInsertSpy.mock.calls[0]?.[0]).toBe(queueName);
    expect(queueInsertSpy.mock.calls[0]?.[1]).toHaveLength(RECIPIENT_IDS.length);
  });
});
