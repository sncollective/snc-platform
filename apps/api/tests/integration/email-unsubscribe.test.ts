/**
 * Integration test: the email unsubscribe endpoints and their effect on dispatch, against the
 * real dev PostgreSQL.
 *
 * Covers both RFC 8058 request shapes, the non-mutating GET, idempotency, the deleted-user and
 * refused-token paths, and that a later dispatch enqueues no email for a user who opted out.
 *
 * Requires: real dev DB (PostgreSQL) accessible via DATABASE_URL in .env.
 * Run with: bun run --filter @snc/api test:integration
 */

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { asc, eq, inArray } from "drizzle-orm";
import { Hono } from "hono";

import { NOTIFICATION_EVENT_TYPES, PRIVACY_POLICY_VERSION } from "@snc/shared";

import { app } from "../../src/app.js";
import { config } from "../../src/config.js";
import { db } from "../../src/db/connection.js";
import { consentLog } from "../../src/db/schema/consent.schema.js";
import {
  mailingListConsentEvents,
  mailingListSubscribers,
} from "../../src/db/schema/mailing-list.schema.js";
import { creatorProfiles } from "../../src/db/schema/creator.schema.js";
import {
  channelNotifySubscriptions,
  creatorFollows,
  notificationJobs,
  notificationPreferences,
} from "../../src/db/schema/notification.schema.js";
import { channels } from "../../src/db/schema/streaming.schema.js";
import { studioInquiries } from "../../src/db/schema/studio.schema.js";
import { users } from "../../src/db/schema/user.schema.js";
import { getFrontendBaseUrl } from "../../src/lib/route-utils.js";
import {
  signMailingListUnsubscribeToken,
  signUnsubscribeToken,
  UNSUBSCRIBE_TOKEN_TTL_MS,
} from "../../src/lib/unsubscribe-token.js";
import { errorHandler } from "../../src/middleware/error-handler.js";
import { emailUnsubscribeRoutes } from "../../src/routes/email-unsubscribe.routes.js";

// ── App under test ──

/** The routes alone, for the request-level cases; the full `app` proves the mount. */
const routesApp = new Hono();
routesApp.onError(errorHandler);
routesApp.route("/api/email", emailUnsubscribeRoutes);

// ── Stable test IDs ──

const PREFIX = "test-email-unsubscribe";
const USER_ID = `${PREFIX}-user`;
const DELETED_USER_ID = `${PREFIX}-deleted`;
const FOLLOWER_UNSUB_ID = `${PREFIX}-follower-unsub`;
const FOLLOWER_KEPT_ID = `${PREFIX}-follower-kept`;
const SUBSCRIBER_UNSUB_ID = `${PREFIX}-subscriber-unsub`;
const SUBSCRIBER_KEPT_ID = `${PREFIX}-subscriber-kept`;
const BOTH_STORES_USER_ID = `${PREFIX}-both-stores-user`;
const MATCHED_CASE_USER_ID = `${PREFIX}-matched-case-user`;
const USER_IDS = [
  USER_ID,
  DELETED_USER_ID,
  FOLLOWER_UNSUB_ID,
  FOLLOWER_KEPT_ID,
  SUBSCRIBER_UNSUB_ID,
  SUBSCRIBER_KEPT_ID,
  BOTH_STORES_USER_ID,
  MATCHED_CASE_USER_ID,
];
/** Mailing-list rows this file creates, by subscriber id. */
const ML_BOTH_ID = `${PREFIX}-ml-both`;
const ML_CASE_ID = `${PREFIX}-ml-case`;
const ML_DELETED_ID = `${PREFIX}-ml-deleted`;
const ML_SUBSCRIBER_IDS = [ML_BOTH_ID, ML_CASE_ID, ML_DELETED_ID];
const STUDIO_INQUIRY_ID = randomUUID();
const STUDIO_BYSTANDER_INQUIRY_ID = randomUUID();
const STUDIO_INQUIRY_IDS = [STUDIO_INQUIRY_ID, STUDIO_BYSTANDER_INQUIRY_ID];
const CREATOR_ID = `${PREFIX}-creator`;
const CHANNEL_ID = `${PREFIX}-channel`;
const emailOf = (userId: string): string => `${userId}@snc-test.invalid`;

// ── Request helpers ──

// A fresh client address per request: the limiter is module state that outlives a test.
let requestIp = 0;
const headers = (extra: Record<string, string> = {}): Record<string, string> => {
  requestIp += 1;
  return { "X-Forwarded-For": `203.0.113.${requestIp % 250 + 1}`, ...extra };
};

