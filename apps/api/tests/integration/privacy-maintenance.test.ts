import { randomUUID } from "node:crypto";

import { eq, inArray } from "drizzle-orm";
import { PgBoss } from "pg-boss";
import type { Job } from "pg-boss";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { config } from "../../src/config.js";
import { db } from "../../src/db/connection.js";
import { inviteTokens } from "../../src/db/schema/invite.schema.js";
import {
  mailingListConsentEvents,
  mailingListSubscribers,
} from "../../src/db/schema/mailing-list.schema.js";
import { studioInquiries } from "../../src/db/schema/studio.schema.js";
import { sessions, users, verifications } from "../../src/db/schema/user.schema.js";
import { handlePrivacyMaintenance } from "../../src/jobs/handlers/privacy-maintenance.js";
import { cleanupExpiredRecords } from "../../src/services/privacy-maintenance.js";

const NOW = new Date("2026-12-26T12:00:00.000Z");
const HOUR_MS = 60 * 60 * 1_000;
const DAY_MS = 24 * HOUR_MS;
const USER_ID = `privacy-maintenance-${randomUUID()}`;
const EMAIL_PREFIX = `privacy-maintenance-${randomUUID()}`;
const QUEUE = `privacy/test-${randomUUID()}`;
const SUBSCRIBER_IDS = {
  pendingExpired: `${EMAIL_PREFIX}-pending-expired`,
  pendingBoundary: `${EMAIL_PREFIX}-pending-boundary`,
  pendingFresh: `${EMAIL_PREFIX}-pending-fresh`,
  activeOld: `${EMAIL_PREFIX}-active-old`,
  unsubscribedExpired: `${EMAIL_PREFIX}-unsubscribed-expired`,
  unsubscribedBoundary: `${EMAIL_PREFIX}-unsubscribed-boundary`,
  unsubscribedFresh: `${EMAIL_PREFIX}-unsubscribed-fresh`,
  pendingResent: `${EMAIL_PREFIX}-pending-resent`,
  pendingLegacy: `${EMAIL_PREFIX}-pending-legacy`,
} as const;
const ALL_SUBSCRIBER_IDS = Object.values(SUBSCRIBER_IDS);
const STUDIO_INQUIRY_IDS = {
  archivedExpired: `${EMAIL_PREFIX}-archived-expired`,
  archivedBoundary: `${EMAIL_PREFIX}-archived-boundary`,
  archivedFresh: `${EMAIL_PREFIX}-archived-fresh`,
  newOld: `${EMAIL_PREFIX}-new-old`,
  contactedOld: `${EMAIL_PREFIX}-contacted-old`,
} as const;
const ALL_STUDIO_INQUIRY_IDS = Object.values(STUDIO_INQUIRY_IDS);
const INVITE_IDS = {
  expired: `${EMAIL_PREFIX}-invite-expired`,
  boundary: `${EMAIL_PREFIX}-invite-boundary`,
  recentlyExpired: `${EMAIL_PREFIX}-invite-recently-expired`,
  unexpired: `${EMAIL_PREFIX}-invite-unexpired`,
} as const;
const ALL_INVITE_IDS = Object.values(INVITE_IDS);
const CONSENT_EVENT_IDS = {
  unsubscribedExpired: `${EMAIL_PREFIX}-consent-unsubscribed-expired`,
  unsubscribedBoundary: `${EMAIL_PREFIX}-consent-unsubscribed-boundary`,
} as const;
const ALL_CONSENT_EVENT_IDS = Object.values(CONSENT_EVENT_IDS);
const SESSION_IDS = {
  expired: `${EMAIL_PREFIX}-session-expired`,
  boundary: `${EMAIL_PREFIX}-session-boundary`,
  future: `${EMAIL_PREFIX}-session-future`,
} as const;
const ALL_SESSION_IDS = Object.values(SESSION_IDS);
const VERIFICATION_IDS = {
  expired: `${EMAIL_PREFIX}-verification-expired`,
  boundary: `${EMAIL_PREFIX}-verification-boundary`,
  future: `${EMAIL_PREFIX}-verification-future`,
  queued: `${EMAIL_PREFIX}-verification-queued`,
} as const;
const ALL_VERIFICATION_IDS = Object.values(VERIFICATION_IDS);

