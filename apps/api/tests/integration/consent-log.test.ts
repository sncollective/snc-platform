/**
 * Integration test: `consent_log.consent_text_version` persistence on `/api/join/:creatorId/complete`
 * and `/api/notify-when-live`, refusal of unregistered versions and unauthenticated callers, and
 * compatibility with pre-existing legacy rows whose `consent_text_version` is NULL.
 *
 * Requires: real dev DB (PostgreSQL) accessible via DATABASE_URL in .env.
 * Run with: bun run --filter @snc/api test:integration
 */

import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { asc, eq } from "drizzle-orm";
import { Hono } from "hono";

import {
  CURRENT_JOIN_CONSENT_TEXT_VERSION,
  CURRENT_NOTIFY_CONSENT_TEXT_VERSION,
  CURRENT_SIGNUP_AGE_CONSENT_TEXT_VERSION,
  PRIVACY_POLICY_VERSION,
  SIGNUP_AGE_CONSENT_SOURCE,
  SIGNUP_AGE_CONSENT_TYPE,
  TERMS_OF_SERVICE_VERSION,
} from "@snc/shared";

import { auth } from "../../src/auth/auth.js";
import { db } from "../../src/db/connection.js";
import { consentLog } from "../../src/db/schema/consent.schema.js";
import { creatorProfiles } from "../../src/db/schema/creator.schema.js";
import {
  channelNotifySubscriptions,
  creatorFollows,
} from "../../src/db/schema/notification.schema.js";
import { channels } from "../../src/db/schema/streaming.schema.js";
import { users } from "../../src/db/schema/user.schema.js";
import { errorHandler } from "../../src/middleware/error-handler.js";
import { followRoutes } from "../../src/routes/follow.routes.js";
import { joinRoutes } from "../../src/routes/join.routes.js";
import { notifyRoutes } from "../../src/routes/notify.routes.js";
import { recordSignupAgeEligibility } from "../../src/services/signup-age-eligibility.js";

// ── App under test ──

const testApp = new Hono();
testApp.onError(errorHandler);
testApp.route("/api/creators", followRoutes);
testApp.route("/api/join", joinRoutes);
testApp.route("/api/notify-when-live", notifyRoutes);

// ── Stable test IDs ──

const USER_ID = randomUUID();
const CREATOR_ID = randomUUID();
const CHANNEL_ID = randomUUID();
const CREATOR_HANDLE = `consent-${CREATOR_ID.slice(0, 8)}`;
const CHANNEL_SLUG = `consent-ch-${CHANNEL_ID.slice(0, 8)}`;

const signInAs = (userId: string): void => {
  const now = new Date();
  vi.spyOn(auth.api, "getSession").mockResolvedValue({
    user: {
      id: userId,
      name: "Consent Test Fan",
      email: `consent-${userId}@snc-test.invalid`,
      emailVerified: true,
      image: null,
      twoFactorEnabled: false,
      createdAt: now,
      updatedAt: now,
    },
    session: {
      id: `sess-${userId}`,
      userId,
      token: `tok-${userId}`,
      expiresAt: new Date(now.getTime() + 3600_000),
      createdAt: now,
      updatedAt: now,
      ipAddress: null,
      userAgent: null,
    },
  });
};

const signOut = (): void => {
  vi.spyOn(auth.api, "getSession").mockResolvedValue(null);
};

// ── Lifecycle ──

beforeAll(async () => {
  const now = new Date();
  await db.insert(users).values({
    id: USER_ID,
    name: "Consent Test Fan",
    email: `consent-${USER_ID}@snc-test.invalid`,
    emailVerified: true,
    createdAt: now,
    updatedAt: now,
  });

  await db.insert(creatorProfiles).values({
    id: CREATOR_ID,
    displayName: "Consent Test Band",
    handle: CREATOR_HANDLE,
    status: "active",
  });

  await db.insert(channels).values({
    id: CHANNEL_ID,
    name: "Consent Test Channel",
    srsStreamName: CHANNEL_SLUG,
    creatorId: CREATOR_ID,
  });
});

