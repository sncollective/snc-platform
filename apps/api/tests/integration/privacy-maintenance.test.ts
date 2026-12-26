import { randomUUID } from "node:crypto";

import { eq, inArray } from "drizzle-orm";
import { PgBoss } from "pg-boss";
import type { Job } from "pg-boss";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { config } from "../../src/config.js";
import { db } from "../../src/db/connection.js";
import { mailingListSubscribers } from "../../src/db/schema/mailing-list.schema.js";
import { sessions, users, verifications } from "../../src/db/schema/user.schema.js";
import { handlePrivacyMaintenance } from "../../src/jobs/handlers/privacy-maintenance.js";
import { cleanupExpiredRecords } from "../../src/services/privacy-maintenance.js";

const NOW = new Date("2026-12-26T12:00:00.000Z");
const USER_ID = `privacy-maintenance-${randomUUID()}`;
const EMAIL_PREFIX = `privacy-maintenance-${randomUUID()}`;
const QUEUE = `privacy/test-${randomUUID()}`;
const SUBSCRIBER_IDS = ["expired", "boundary", "fresh", "active", "unsubscribed", "resent", "legacy"].map((label) => `${EMAIL_PREFIX}-${label}`);
const SESSION_IDS = ["expired", "boundary", "future"].map((label) => `${EMAIL_PREFIX}-session-${label}`);
const VERIFICATION_IDS = ["expired", "boundary", "future", "queued"].map((label) => `${EMAIL_PREFIX}-verification-${label}`);

const boss = new PgBoss({
  connectionString: config.DATABASE_URL,
  schema: "pgboss",
  schedule: false,
});

const clearRows = async (): Promise<void> => {
  await db.delete(mailingListSubscribers).where(inArray(mailingListSubscribers.id, SUBSCRIBER_IDS));
  await db.delete(sessions).where(inArray(sessions.id, SESSION_IDS));
  await db.delete(verifications).where(inArray(verifications.id, VERIFICATION_IDS));
};

const remainingIds = async (): Promise<{
  readonly subscribers: readonly string[];
  readonly sessions: readonly string[];
  readonly verifications: readonly string[];
}> => {
  const [subscriberRows, sessionRows, verificationRows] = await Promise.all([
    db.select({ id: mailingListSubscribers.id }).from(mailingListSubscribers).where(inArray(mailingListSubscribers.id, SUBSCRIBER_IDS)),
    db.select({ id: sessions.id }).from(sessions).where(inArray(sessions.id, SESSION_IDS)),
    db.select({ id: verifications.id }).from(verifications).where(inArray(verifications.id, VERIFICATION_IDS)),
  ]);
  return {
    subscribers: subscriberRows.map((row) => row.id),
    sessions: sessionRows.map((row) => row.id),
    verifications: verificationRows.map((row) => row.id),
  };
};

beforeAll(async () => {
  await clearRows();
  await db.delete(users).where(eq(users.id, USER_ID));
  const now = new Date();
  await db.insert(users).values({
    id: USER_ID,
    name: "Privacy maintenance test",
    email: `${EMAIL_PREFIX}@example.test`,
    createdAt: now,
    updatedAt: now,
  });
  await boss.start();
});

beforeEach(clearRows);

afterAll(async () => {
  await boss.offWork(QUEUE);
  await boss.deleteQueue(QUEUE);
  await boss.stop();
  await clearRows();
  await db.delete(users).where(eq(users.id, USER_ID));
});