const postJson = (token: string) =>
  routesApp.request("/api/email/unsubscribe", {
    method: "POST",
    headers: headers({ "Content-Type": "application/json" }),
    body: JSON.stringify({ token }),
  });

const postOneClick = (token: string, body = "List-Unsubscribe=One-Click") =>
  routesApp.request(`/api/email/unsubscribe?token=${encodeURIComponent(token)}`, {
    method: "POST",
    headers: headers({ "Content-Type": "application/x-www-form-urlencoded" }),
    body,
  });

const get = (queryString = "") =>
  routesApp.request(`/api/email/unsubscribe${queryString}`, { headers: headers() });

const tokenFor = (userId: string): string => signUnsubscribeToken(userId, config);

// ── State readers ──

const preferencesOf = async (userId: string) =>
  db
    .select({ eventType: notificationPreferences.eventType, enabled: notificationPreferences.enabled })
    .from(notificationPreferences)
    .where(eq(notificationPreferences.userId, userId))
    .orderBy(asc(notificationPreferences.eventType));

const consentRowsOf = async (userId: string) =>
  db
    .select({
      consentType: consentLog.consentType,
      policyVersion: consentLog.policyVersion,
      consentTextVersion: consentLog.consentTextVersion,
      source: consentLog.source,
    })
    .from(consentLog)
    .where(eq(consentLog.userId, userId))
    .orderBy(asc(consentLog.capturedAt));

const ALL_DISABLED = [...NOTIFICATION_EVENT_TYPES]
  .sort()
  .map((eventType) => ({ eventType, enabled: false }));

const WITHDRAWAL_ROW = {
  consentType: "email_unsubscribe",
  policyVersion: PRIVACY_POLICY_VERSION,
  consentTextVersion: null,
};

// ── Fixtures ──

const seedUsers = async (): Promise<void> => {
  const now = new Date();
  await db
    .insert(users)
    .values(
      USER_IDS.map((id) => ({
        id,
        name: id,
        email: emailOf(id),
        createdAt: now,
        updatedAt: now,
      })),
    )
    .onConflictDoNothing();
};

const mailingListEventsOf = async (subscriberId: string) =>
  db
    .select({
      eventType: mailingListConsentEvents.eventType,
      source: mailingListConsentEvents.source,
      policyVersion: mailingListConsentEvents.policyVersion,
      consentTextVersion: mailingListConsentEvents.consentTextVersion,
    })
    .from(mailingListConsentEvents)
    .where(eq(mailingListConsentEvents.subscriberId, subscriberId))
    .orderBy(asc(mailingListConsentEvents.createdAt), asc(mailingListConsentEvents.id));

const subscriberStatus = async (subscriberId: string): Promise<{ status: string; unsubscribedAt: Date | null } | undefined> =>
  (
    await db
      .select({ status: mailingListSubscribers.status, unsubscribedAt: mailingListSubscribers.unsubscribedAt })
      .from(mailingListSubscribers)
      .where(eq(mailingListSubscribers.id, subscriberId))
  )[0];

/** An active mailing-list subscriber with a full double-opt-in history. */
const seedActiveSubscriber = async (id: string, email: string, now: Date): Promise<void> => {
  await db.delete(mailingListSubscribers).where(eq(mailingListSubscribers.id, id));
  await db.insert(mailingListSubscribers).values({
    id,
    email,
    name: "Mailing List Person",
    status: "active",
    confirmedAt: now,
    lastConfirmationSentAt: now,
    createdAt: now,
    updatedAt: now,
  });
  // The opt-in history predates any unsubscribe this file performs.
  await db.insert(mailingListConsentEvents).values([
    {
      id: randomUUID(),
      subscriberId: id,
      eventType: "requested",
      policyVersion: PRIVACY_POLICY_VERSION,
      consentTextVersion: "mailing-list-v1",
      source: "web_subscribe",
      createdAt: new Date(now.getTime() - 2_000),
    },
    {
      id: randomUUID(),
      subscriberId: id,
      eventType: "confirmed",
      policyVersion: PRIVACY_POLICY_VERSION,
      consentTextVersion: "mailing-list-v1",
      source: "email_confirm",
      createdAt: new Date(now.getTime() - 1_000),
    },
  ]);
};