beforeEach(async () => {
  vi.restoreAllMocks();
  await db.delete(consentLog).where(eq(consentLog.userId, USER_ID));
  await db.delete(creatorFollows).where(eq(creatorFollows.userId, USER_ID));
  await db.delete(channelNotifySubscriptions).where(eq(channelNotifySubscriptions.userId, USER_ID));
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(async () => {
  await db.delete(channels).where(eq(channels.id, CHANNEL_ID));
  await db.delete(creatorProfiles).where(eq(creatorProfiles.id, CREATOR_ID));
  await db.delete(users).where(eq(users.id, USER_ID));
});

// ── Tests ──

describe("consent_log consent_text_version integration", () => {
  it("records the signup age and Terms attestation without adding a birthdate column", async () => {
    await recordSignupAgeEligibility(USER_ID);

    const rows = await db.select().from(consentLog).where(eq(consentLog.userId, USER_ID));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      userId: USER_ID,
      consentType: SIGNUP_AGE_CONSENT_TYPE,
      policyVersion: TERMS_OF_SERVICE_VERSION,
      consentTextVersion: CURRENT_SIGNUP_AGE_CONSENT_TEXT_VERSION,
      source: SIGNUP_AGE_CONSENT_SOURCE,
    });
  });

  it("records the current consent versions on a direct creator follow", async () => {
    signInAs(USER_ID);

    const res = await testApp.request(`/api/creators/${CREATOR_ID}/follow`, { method: "POST" });

    expect(res.status).toBe(204);
    const rows = await db.select().from(consentLog).where(eq(consentLog.userId, USER_ID));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      userId: USER_ID,
      consentType: "email-contact",
      policyVersion: PRIVACY_POLICY_VERSION,
      consentTextVersion: CURRENT_JOIN_CONSENT_TEXT_VERSION,
      source: `follow:${CREATOR_ID}`,
    });
  });

  it("records CURRENT_JOIN_CONSENT_TEXT_VERSION on POST /api/join/:creatorId/complete", async () => {
    signInAs(USER_ID);

    const res = await testApp.request(`/api/join/${CREATOR_ID}/complete`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        consent: true,
        policyVersion: PRIVACY_POLICY_VERSION,
        consentTextVersion: CURRENT_JOIN_CONSENT_TEXT_VERSION,
      }),
    });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });

    const rows = await db
      .select()
      .from(consentLog)
      .where(eq(consentLog.userId, USER_ID));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      userId: USER_ID,
      consentType: "email-contact",
      policyVersion: PRIVACY_POLICY_VERSION,
      consentTextVersion: CURRENT_JOIN_CONSENT_TEXT_VERSION,
      source: `join:${CREATOR_ID}`,
    });
  });

  it("records CURRENT_NOTIFY_CONSENT_TEXT_VERSION on POST /api/notify-when-live", async () => {
    signInAs(USER_ID);

    const res = await testApp.request("/api/notify-when-live", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        channelId: CHANNEL_ID,
        consent: true,
        consentTextVersion: CURRENT_NOTIFY_CONSENT_TEXT_VERSION,
      }),
    });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });

    const rows = await db
      .select()
      .from(consentLog)
      .where(eq(consentLog.userId, USER_ID));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      userId: USER_ID,
      consentType: "email-contact",
      policyVersion: PRIVACY_POLICY_VERSION,
      consentTextVersion: CURRENT_NOTIFY_CONSENT_TEXT_VERSION,
      source: `notify:${CHANNEL_ID}`,
    });
  });

  it("rejects unregistered consentTextVersion with 400 and writes no consent_log rows", async () => {
    signInAs(USER_ID);

    const joinRes = await testApp.request(`/api/join/${CREATOR_ID}/complete`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        consent: true,
        policyVersion: PRIVACY_POLICY_VERSION,
        consentTextVersion: "join-email-contact-unregistered-v99",
      }),
    });
    expect(joinRes.status).toBe(400);

    const notifyRes = await testApp.request("/api/notify-when-live", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        channelId: CHANNEL_ID,
        consent: true,
        consentTextVersion: "notify-email-contact-unregistered-v99",
      }),
    });
    expect(notifyRes.status).toBe(400);

    const rows = await db
      .select()
      .from(consentLog)
      .where(eq(consentLog.userId, USER_ID));
    expect(rows).toHaveLength(0);
  });

  it("rejects unauthenticated requests with 401 on both consent routes", async () => {
    signOut();

    const joinRes = await testApp.request(`/api/join/${CREATOR_ID}/complete`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        consent: true,
        policyVersion: PRIVACY_POLICY_VERSION,
        consentTextVersion: CURRENT_JOIN_CONSENT_TEXT_VERSION,
      }),
    });
    expect(joinRes.status).toBe(401);

    const notifyRes = await testApp.request("/api/notify-when-live", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        channelId: CHANNEL_ID,
        consent: true,
        consentTextVersion: CURRENT_NOTIFY_CONSENT_TEXT_VERSION,
      }),
    });
    expect(notifyRes.status).toBe(401);
  });

  it("coexists cleanly with pre-existing legacy rows where consent_text_version is NULL", async () => {
    const legacyId = randomUUID();
    const legacyCapturedAt = new Date("2026-06-15T12:00:00.000Z");

    await db.insert(consentLog).values({
      id: legacyId,
      userId: USER_ID,
      consentType: "email-contact",
      policyVersion: PRIVACY_POLICY_VERSION,
      consentTextVersion: null,
      source: `join:${CREATOR_ID}`,
      capturedAt: legacyCapturedAt,
    });

    signInAs(USER_ID);
    const res = await testApp.request("/api/notify-when-live", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        channelId: CHANNEL_ID,
        consent: true,
        consentTextVersion: CURRENT_NOTIFY_CONSENT_TEXT_VERSION,
      }),
    });
    expect(res.status).toBe(200);

    const rows = await db
      .select()
      .from(consentLog)
      .where(eq(consentLog.userId, USER_ID))
      .orderBy(asc(consentLog.capturedAt));

    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      id: legacyId,
      consentTextVersion: null,
    });
    expect(rows[1]).toMatchObject({
      consentTextVersion: CURRENT_NOTIFY_CONSENT_TEXT_VERSION,
      source: `notify:${CHANNEL_ID}`,
    });
  });
});