describe("expired-record privacy maintenance", () => {
  it("deletes only expired auth rows and pending signups older than 48 hours", async () => {
    await db.insert(mailingListSubscribers).values([
      { id: SUBSCRIBER_IDS[0]!, email: `${EMAIL_PREFIX}-expired@example.test`, name: "Expired", status: "pending", lastConfirmationSentAt: new Date(NOW.getTime() - 49 * 60 * 60 * 1_000), createdAt: new Date(NOW.getTime() - 72 * 60 * 60 * 1_000) },
      { id: SUBSCRIBER_IDS[1]!, email: `${EMAIL_PREFIX}-boundary@example.test`, name: "Boundary", status: "pending", createdAt: new Date(NOW.getTime() - 48 * 60 * 60 * 1_000) },
      { id: SUBSCRIBER_IDS[2]!, email: `${EMAIL_PREFIX}-fresh@example.test`, name: "Fresh", status: "pending", createdAt: NOW },
      { id: SUBSCRIBER_IDS[3]!, email: `${EMAIL_PREFIX}-active@example.test`, name: "Active", status: "active", confirmedAt: NOW, createdAt: new Date(NOW.getTime() - 72 * 60 * 60 * 1_000) },
      { id: SUBSCRIBER_IDS[4]!, email: `${EMAIL_PREFIX}-unsubscribed@example.test`, name: "Unsubscribed", status: "unsubscribed", unsubscribedAt: NOW, createdAt: new Date(NOW.getTime() - 72 * 60 * 60 * 1_000) },
      { id: SUBSCRIBER_IDS[5]!, email: `${EMAIL_PREFIX}-resent@example.test`, name: "Resent", status: "pending", lastConfirmationSentAt: NOW, createdAt: new Date(NOW.getTime() - 72 * 60 * 60 * 1_000) },
      { id: SUBSCRIBER_IDS[6]!, email: `${EMAIL_PREFIX}-legacy@example.test`, name: "Legacy", status: "pending", lastConfirmationSentAt: null, createdAt: new Date(NOW.getTime() - 72 * 60 * 60 * 1_000) },
    ]);
    await db.insert(sessions).values([
      { id: SESSION_IDS[0]!, userId: USER_ID, token: `${SESSION_IDS[0]}-token`, expiresAt: new Date(NOW.getTime() - 1), createdAt: NOW, updatedAt: NOW },
      { id: SESSION_IDS[1]!, userId: USER_ID, token: `${SESSION_IDS[1]}-token`, expiresAt: NOW, createdAt: NOW, updatedAt: NOW },
      { id: SESSION_IDS[2]!, userId: USER_ID, token: `${SESSION_IDS[2]}-token`, expiresAt: new Date(NOW.getTime() + 1), createdAt: NOW, updatedAt: NOW },
    ]);
    await db.insert(verifications).values([
      { id: VERIFICATION_IDS[0]!, identifier: "expired", value: "expired", expiresAt: new Date(NOW.getTime() - 1) },
      { id: VERIFICATION_IDS[1]!, identifier: "boundary", value: "boundary", expiresAt: NOW },
      { id: VERIFICATION_IDS[2]!, identifier: "future", value: "future", expiresAt: new Date(NOW.getTime() + 1) },
    ]);

    const counts = await cleanupExpiredRecords(NOW);

    expect(counts).toEqual({ pendingMailingListSubscribers: 2, sessions: 2, verifications: 2 });
    const remaining = await remainingIds();
    expect([...remaining.subscribers].sort()).toEqual(SUBSCRIBER_IDS.slice(1, -1).sort());
    expect(remaining.sessions).toEqual([SESSION_IDS[2]]);
    expect(remaining.verifications).toEqual([VERIFICATION_IDS[2]]);
  });

  it("runs through a real pg-boss queue and completes the deletion", async () => {
    await db.insert(verifications).values({
      id: VERIFICATION_IDS[3]!,
      identifier: "queued",
      value: "queued",
      expiresAt: new Date(Date.now() - 1),
    });
    await boss.createQueue(QUEUE);
    await boss.work(QUEUE, { pollingIntervalSeconds: 1 }, async (jobs) => {
      await handlePrivacyMaintenance(jobs as [Job]);
    });

    await boss.send(QUEUE, {});

    await vi.waitFor(async () => {
      const rows = await db.select({ id: verifications.id }).from(verifications).where(eq(verifications.id, VERIFICATION_IDS[3]!));
      expect(rows).toEqual([]);
    }, { timeout: 10_000, interval: 100 });
  });
});