const boss = new PgBoss({
  connectionString: config.DATABASE_URL,
  schema: "pgboss",
  schedule: false,
});

const clearRows = async (): Promise<void> => {
  await db.delete(mailingListConsentEvents).where(inArray(mailingListConsentEvents.id, ALL_CONSENT_EVENT_IDS));
  await Promise.all([
    db.delete(mailingListSubscribers).where(inArray(mailingListSubscribers.id, ALL_SUBSCRIBER_IDS)),
    db.delete(studioInquiries).where(inArray(studioInquiries.id, ALL_STUDIO_INQUIRY_IDS)),
    db.delete(inviteTokens).where(inArray(inviteTokens.id, ALL_INVITE_IDS)),
    db.delete(sessions).where(inArray(sessions.id, ALL_SESSION_IDS)),
    db.delete(verifications).where(inArray(verifications.id, ALL_VERIFICATION_IDS)),
  ]);
};

const remainingIds = async (): Promise<{
  readonly subscribers: readonly string[];
  readonly consentEvents: readonly string[];
  readonly studioInquiries: readonly string[];
  readonly inviteTokens: readonly string[];
  readonly sessions: readonly string[];
  readonly verifications: readonly string[];
}> => {
  const [
    subscriberRows,
    consentEventRows,
    studioInquiryRows,
    inviteRows,
    sessionRows,
    verificationRows,
  ] = await Promise.all([
    db.select({ id: mailingListSubscribers.id }).from(mailingListSubscribers).where(inArray(mailingListSubscribers.id, ALL_SUBSCRIBER_IDS)),
    db.select({ id: mailingListConsentEvents.id }).from(mailingListConsentEvents).where(inArray(mailingListConsentEvents.id, ALL_CONSENT_EVENT_IDS)),
    db.select({ id: studioInquiries.id }).from(studioInquiries).where(inArray(studioInquiries.id, ALL_STUDIO_INQUIRY_IDS)),
    db.select({ id: inviteTokens.id }).from(inviteTokens).where(inArray(inviteTokens.id, ALL_INVITE_IDS)),
    db.select({ id: sessions.id }).from(sessions).where(inArray(sessions.id, ALL_SESSION_IDS)),
    db.select({ id: verifications.id }).from(verifications).where(inArray(verifications.id, ALL_VERIFICATION_IDS)),
  ]);
  return {
    subscribers: subscriberRows.map((row) => row.id),
    consentEvents: consentEventRows.map((row) => row.id),
    studioInquiries: studioInquiryRows.map((row) => row.id),
    inviteTokens: inviteRows.map((row) => row.id),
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
  it("enforces every cutoff while preserving active, recent, boundary, and non-archived rows", async () => {
    await db.insert(mailingListSubscribers).values([
      { id: SUBSCRIBER_IDS.pendingExpired, email: `${EMAIL_PREFIX}-pending-expired@example.test`, name: "Pending expired", status: "pending", lastConfirmationSentAt: new Date(NOW.getTime() - 49 * HOUR_MS), createdAt: new Date(NOW.getTime() - 72 * HOUR_MS) },
      { id: SUBSCRIBER_IDS.pendingBoundary, email: `${EMAIL_PREFIX}-pending-boundary@example.test`, name: "Pending boundary", status: "pending", createdAt: new Date(NOW.getTime() - 48 * HOUR_MS) },
      { id: SUBSCRIBER_IDS.pendingFresh, email: `${EMAIL_PREFIX}-pending-fresh@example.test`, name: "Pending fresh", status: "pending", createdAt: NOW },
      { id: SUBSCRIBER_IDS.activeOld, email: `${EMAIL_PREFIX}-active-old@example.test`, name: "Active old", status: "active", confirmedAt: new Date(NOW.getTime() - 400 * DAY_MS), createdAt: new Date(NOW.getTime() - 400 * DAY_MS) },
      { id: SUBSCRIBER_IDS.unsubscribedExpired, email: `${EMAIL_PREFIX}-unsubscribed-expired@example.test`, name: "Unsubscribed expired", status: "unsubscribed", confirmedAt: new Date(NOW.getTime() - 120 * DAY_MS), unsubscribedAt: new Date(NOW.getTime() - 90 * DAY_MS - 1), createdAt: new Date(NOW.getTime() - 120 * DAY_MS) },
      { id: SUBSCRIBER_IDS.unsubscribedBoundary, email: `${EMAIL_PREFIX}-unsubscribed-boundary@example.test`, name: "Unsubscribed boundary", status: "unsubscribed", confirmedAt: new Date(NOW.getTime() - 120 * DAY_MS), unsubscribedAt: new Date(NOW.getTime() - 90 * DAY_MS), createdAt: new Date(NOW.getTime() - 120 * DAY_MS) },
      { id: SUBSCRIBER_IDS.unsubscribedFresh, email: `${EMAIL_PREFIX}-unsubscribed-fresh@example.test`, name: "Unsubscribed fresh", status: "unsubscribed", confirmedAt: new Date(NOW.getTime() - 2 * DAY_MS), unsubscribedAt: new Date(NOW.getTime() - DAY_MS), createdAt: new Date(NOW.getTime() - 2 * DAY_MS) },
      { id: SUBSCRIBER_IDS.pendingResent, email: `${EMAIL_PREFIX}-pending-resent@example.test`, name: "Pending resent", status: "pending", lastConfirmationSentAt: NOW, createdAt: new Date(NOW.getTime() - 72 * HOUR_MS) },
      { id: SUBSCRIBER_IDS.pendingLegacy, email: `${EMAIL_PREFIX}-pending-legacy@example.test`, name: "Pending legacy", status: "pending", lastConfirmationSentAt: null, createdAt: new Date(NOW.getTime() - 72 * HOUR_MS) },
    ]);
    await db.insert(mailingListConsentEvents).values([
      { id: CONSENT_EVENT_IDS.unsubscribedExpired, subscriberId: SUBSCRIBER_IDS.unsubscribedExpired, eventType: "unsubscribed", policyVersion: "2026-12-28", consentTextVersion: null, source: "web_unsubscribe", createdAt: new Date(NOW.getTime() - 90 * DAY_MS - 1) },
      { id: CONSENT_EVENT_IDS.unsubscribedBoundary, subscriberId: SUBSCRIBER_IDS.unsubscribedBoundary, eventType: "unsubscribed", policyVersion: "2026-12-28", consentTextVersion: null, source: "web_unsubscribe", createdAt: new Date(NOW.getTime() - 90 * DAY_MS) },
    ]);
    await db.insert(studioInquiries).values([
      { id: STUDIO_INQUIRY_IDS.archivedExpired, name: "Archived expired", email: `${EMAIL_PREFIX}-archived-expired@example.test`, services: ["recording"], status: "archived", createdAt: new Date(NOW.getTime() - 400 * DAY_MS), updatedAt: new Date(NOW.getTime() - 365 * DAY_MS - 1) },
      { id: STUDIO_INQUIRY_IDS.archivedBoundary, name: "Archived boundary", email: `${EMAIL_PREFIX}-archived-boundary@example.test`, services: ["recording"], status: "archived", createdAt: new Date(NOW.getTime() - 400 * DAY_MS), updatedAt: new Date(NOW.getTime() - 365 * DAY_MS) },
      { id: STUDIO_INQUIRY_IDS.archivedFresh, name: "Archived fresh", email: `${EMAIL_PREFIX}-archived-fresh@example.test`, services: ["recording"], status: "archived", createdAt: NOW, updatedAt: NOW },
      { id: STUDIO_INQUIRY_IDS.newOld, name: "New old", email: `${EMAIL_PREFIX}-new-old@example.test`, services: ["recording"], status: "new", createdAt: new Date(NOW.getTime() - 400 * DAY_MS), updatedAt: new Date(NOW.getTime() - 400 * DAY_MS) },
      { id: STUDIO_INQUIRY_IDS.contactedOld, name: "Contacted old", email: `${EMAIL_PREFIX}-contacted-old@example.test`, services: ["recording"], status: "contacted", createdAt: new Date(NOW.getTime() - 400 * DAY_MS), updatedAt: new Date(NOW.getTime() - 400 * DAY_MS) },
    ]);
    await db.insert(inviteTokens).values([
      { id: INVITE_IDS.expired, type: "creator_owner", email: `${EMAIL_PREFIX}-invite-expired@example.test`, payload: { displayName: "Expired invite" }, tokenHash: `${INVITE_IDS.expired}-hash`, expiresAt: new Date(NOW.getTime() - 30 * DAY_MS - 1), createdBy: USER_ID },
      { id: INVITE_IDS.boundary, type: "creator_owner", email: `${EMAIL_PREFIX}-invite-boundary@example.test`, payload: { displayName: "Boundary invite" }, tokenHash: `${INVITE_IDS.boundary}-hash`, expiresAt: new Date(NOW.getTime() - 30 * DAY_MS), createdBy: USER_ID },
      { id: INVITE_IDS.recentlyExpired, type: "creator_owner", email: `${EMAIL_PREFIX}-invite-recently-expired@example.test`, payload: { displayName: "Recently expired invite" }, tokenHash: `${INVITE_IDS.recentlyExpired}-hash`, expiresAt: new Date(NOW.getTime() - 1), createdBy: USER_ID },
      { id: INVITE_IDS.unexpired, type: "creator_owner", email: `${EMAIL_PREFIX}-invite-unexpired@example.test`, payload: { displayName: "Unexpired invite" }, tokenHash: `${INVITE_IDS.unexpired}-hash`, expiresAt: new Date(NOW.getTime() + 1), createdBy: USER_ID },
    ]);
    await db.insert(sessions).values([
      { id: SESSION_IDS.expired, userId: USER_ID, token: `${SESSION_IDS.expired}-token`, expiresAt: new Date(NOW.getTime() - 1), createdAt: NOW, updatedAt: NOW },
      { id: SESSION_IDS.boundary, userId: USER_ID, token: `${SESSION_IDS.boundary}-token`, expiresAt: NOW, createdAt: NOW, updatedAt: NOW },
      { id: SESSION_IDS.future, userId: USER_ID, token: `${SESSION_IDS.future}-token`, expiresAt: new Date(NOW.getTime() + 1), createdAt: NOW, updatedAt: NOW },
    ]);
    await db.insert(verifications).values([
      { id: VERIFICATION_IDS.expired, identifier: "expired", value: "expired", expiresAt: new Date(NOW.getTime() - 1) },
      { id: VERIFICATION_IDS.boundary, identifier: "boundary", value: "boundary", expiresAt: NOW },
      { id: VERIFICATION_IDS.future, identifier: "future", value: "future", expiresAt: new Date(NOW.getTime() + 1) },
    ]);

    const counts = await cleanupExpiredRecords(NOW);

    expect(counts).toEqual({
      pendingMailingListSubscribers: 2,
      unsubscribedMailingListSubscribers: 1,
      archivedStudioInquiries: 1,
      expiredInviteTokens: 1,
      sessions: 2,
      verifications: 2,
    });
    const remaining = await remainingIds();
    expect([...remaining.subscribers].sort()).toEqual([
      SUBSCRIBER_IDS.pendingBoundary,
      SUBSCRIBER_IDS.pendingFresh,
      SUBSCRIBER_IDS.activeOld,
      SUBSCRIBER_IDS.unsubscribedBoundary,
      SUBSCRIBER_IDS.unsubscribedFresh,
      SUBSCRIBER_IDS.pendingResent,
    ].sort());
    expect(remaining.consentEvents).toEqual([CONSENT_EVENT_IDS.unsubscribedBoundary]);
    expect([...remaining.studioInquiries].sort()).toEqual([
      STUDIO_INQUIRY_IDS.archivedBoundary,
      STUDIO_INQUIRY_IDS.archivedFresh,
      STUDIO_INQUIRY_IDS.newOld,
      STUDIO_INQUIRY_IDS.contactedOld,
    ].sort());
    expect([...remaining.inviteTokens].sort()).toEqual([
      INVITE_IDS.boundary,
      INVITE_IDS.recentlyExpired,
      INVITE_IDS.unexpired,
    ].sort());
    expect(remaining.sessions).toEqual([SESSION_IDS.future]);
    expect(remaining.verifications).toEqual([VERIFICATION_IDS.future]);
  });

  it("runs through a real pg-boss queue and completes the deletion", async () => {
    await db.insert(verifications).values({
      id: VERIFICATION_IDS.queued,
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
      const rows = await db.select({ id: verifications.id }).from(verifications).where(eq(verifications.id, VERIFICATION_IDS.queued));
      expect(rows).toEqual([]);
    }, { timeout: 10_000, interval: 100 });
  });
});