const cleanup = async (): Promise<void> => {
  await db.delete(studioInquiries).where(inArray(studioInquiries.id, STUDIO_INQUIRY_IDS));
  await db.delete(mailingListSubscribers).where(inArray(mailingListSubscribers.id, ML_SUBSCRIBER_IDS));
  // Preferences, follows, audit rows and inbox notifications cascade from the users;
  // notify subscriptions cascade from the channel.
  await db.delete(channels).where(eq(channels.id, CHANNEL_ID));
  await db.delete(creatorProfiles).where(eq(creatorProfiles.id, CREATOR_ID));
  await db.delete(users).where(inArray(users.id, USER_IDS));
};

beforeAll(async () => {
  await cleanup();
  await seedUsers();
  await db.insert(creatorProfiles).values({ id: CREATOR_ID, displayName: "Unsubscribe test creator" });
  await db.insert(channels).values({
    id: CHANNEL_ID,
    name: "Unsubscribe test channel",
    srsStreamName: `unsubscribe-test-${randomUUID()}`,
  });
  await db.insert(creatorFollows).values([
    { userId: FOLLOWER_UNSUB_ID, creatorId: CREATOR_ID },
    { userId: FOLLOWER_KEPT_ID, creatorId: CREATOR_ID },
  ]);
  await db.insert(channelNotifySubscriptions).values([
    { userId: SUBSCRIBER_UNSUB_ID, channelId: CHANNEL_ID },
    { userId: SUBSCRIBER_KEPT_ID, channelId: CHANNEL_ID },
  ]);
});

beforeEach(async () => {
  // A previous case may have deleted a user, opted somebody out, or left audit rows.
  await seedUsers();
  await db.delete(notificationPreferences).where(inArray(notificationPreferences.userId, USER_IDS));
  await db.delete(consentLog).where(inArray(consentLog.userId, USER_IDS));
  await db.delete(studioInquiries).where(inArray(studioInquiries.id, STUDIO_INQUIRY_IDS));
  await db.delete(mailingListSubscribers).where(inArray(mailingListSubscribers.id, ML_SUBSCRIBER_IDS));
});

afterAll(cleanup);

// ── Tests ──

describe("POST /api/email/unsubscribe (real DB)", () => {
  it("RFC 8058 one-click: turns off every email event type and appends one withdrawal row", async () => {
    // A partial opt-out beforehand: one event on, the others never had a row.
    await db.insert(notificationPreferences).values([
      { userId: USER_ID, eventType: "go_live", channel: "email", enabled: true },
      { userId: USER_ID, eventType: "new_content", channel: "email", enabled: false },
    ]);
    const token = tokenFor(USER_ID);

    const res = await postOneClick(token);

    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.json()).toStrictEqual({ unsubscribed: true });
    expect(await preferencesOf(USER_ID)).toEqual(ALL_DISABLED);
    expect(await consentRowsOf(USER_ID)).toEqual([
      { ...WITHDRAWAL_ROW, source: "one_click_unsubscribe" },
    ]);
  });

  it("JSON body: the same opt-out, recorded as a web unsubscribe", async () => {
    const res = await postJson(tokenFor(USER_ID));

    expect(res.status).toBe(200);
    expect(await res.json()).toStrictEqual({ unsubscribed: true });
    expect(await preferencesOf(USER_ID)).toEqual(ALL_DISABLED);
    expect(await consentRowsOf(USER_ID)).toEqual([
      { ...WITHDRAWAL_ROW, source: "web_unsubscribe" },
    ]);
  });

  it("is idempotent: a repeated request answers 200 again and leaves the same preferences", async () => {
    const token = tokenFor(USER_ID);
    const first = await postOneClick(token);
    const second = await postJson(token);

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(await second.json()).toStrictEqual({ unsubscribed: true });
    expect(await preferencesOf(USER_ID)).toEqual(ALL_DISABLED);
    // Each accepted request is its own withdrawal event, so the append-only log has both.
    expect((await consentRowsOf(USER_ID)).map((row) => row.source)).toEqual([
      "one_click_unsubscribe",
      "web_unsubscribe",
    ]);
  });

  it("answers 200 for a user who was deleted after the email went out, and writes nothing", async () => {
    const token = tokenFor(DELETED_USER_ID);
    await db.delete(users).where(eq(users.id, DELETED_USER_ID));

    const res = await postJson(token);

    expect(res.status).toBe(200);
    expect(await res.json()).toStrictEqual({ unsubscribed: true });
    expect(await preferencesOf(DELETED_USER_ID)).toEqual([]);
    expect(await consentRowsOf(DELETED_USER_ID)).toEqual([]);
  });

  it("refuses an expired token and leaves the user opted in", async () => {
    const stale = signUnsubscribeToken(USER_ID, config, Date.now() - UNSUBSCRIBE_TOKEN_TTL_MS - 1_000);

    const res = await postOneClick(stale);

    expect(res.status).toBe(400);
    expect(await res.json()).toStrictEqual({
      error: { code: "VALIDATION_ERROR", message: "Invalid or expired unsubscribe link" },
    });
    expect(await preferencesOf(USER_ID)).toEqual([]);
    expect(await consentRowsOf(USER_ID)).toEqual([]);
  });

  it("refuses a token re-pointed at another user, who stays untouched", async () => {
    // The attacker holds a genuine token for themselves and swaps in the victim's user id.
    const genuine = tokenFor(FOLLOWER_KEPT_ID);
    const [payloadSegment, signature] = genuine.split(".") as [string, string];
    const claims = JSON.parse(Buffer.from(payloadSegment, "base64url").toString("utf8")) as Record<string, unknown>;
    const forged = `${Buffer.from(JSON.stringify({ ...claims, uid: USER_ID })).toString("base64url")}.${signature}`;

    const res = await postJson(forged);

    expect(res.status).toBe(400);
    expect(await preferencesOf(USER_ID)).toEqual([]);
    expect(await consentRowsOf(USER_ID)).toEqual([]);
    expect(await preferencesOf(FOLLOWER_KEPT_ID)).toEqual([]);
  });

  it.each([
    ["a body without List-Unsubscribe=One-Click", "List-Unsubscribe=No"],
    ["an empty body, as a mail scanner sends", ""],
  ])("refuses %s even with a valid token in the query string", async (_name, body) => {
    const res = await postOneClick(tokenFor(USER_ID), body);

    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("VALIDATION_ERROR");
    expect(await preferencesOf(USER_ID)).toEqual([]);
    expect(await consentRowsOf(USER_ID)).toEqual([]);
  });

  it("is mounted on the full app and needs no session", async () => {
    const res = await app.request("/api/email/unsubscribe", {
      method: "POST",
      headers: headers({ "Content-Type": "application/json" }),
      body: JSON.stringify({ token: tokenFor(USER_ID) }),
    });

    expect(res.status).toBe(200);
    expect(await res.json()).toStrictEqual({ unsubscribed: true });
    expect(await preferencesOf(USER_ID)).toEqual(ALL_DISABLED);
  });
});

describe("GET /api/email/unsubscribe (real DB)", () => {
  it("forwards a valid token to the confirmation page and changes nothing", async () => {
    const token = tokenFor(USER_ID);

    const res = await get(`?token=${encodeURIComponent(token)}`);

    expect(res.status).toBe(303);
    expect(res.headers.get("Location")).toBe(`${getFrontendBaseUrl()}/unsubscribe?token=${token}`);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await preferencesOf(USER_ID)).toEqual([]);
    expect(await consentRowsOf(USER_ID)).toEqual([]);
  });

  it("forwards to the page without a token rather than reflecting a malformed one", async () => {
    const res = await get("?token=abc.def%0D%0ALocation:%20https://evil.example");

    expect(res.status).toBe(303);
    expect(res.headers.get("Location")).toBe(`${getFrontendBaseUrl()}/unsubscribe`);
    expect(await preferencesOf(USER_ID)).toEqual([]);
    expect(await consentRowsOf(USER_ID)).toEqual([]);
  });
});

describe("unified unsubscribe across both stores (real DB)", () => {
  const now = new Date();

  it("a v: 1 user token also opts out the mailing-list subscriber who shares the address, in one transaction", async () => {
    const email = emailOf(BOTH_STORES_USER_ID);
    await seedActiveSubscriber(ML_BOTH_ID, email.toUpperCase(), now);

    const res = await postOneClick(tokenFor(BOTH_STORES_USER_ID));

    expect(res.status).toBe(200);
    expect(await res.json()).toStrictEqual({ unsubscribed: true });
    // Account store.
    expect(await preferencesOf(BOTH_STORES_USER_ID)).toEqual(ALL_DISABLED);
    expect(await consentRowsOf(BOTH_STORES_USER_ID)).toEqual([
      { ...WITHDRAWAL_ROW, source: "one_click_unsubscribe" },
    ]);
    // Mailing-list store, matched case-insensitively.
    expect(await subscriberStatus(ML_BOTH_ID)).toMatchObject({ status: "unsubscribed" });
    expect((await subscriberStatus(ML_BOTH_ID))!.unsubscribedAt).toBeInstanceOf(Date);
    // The earlier opt-in evidence is preserved and the withdrawal is appended after it.
    expect(await mailingListEventsOf(ML_BOTH_ID)).toEqual([
      { eventType: "requested", source: "web_subscribe", policyVersion: PRIVACY_POLICY_VERSION, consentTextVersion: "mailing-list-v1" },
      { eventType: "confirmed", source: "email_confirm", policyVersion: PRIVACY_POLICY_VERSION, consentTextVersion: "mailing-list-v1" },
      { eventType: "unsubscribed", source: "one_click_unsubscribe", policyVersion: PRIVACY_POLICY_VERSION, consentTextVersion: null },
    ]);
  });

  it("a v: 2 mailing-list token also opts out the account that shares the address, whatever the casing", async () => {
    const email = emailOf(MATCHED_CASE_USER_ID);
    // The subscriber row is stored in upper case and the account in lower, so only a
    // case-insensitive match on the address reaches the account.
    await seedActiveSubscriber(ML_CASE_ID, email.toUpperCase(), now);
    await db.insert(studioInquiries).values([
      {
        id: STUDIO_INQUIRY_ID,
        name: "Studio Person",
        email: email.toLowerCase(),
        preferredContactMethod: "email",
        services: ["recording"],
        newsletterOptIn: true,
        newsletterConsentTextVersion: "studio-newsletter-v1",
        newsletterPolicyVersion: PRIVACY_POLICY_VERSION,
      },
      {
        id: STUDIO_BYSTANDER_INQUIRY_ID,
        name: "Unrelated Studio Person",
        email: `${PREFIX}-studio-bystander@snc-test.invalid`,
        preferredContactMethod: "email",
        services: ["recording"],
        newsletterOptIn: true,
        newsletterConsentTextVersion: "studio-newsletter-v1",
        newsletterPolicyVersion: PRIVACY_POLICY_VERSION,
      },
    ]);
    await db.insert(notificationPreferences).values({ userId: MATCHED_CASE_USER_ID, eventType: "go_live", channel: "email", enabled: true });
    const token = signMailingListUnsubscribeToken(ML_CASE_ID, config);

    const res = await postJson(token);

    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.json()).toStrictEqual({ unsubscribed: true });
    expect(await subscriberStatus(ML_CASE_ID)).toMatchObject({ status: "unsubscribed" });
    expect((await mailingListEventsOf(ML_CASE_ID)).at(-1)).toEqual({
      eventType: "unsubscribed",
      source: "web_unsubscribe",
      policyVersion: PRIVACY_POLICY_VERSION,
      consentTextVersion: null,
    });
    expect(await preferencesOf(MATCHED_CASE_USER_ID)).toEqual(ALL_DISABLED);
    expect(await consentRowsOf(MATCHED_CASE_USER_ID)).toEqual([{ ...WITHDRAWAL_ROW, source: "web_unsubscribe" }]);
    const [[inquiry], [bystanderInquiry]] = await Promise.all([
      db.select().from(studioInquiries).where(eq(studioInquiries.id, STUDIO_INQUIRY_ID)),
      db.select().from(studioInquiries).where(eq(studioInquiries.id, STUDIO_BYSTANDER_INQUIRY_ID)),
    ]);
    expect(inquiry).toMatchObject({
      newsletterOptIn: false,
      newsletterConsentTextVersion: null,
      newsletterPolicyVersion: null,
    });
    expect(bystanderInquiry).toMatchObject({
      newsletterOptIn: true,
      newsletterConsentTextVersion: "studio-newsletter-v1",
      newsletterPolicyVersion: PRIVACY_POLICY_VERSION,
    });
  });

  it("a v: 2 token for a subscriber who was deleted answers 200 and writes nothing, even for a matching account", async () => {
    // The account shares the address a deleted subscriber had; the token can no longer resolve it.
    const token = signMailingListUnsubscribeToken(ML_DELETED_ID, config);
    expect(await subscriberStatus(ML_DELETED_ID)).toBeUndefined();

    const res = await postJson(token);

    expect(res.status).toBe(200);
    expect(await res.json()).toStrictEqual({ unsubscribed: true });
    expect(await preferencesOf(BOTH_STORES_USER_ID)).toEqual([]);
    expect(await consentRowsOf(BOTH_STORES_USER_ID)).toEqual([]);
  });

  it("a repeat unsubscribe is idempotent for both stores: no second mailing-list event", async () => {
    await seedActiveSubscriber(ML_BOTH_ID, emailOf(BOTH_STORES_USER_ID), now);
    await postOneClick(tokenFor(BOTH_STORES_USER_ID));

    const again = await postOneClick(tokenFor(BOTH_STORES_USER_ID));

    expect(again.status).toBe(200);
    expect((await mailingListEventsOf(ML_BOTH_ID)).filter((event) => event.eventType === "unsubscribed")).toHaveLength(1);
    // The account store, by contrast, records each accepted withdrawal.
    expect(await consentRowsOf(BOTH_STORES_USER_ID)).toHaveLength(2);
  });

  it("the same token is honored through the full app mount", async () => {
    await seedActiveSubscriber(ML_CASE_ID, emailOf(MATCHED_CASE_USER_ID), now);

    const res = await app.request("/api/email/unsubscribe", {
      method: "POST",
      headers: headers({ "Content-Type": "application/json" }),
      body: JSON.stringify({ token: signMailingListUnsubscribeToken(ML_CASE_ID, config) }),
    });

    expect(res.status).toBe(200);
    expect(await subscriberStatus(ML_CASE_ID)).toMatchObject({ status: "unsubscribed" });
  });
});

describe("dispatch after an unsubscribe (real DB)", () => {
  /**
   * Both dispatch services in a fresh registry, with the queue swapped for an in-memory
   * stand-in. The preference lookups and the audit rows are real; only the hand-off to a
   * pg-boss worker is captured, so no running API process can pick the jobs up.
   */
  const loadDispatch = async () => {
    vi.resetModules();
    const enqueued: string[] = [];
    const fakeBoss = {
      insert: vi.fn(async (_queue: string, jobs: ReadonlyArray<{ data: { userId: string } }>) => {
        for (const job of jobs) enqueued.push(job.data.userId);
      }),
      send: vi.fn(async (_queue: string, job: { userId: string }) => {
        enqueued.push(job.userId);
      }),
    };
    vi.doMock("../../src/jobs/boss.js", () => ({ getBoss: () => fakeBoss }));

    const [{ dispatchNotification }, { dispatchChannelGoLive }] = await Promise.all([
      import("../../src/services/notification-dispatch.js"),
      import("../../src/services/notify-dispatch.js"),
    ]);
    return { enqueued, dispatchNotification, dispatchChannelGoLive };
  };

  const auditRowsFor = async (userIds: readonly string[]) =>
    db
      .select({ userId: notificationJobs.userId, eventType: notificationJobs.eventType })
      .from(notificationJobs)
      .where(inArray(notificationJobs.userId, [...userIds]))
      .orderBy(asc(notificationJobs.userId));

  it("dispatchNotification enqueues no email for a follower who unsubscribed", async () => {
    expect((await postJson(tokenFor(FOLLOWER_UNSUB_ID))).status).toBe(200);
    const { enqueued, dispatchNotification } = await loadDispatch();

    await dispatchNotification({
      eventType: "go_live",
      creatorId: CREATOR_ID,
      payload: { creatorName: "Unsubscribe test creator", liveUrl: "https://snc.test/live" },
    });
    await dispatchNotification({
      eventType: "new_content",
      creatorId: CREATOR_ID,
      payload: { creatorName: "Unsubscribe test creator", contentTitle: "Song", contentUrl: "https://snc.test/c" },
    });

    // Unsubscribing turns off every event type, so neither dispatch reaches the opted-out follower.
    expect(enqueued).toEqual([FOLLOWER_KEPT_ID, FOLLOWER_KEPT_ID]);
    expect(await auditRowsFor([FOLLOWER_UNSUB_ID, FOLLOWER_KEPT_ID])).toEqual([
      { userId: FOLLOWER_KEPT_ID, eventType: "go_live" },
      { userId: FOLLOWER_KEPT_ID, eventType: "new_content" },
    ]);
  });

  it("dispatchChannelGoLive enqueues no email for a subscriber who unsubscribed", async () => {
    expect((await postOneClick(tokenFor(SUBSCRIBER_UNSUB_ID))).status).toBe(200);
    const { enqueued, dispatchChannelGoLive } = await loadDispatch();

    await dispatchChannelGoLive(CHANNEL_ID);

    expect(enqueued).toEqual([SUBSCRIBER_KEPT_ID]);
    expect(await auditRowsFor([SUBSCRIBER_UNSUB_ID, SUBSCRIBER_KEPT_ID])).toEqual([
      { userId: SUBSCRIBER_KEPT_ID, eventType: "channel_go_live" },
    ]);
  });
});
