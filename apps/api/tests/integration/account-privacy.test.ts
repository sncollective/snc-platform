import { randomUUID } from "node:crypto";

import { hashPassword } from "better-auth/crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import { Hono } from "hono";
import { PgBoss } from "pg-boss";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { config } from "../../src/config.js";
import { auth } from "../../src/auth/auth.js";
import { db } from "../../src/db/connection.js";
import { bookingRequests, services } from "../../src/db/schema/booking.schema.js";
import { calendarEvents, calendarFeedTokens, customEventTypes } from "../../src/db/schema/calendar.schema.js";
import { chatMessages, chatModerationActions, chatRooms } from "../../src/db/schema/chat.schema.js";
import { consentLog } from "../../src/db/schema/consent.schema.js";
import { creatorMembers, creatorProfiles } from "../../src/db/schema/creator.schema.js";
import { eventReminders } from "../../src/db/schema/event-reminder.schema.js";
import { inviteTokens } from "../../src/db/schema/invite.schema.js";
import { contentAssetGrants, contentAssets, contentBlobs } from "../../src/db/schema/library.schema.js";
import { mailingListConsentEvents, mailingListSubscribers } from "../../src/db/schema/mailing-list.schema.js";
import { inboxNotifications } from "../../src/db/schema/notification-inbox.schema.js";
import { channelNotifySubscriptions, creatorFollows, notificationPreferences } from "../../src/db/schema/notification.schema.js";
import { oauthClients, oauthProviderConsents } from "../../src/db/schema/oidc.schema.js";
import { privacyRequests } from "../../src/db/schema/privacy-request.schema.js";
import { projects } from "../../src/db/schema/project.schema.js";
import { studioInquiries } from "../../src/db/schema/studio.schema.js";
import {
  founderContributions,
  founderSupporters,
  subscriptionPlans,
  userSubscriptions,
} from "../../src/db/schema/subscription.schema.js";
import { channels } from "../../src/db/schema/streaming.schema.js";
import {
  accounts,
  sessions,
  twoFactors,
  userRoles,
  users,
  verifications,
} from "../../src/db/schema/user.schema.js";
import { deriveSubjectHash } from "../../src/lib/privacy-subject.js";
import { errorHandler } from "../../src/middleware/error-handler.js";
import { adminPrivacyRequestRoutes } from "../../src/routes/admin-privacy-requests.routes.js";
import { meRoutes } from "../../src/routes/me.routes.js";

const RUN_TAG = `privacy-${randomUUID().slice(0, 8)}`;
const TEST_PASSWORD = "test-password";
const NOW = new Date("2026-12-28T12:00:00.000Z");
const app = new Hono();
app.onError(errorHandler);
app.route("/api/me", meRoutes);
app.route("/api/admin/privacy-requests", adminPrivacyRequestRoutes);

const userIds = new Set<string>();
const subjectEmails = new Set<string>();
const sessionIds = new Map<string, string>();
const subscriberIds = new Set<string>();
const inquiryIds = new Set<string>();
const verificationIds = new Set<string>();
const inviteIds = new Set<string>();
const creatorIds = new Set<string>();
const channelIds = new Set<string>();
const roomIds = new Set<string>();
const serviceIds = new Set<string>();
const planIds = new Set<string>();
const clientIds = new Set<string>();
const assetIds = new Set<string>();
const blobIds = new Set<string>();
let passwordHash = "";
let requestIp = 1;
let existingAdminRows: Array<{ userId: string; createdAt: Date }> = [];
const boss = new PgBoss({ connectionString: config.DATABASE_URL, schema: "pgboss", schedule: false });
const queueNames = new Set<string>();

interface TestUser {
  readonly id: string;
  readonly email: string;
  readonly sessionId: string;
}

const createUser = async (options: {
  readonly verified?: boolean;
  readonly credential?: boolean;
  readonly sessionCreatedAt?: Date;
} = {}): Promise<TestUser> => {
  const id = randomUUID();
  const email = `${RUN_TAG}-${id.slice(0, 8)}@example.test`;
  const sessionId = randomUUID();
  const verified = options.verified ?? true;
  const credential = options.credential ?? true;
  userIds.add(id);
  subjectEmails.add(email);
  sessionIds.set(id, sessionId);
  await db.insert(users).values({
    id,
    name: "Privacy integration user",
    email,
    emailVerified: verified,
    createdAt: NOW,
    updatedAt: NOW,
  });
  if (credential) {
    await db.insert(accounts).values({
      id: randomUUID(),
      userId: id,
      accountId: id,
      providerId: "credential",
      password: passwordHash,
      createdAt: NOW,
      updatedAt: NOW,
    });
  }
  await db.insert(sessions).values({
    id: sessionId,
    userId: id,
    token: `test-session-${id}`,
    expiresAt: new Date(Date.now() + 60 * 60 * 1_000),
    createdAt: options.sessionCreatedAt ?? new Date(),
    updatedAt: options.sessionCreatedAt ?? new Date(),
  });
  return { id, email, sessionId };
};

const testHeaders = (userId: string): Record<string, string> => ({
  "x-test-user-id": userId,
  "X-Real-IP": `192.0.2.${(requestIp++ % 250) + 1}`,
});

const exportRequest = async (userId: string): Promise<Response> => app.request("/api/me/export", {
  headers: testHeaders(userId),
});

const deleteRequest = async (
  userId: string,
  body: Record<string, unknown> = { confirmation: "DELETE", password: TEST_PASSWORD },
): Promise<Response> => app.request("/api/me/delete", {
  method: "POST",
  headers: { ...testHeaders(userId), "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

const withAdminSet = async <T>(adminIds: readonly string[], run: () => Promise<T>): Promise<T> => {
  await db.delete(userRoles).where(eq(userRoles.role, "admin"));
  if (adminIds.length > 0) {
    await db.insert(userRoles).values(adminIds.map((userId) => ({ userId, role: "admin" as const })));
  }
  try {
    return await run();
  } finally {
    await db.delete(userRoles).where(eq(userRoles.role, "admin"));
    if (existingAdminRows.length > 0) {
      await db.insert(userRoles).values(existingAdminRows.map((row) => ({
        userId: row.userId,
        role: "admin" as const,
        createdAt: row.createdAt,
      })));
    }
  }
};

const seedPlan = async (): Promise<string> => {
  const id = `plan-${randomUUID()}`;
  planIds.add(id);
  await db.insert(subscriptionPlans).values({
    id,
    name: "Privacy test plan",
    type: "platform",
    stripePriceId: `price-${id}`,
    price: 500,
    interval: "month",
    createdAt: NOW,
    updatedAt: NOW,
  });
  return id;
};

const seedSubscription = async (userId: string, status: string, cancelAtPeriodEnd: boolean): Promise<void> => {
  const planId = await seedPlan();
  const id = randomUUID();
  await db.insert(userSubscriptions).values({
    id,
    userId,
    planId,
    stripeSubscriptionId: `subscription-${id}`,
    stripeCustomerId: `customer-${id}`,
    status,
    cancelAtPeriodEnd,
    currentPeriodEnd: new Date("2027-01-28T12:00:00.000Z"),
    createdAt: NOW,
    updatedAt: NOW,
  });
};

const seedQueueJob = async (data: Record<string, unknown>, active = false): Promise<string> => {
  const queue = `privacy/${RUN_TAG}-${randomUUID()}`;
  queueNames.add(queue);
  await boss.createQueue(queue);
  const id = await boss.send(queue, data);
  if (!id) throw new Error("Expected a pg-boss job id");
  if (active) await db.execute(sql`UPDATE pgboss.job SET state = 'active' WHERE id = ${id}`);
  return id;
};

beforeAll(async () => {
  await boss.start();
  passwordHash = await hashPassword(TEST_PASSWORD);
  existingAdminRows = await db.select({ userId: userRoles.userId, createdAt: userRoles.createdAt })
    .from(userRoles).where(eq(userRoles.role, "admin"));
});

beforeEach(() => {
  vi.spyOn(auth.api, "getSession").mockImplementation(async (args) => {
    const userId = new Headers(args?.headers).get("x-test-user-id");
    if (!userId || !userIds.has(userId)) return null;
    const [user] = await db.select().from(users).where(eq(users.id, userId));
    const sessionId = sessionIds.get(userId);
    if (!user || !sessionId) return null;
    const [session] = await db.select().from(sessions).where(eq(sessions.id, sessionId));
    if (!session) return null;
    return { user, session } as unknown as Awaited<ReturnType<typeof auth.api.getSession>>;
  });
});

afterAll(async () => {
  vi.restoreAllMocks();
  for (const queue of queueNames) await boss.deleteQueue(queue);
  await boss.stop();
  await db.delete(userRoles).where(eq(userRoles.role, "admin"));
  if (existingAdminRows.length > 0) {
    await db.insert(userRoles).values(existingAdminRows.map((row) => ({
      userId: row.userId,
      role: "admin" as const,
      createdAt: row.createdAt,
    }))).onConflictDoNothing();
  }
  if (subjectEmails.size > 0) {
    await db.delete(privacyRequests).where(inArray(privacyRequests.subjectHash,
      [...subjectEmails].map((email) => deriveSubjectHash(email, config).subjectHash)));
  }
  if (verificationIds.size > 0) await db.delete(verifications).where(inArray(verifications.id, [...verificationIds]));
  if (inviteIds.size > 0) await db.delete(inviteTokens).where(inArray(inviteTokens.id, [...inviteIds]));
  if (subscriberIds.size > 0) await db.delete(mailingListSubscribers).where(inArray(mailingListSubscribers.id, [...subscriberIds]));
  if (inquiryIds.size > 0) await db.delete(studioInquiries).where(inArray(studioInquiries.id, [...inquiryIds]));
  await db.execute(sql`DELETE FROM pgboss.job WHERE data->>'userId' LIKE ${`%${RUN_TAG}%`} OR data->>'email' LIKE ${`%${RUN_TAG}%`}`);
  if (userIds.size > 0) await db.delete(users).where(inArray(users.id, [...userIds]));
  if (assetIds.size > 0) await db.delete(contentAssets).where(inArray(contentAssets.id, [...assetIds]));
  if (blobIds.size > 0) await db.delete(contentBlobs).where(inArray(contentBlobs.sha256, [...blobIds]));
  if (clientIds.size > 0) await db.delete(oauthClients).where(inArray(oauthClients.clientId, [...clientIds]));
  if (roomIds.size > 0) await db.delete(chatRooms).where(inArray(chatRooms.id, [...roomIds]));
  if (channelIds.size > 0) await db.delete(channels).where(inArray(channels.id, [...channelIds]));
  if (creatorIds.size > 0) await db.delete(creatorProfiles).where(inArray(creatorProfiles.id, [...creatorIds]));
  if (serviceIds.size > 0) await db.delete(services).where(inArray(services.id, [...serviceIds]));
  if (planIds.size > 0) await db.delete(subscriptionPlans).where(inArray(subscriptionPlans.id, [...planIds]));
});

describe("account export and erasure refusal paths", () => {
  it("rejects a wrong password, invalid confirmation, and stale passwordless session", async () => {
    const credentialUser = await createUser();
    expect((await deleteRequest(credentialUser.id, { confirmation: "DELETE", password: "wrong-password" })).status).toBe(401);
    expect((await deleteRequest(credentialUser.id, { confirmation: "delete", password: TEST_PASSWORD })).status).toBe(400);

    const staleUser = await createUser({
      credential: false,
      sessionCreatedAt: new Date(Date.now() - 11 * 60 * 1_000),
    });
    const staleResponse = await deleteRequest(staleUser.id, { confirmation: "DELETE" });
    expect(staleResponse.status).toBe(403);
    expect(await staleResponse.json()).toMatchObject({ error: { code: "REAUTH_REQUIRED" } });
  });

  it.each(["active", "past_due", "incomplete"])("refuses a blocking %s subscription", async (status) => {
    const user = await createUser();
    await seedSubscription(user.id, status, false);
    const response = await deleteRequest(user.id);
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { message: expect.stringContaining("Cancel your active recurring subscription") } });
  });

  it("allows an active subscription already set to cancel at period end", async () => {
    const user = await createUser();
    await seedSubscription(user.id, "active", true);
    expect((await deleteRequest(user.id)).status).toBe(200);
    expect(await db.select({ id: users.id }).from(users).where(eq(users.id, user.id))).toEqual([]);
  });

  it("refuses the sole platform admin and the sole owner of an active creator", async () => {
    const admin = await createUser();
    await withAdminSet([admin.id], async () => {
      expect((await deleteRequest(admin.id)).status).toBe(409);
    });
    expect(await db.select({ id: users.id }).from(users).where(eq(users.id, admin.id))).toHaveLength(1);

    const owner = await createUser();
    const creatorId = randomUUID();
    creatorIds.add(creatorId);
    await db.insert(creatorProfiles).values({ id: creatorId, displayName: "Sole owner test", createdAt: NOW, updatedAt: NOW });
    await db.insert(creatorMembers).values({ creatorId, userId: owner.id, role: "owner", createdAt: NOW });
    expect((await deleteRequest(owner.id)).status).toBe(409);
    expect(await db.select({ id: users.id }).from(users).where(eq(users.id, owner.id))).toHaveLength(1);
  });

  it("lets exactly one of two racing admins delete without deadlock", async () => {
    const first = await createUser();
    const second = await createUser();
    await withAdminSet([first.id, second.id], async () => {
      let arrived = 0;
      let release: () => void = () => {};
      const barrier = new Promise<void>((resolve) => { release = resolve; });
      const rendezvous = async (userId: string): Promise<Response> => {
        arrived += 1;
        if (arrived === 2) release();
        await barrier;
        return deleteRequest(userId);
      };
      const responses = await Promise.all([rendezvous(first.id), rendezvous(second.id)]);
      expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
      const remainingAdmins = await db.select({ userId: userRoles.userId }).from(userRoles).where(eq(userRoles.role, "admin"));
      expect(remainingAdmins).toHaveLength(1);
      expect(await db.select({ id: users.id }).from(users).where(inArray(users.id, [first.id, second.id]))).toHaveLength(1);
    });
  });
});

describe("complete account export", () => {
  it("includes every allowlisted category without secrets, staff notes, or silent batch truncation", async () => {
    const user = await createUser();
    const other = await createUser();
    const creatorId = randomUUID();
    const channelId = randomUUID();
    const roomId = randomUUID();
    const serviceId = randomUUID();
    const clientId = `client-${randomUUID()}`;
    creatorIds.add(creatorId);
    channelIds.add(channelId);
    roomIds.add(roomId);
    serviceIds.add(serviceId);
    clientIds.add(clientId);

    await db.insert(creatorProfiles).values({ id: creatorId, displayName: "Export creator", createdAt: NOW, updatedAt: NOW });
    await db.insert(channels).values({
      id: channelId,
      name: "Export channel",
      creatorId,
      ownership: "creator",
      srsStreamName: `export-${channelId}`,
      createdAt: NOW,
      updatedAt: NOW,
    });
    await db.insert(chatRooms).values({ id: roomId, type: "channel", channelId, name: "Export room", createdAt: NOW });
    await Promise.all([
      db.insert(services).values({
        id: serviceId,
        name: "Export service",
        description: "Export service description",
        pricingInfo: "Free",
        createdAt: NOW,
        updatedAt: NOW,
      }),
      db.insert(oauthClients).values({
        id: randomUUID(),
        clientId,
        clientSecret: "test-client-secret",
        redirectUris: ["https://client.example.test/callback"],
        createdAt: NOW,
        updatedAt: NOW,
      }),
      db.insert(accounts).values({
        id: randomUUID(),
        userId: user.id,
        accountId: `google-${user.id}`,
        providerId: "google",
        accessToken: "test-access-secret",
        refreshToken: "test-refresh-secret",
        idToken: "test-id-secret",
        createdAt: NOW,
        updatedAt: NOW,
      }),
      db.insert(twoFactors).values({
        id: randomUUID(),
        userId: user.id,
        secret: "test-totp-secret",
        backupCodes: "test-backup-secret",
      }),
    ]);

    const projectId = randomUUID();
    const eventId = randomUUID();
    await db.insert(projects).values({
      id: projectId,
      name: "Export project",
      slug: `export-${projectId}`,
      description: "Project description",
      creatorId,
      createdBy: user.id,
      createdAt: NOW,
      updatedAt: NOW,
    });
    await db.insert(calendarEvents).values({
      id: eventId,
      title: "Export event",
      description: "Event description",
      startAt: NOW,
      allDay: false,
      eventType: "recording",
      location: "Studio",
      visibility: "internal",
      createdBy: user.id,
      creatorId,
      projectId,
      createdAt: NOW,
      updatedAt: NOW,
    });

    await Promise.all([
      db.insert(userRoles).values({ userId: user.id, role: "stakeholder", createdAt: NOW }),
      db.insert(creatorMembers).values([
        { creatorId, userId: user.id, role: "owner", createdAt: NOW },
        { creatorId, userId: other.id, role: "owner", createdAt: NOW },
      ]),
      db.insert(creatorFollows).values({ userId: user.id, creatorId, createdAt: NOW }),
      db.insert(channelNotifySubscriptions).values({ userId: user.id, channelId, createdAt: NOW }),
      db.insert(notificationPreferences).values({
        userId: user.id,
        eventType: "go_live",
        channel: "email",
        enabled: false,
        updatedAt: NOW,
      }),
      db.insert(consentLog).values({
        id: randomUUID(),
        userId: user.id,
        consentType: "terms",
        policyVersion: "2026-12-28",
        consentTextVersion: "v1",
        source: "signup:test",
        capturedAt: NOW,
      }),
      db.insert(founderSupporters).values({
        userId: user.id,
        founderSince: NOW,
        preferenceOption: "other",
        preferenceOther: "Export preference",
        preferenceUpdatedAt: NOW,
        createdAt: NOW,
        updatedAt: NOW,
      }),
      db.insert(founderContributions).values({
        id: randomUUID(),
        userId: user.id,
        stripeCheckoutSessionId: `checkout-${user.id}`,
        cadence: "one_time",
        amountCents: 1_000,
        currency: "usd",
        status: "completed",
        createdAt: NOW,
        updatedAt: NOW,
      }),
      db.insert(bookingRequests).values({
        id: randomUUID(),
        userId: user.id,
        serviceId,
        preferredDates: ["2027-02-01"],
        notes: "Requester notes",
        status: "approved",
        reviewedBy: other.id,
        reviewNote: "staff-review-secret",
        createdAt: NOW,
        updatedAt: NOW,
      }),
      db.insert(customEventTypes).values({
        id: randomUUID(),
        label: "Export event type",
        slug: `export-event-${user.id}`,
        createdBy: user.id,
        createdAt: NOW,
      }),
      db.insert(calendarFeedTokens).values({
        id: randomUUID(),
        userId: user.id,
        token: "test-calendar-feed-secret",
        createdAt: NOW,
      }),
      db.insert(eventReminders).values({ userId: user.id, eventId, createdAt: NOW }),
      db.insert(inviteTokens).values({
        id: randomUUID(),
        type: "creator_owner",
        email: user.email,
        payload: { displayName: "Invite" },
        tokenHash: "test-invite-hash-secret",
        expiresAt: new Date("2027-01-01T00:00:00.000Z"),
        createdBy: user.id,
        createdAt: NOW,
      }),
      db.insert(chatModerationActions).values({
        id: randomUUID(),
        roomId,
        targetUserId: user.id,
        targetUserName: "Target",
        moderatorUserId: other.id,
        moderatorUserName: "Moderator",
        action: "timeout",
        durationSeconds: 60,
        reason: "Export moderation",
        createdAt: NOW,
      }),
      db.insert(oauthProviderConsents).values({
        id: randomUUID(),
        clientId,
        userId: user.id,
        scopes: ["openid"],
        createdAt: NOW,
        updatedAt: NOW,
      }),
    ]);
    await seedSubscription(user.id, "active", true);

    const subscriberId = randomUUID();
    const inquiryId = randomUUID();
    subscriberIds.add(subscriberId);
    inquiryIds.add(inquiryId);
    await db.insert(mailingListSubscribers).values({
      id: subscriberId,
      email: user.email.toUpperCase(),
      name: "Mailing name",
      status: "pending",
      createdAt: NOW,
      updatedAt: NOW,
    });
    await Promise.all([
      db.insert(mailingListConsentEvents).values({
        id: randomUUID(),
        subscriberId,
        eventType: "requested",
        policyVersion: "2026-12-28",
        consentTextVersion: "v1",
        source: "web_subscribe",
        createdAt: NOW,
      }),
      db.insert(studioInquiries).values({
        id: inquiryId,
        name: "Studio name",
        bandOrProjectName: "Band",
        email: user.email.toUpperCase(),
        phone: "555-0100",
        preferredContactMethod: "email",
        services: ["recording"],
        projectType: "album",
        projectDetails: "Project details",
        availability: "Weekends",
        budgetRange: "under-500",
        newsletterOptIn: false,
        status: "new",
        internalNotes: "staff-internal-secret",
        updatedBy: other.id,
        createdAt: NOW,
        updatedAt: NOW,
      }),
    ]);

    const messageValues = Array.from({ length: 501 }, (_, index) => ({
      id: `message-${String(index).padStart(4, "0")}-${randomUUID()}`,
      roomId,
      userId: user.id,
      userName: "Exporter",
      content: `Message ${index}`,
      createdAt: NOW,
    }));
    const inboxValues = Array.from({ length: 501 }, (_, index) => ({
      id: `inbox-${String(index).padStart(4, "0")}-${randomUUID()}`,
      userId: user.id,
      type: "system" as const,
      title: `Notification ${index}`,
      body: "Notification body",
      actionUrl: "/settings",
      read: false,
      createdAt: NOW,
    }));
    await db.insert(chatMessages).values(messageValues);
    await db.insert(inboxNotifications).values(inboxValues);

    const [firstResponse, secondResponse] = [await exportRequest(user.id), await exportRequest(user.id)];
    expect(firstResponse.status).toBe(200);
    expect(secondResponse.status).toBe(200);
    expect(firstResponse.headers.get("Content-Disposition")).toContain("attachment; filename=\"snc-data-export-");
    expect(firstResponse.headers.get("Cache-Control")).toBe("no-store");
    const body = await firstResponse.json() as Record<string, any>;
    const expectedCategories = [
      "account", "linkedProviders", "sessions", "roles", "creatorMemberships", "creatorFollows",
      "channelNotifySubscriptions", "notificationPreferences", "inboxNotifications", "consentLog",
      "founderSupporter", "founderContributions", "subscriptions", "bookingRequests", "calendarEvents",
      "customEventTypes", "calendarFeedTokens", "eventReminders", "projects", "invitesCreated",
      "chatMessages", "chatModerationActions", "oauthConsents", "mailingList", "studioInquiries",
    ];
    expect(Object.keys(body)).toEqual(expect.arrayContaining(expectedCategories));
    expect(body.schemaVersion).toBe("1.0");
    expect(body.emailKeyedDataOmitted).toBe(false);
    expect(body.emailKeyedDataNotice).toBeNull();
    expect(body.chatMessages).toHaveLength(501);
    expect(body.inboxNotifications).toHaveLength(501);
    expect(body.linkedProviders.map((row: { providerId: string }) => row.providerId).sort()).toEqual(["credential", "google"]);
    expect(body.mailingList.subscribers).toHaveLength(1);
    expect(body.mailingList.consentEvents).toHaveLength(1);
    expect(body.studioInquiries).toHaveLength(1);
    expect(body.projects[0].title).toBe("Export project");
    expect(body.bookingRequests[0]).not.toHaveProperty("reviewedBy");
    expect(body.bookingRequests[0]).not.toHaveProperty("reviewNote");
    expect(body.studioInquiries[0]).not.toHaveProperty("internalNotes");
    expect(body.studioInquiries[0]).not.toHaveProperty("updatedBy");
    expect(body.sessions[0]).not.toHaveProperty("token");
    expect(body.calendarFeedTokens[0]).not.toHaveProperty("token");
    expect(body.invitesCreated[0]).not.toHaveProperty("tokenHash");
    const serialized = JSON.stringify(body);
    for (const secret of [
      "test-access-secret", "test-refresh-secret", "test-id-secret", "test-totp-secret",
      "test-backup-secret", "test-calendar-feed-secret", "test-invite-hash-secret",
      "staff-review-secret", "staff-internal-secret",
    ]) expect(serialized).not.toContain(secret);

    const auditRows = await db.select().from(privacyRequests).where(and(
      eq(privacyRequests.userId, user.id),
      eq(privacyRequests.requestType, "export"),
    ));
    expect(auditRows).toHaveLength(1);
    expect(auditRows[0]?.exportDayUtc).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(auditRows[0]?.completedAt?.getTime()).toBe(auditRows[0]?.updatedAt.getTime());
  });

  it("deduplicates two concurrent same-day exports atomically", async () => {
    const user = await createUser();
    const responses = await Promise.all([exportRequest(user.id), exportRequest(user.id)]);
    expect(responses.map((response) => response.status)).toEqual([200, 200]);
    expect(await db.select({ id: privacyRequests.id }).from(privacyRequests).where(and(
      eq(privacyRequests.userId, user.id),
      eq(privacyRequests.requestType, "export"),
    ))).toHaveLength(1);
  });
});

describe("verified-email isolation and erasure", () => {
  it("omits and preserves every email-keyed foreign row for an unverified account", async () => {
    const user = await createUser({ verified: false });
    const other = await createUser();
    const subscriberId = randomUUID();
    const inquiryId = randomUUID();
    const inviteId = randomUUID();
    const emailVerificationId = randomUUID();
    const userVerificationId = randomUUID();
    subscriberIds.add(subscriberId);
    inquiryIds.add(inquiryId);
    inviteIds.add(inviteId);
    verificationIds.add(emailVerificationId);
    verificationIds.add(userVerificationId);
    await db.insert(mailingListSubscribers).values({
      id: subscriberId,
      email: user.email.toUpperCase(),
      name: "Unverified foreign subscriber",
      status: "pending",
      createdAt: NOW,
      updatedAt: NOW,
    });
    await db.insert(mailingListConsentEvents).values({
      id: randomUUID(),
      subscriberId,
      eventType: "requested",
      policyVersion: "2026-12-28",
      source: "web_subscribe",
      createdAt: NOW,
    });
    await Promise.all([
      db.insert(studioInquiries).values({
        id: inquiryId,
        name: "Unverified foreign inquiry",
        email: user.email.toUpperCase(),
        services: ["recording"],
        createdAt: NOW,
        updatedAt: NOW,
      }),
      db.insert(inviteTokens).values({
        id: inviteId,
        type: "creator_owner",
        email: user.email.toUpperCase(),
        payload: { displayName: "Foreign invite" },
        tokenHash: `test-hash-${inviteId}`,
        expiresAt: new Date("2027-01-01T00:00:00.000Z"),
        createdBy: other.id,
        createdAt: NOW,
      }),
      db.insert(verifications).values([
        {
          id: emailVerificationId,
          identifier: `sign-in-otp-${user.email.toUpperCase()}`,
          value: "foreign-otp-value",
          expiresAt: new Date("2027-01-01T00:00:00.000Z"),
        },
        {
          id: userVerificationId,
          identifier: "account-erasure",
          value: user.id,
          expiresAt: new Date("2027-01-01T00:00:00.000Z"),
        },
      ]),
    ]);
    const emailOnlyJobId = await seedQueueJob({ email: user.email.toUpperCase() });

    const exportResponse = await exportRequest(user.id);
    expect(exportResponse.status).toBe(200);
    const exported = await exportResponse.json() as Record<string, any>;
    expect(exported.emailKeyedDataOmitted).toBe(true);
    expect(exported.emailKeyedDataNotice).toContain("admin@s-nc.org");
    expect(exported.mailingList).toEqual({ subscribers: [], consentEvents: [] });
    expect(exported.studioInquiries).toEqual([]);

    expect((await deleteRequest(user.id)).status).toBe(200);
    expect(await db.select({ id: mailingListSubscribers.id }).from(mailingListSubscribers).where(eq(mailingListSubscribers.id, subscriberId))).toHaveLength(1);
    expect(await db.select({ id: mailingListConsentEvents.id }).from(mailingListConsentEvents).where(eq(mailingListConsentEvents.subscriberId, subscriberId))).toHaveLength(1);
    expect(await db.select({ id: studioInquiries.id }).from(studioInquiries).where(eq(studioInquiries.id, inquiryId))).toHaveLength(1);
    expect(await db.select({ id: inviteTokens.id }).from(inviteTokens).where(eq(inviteTokens.id, inviteId))).toHaveLength(1);
    expect(await db.select({ id: verifications.id }).from(verifications).where(eq(verifications.id, emailVerificationId))).toHaveLength(1);
    expect(await db.select({ id: verifications.id }).from(verifications).where(eq(verifications.id, userVerificationId))).toEqual([]);
    const remainingJob = await db.execute<{ id: string }>(sql`SELECT id FROM pgboss.job WHERE id = ${emailOnlyJobId}`);
    expect(remainingJob).toHaveLength(1);
  });

  it("erases grants, verified-email records, OTPs, and non-active jobs while preserving the anonymized ledger and audit hash", async () => {
    const user = await createUser();
    const other = await createUser();
    const creatorId = randomUUID();
    const assetId = randomUUID();
    const blobId = `blob-${randomUUID()}`;
    const subscriberId = randomUUID();
    const inquiryId = randomUUID();
    const inviteId = randomUUID();
    const otpId = randomUUID();
    const contributionId = randomUUID();
    creatorIds.add(creatorId);
    assetIds.add(assetId);
    blobIds.add(blobId);
    subscriberIds.add(subscriberId);
    inquiryIds.add(inquiryId);
    inviteIds.add(inviteId);
    await db.insert(creatorProfiles).values({ id: creatorId, displayName: "Grantee", createdAt: NOW, updatedAt: NOW });
    await db.insert(contentBlobs).values({
      sha256: blobId,
      storageKey: `test/${blobId}`,
      mimeType: "image/png",
      size: 100,
      createdAt: NOW,
    });
    await db.insert(contentAssets).values({ id: assetId, blobSha256: blobId, creatorId, sharing: "requestable", createdAt: NOW });
    await db.insert(contentAssetGrants).values({ assetId, granteeCreatorId: creatorId, grantedByUserId: user.id, grantedAt: NOW });
    await db.insert(founderContributions).values({
      id: contributionId,
      userId: user.id,
      stripeCheckoutSessionId: `checkout-${contributionId}`,
      cadence: "one_time",
      amountCents: 1_000,
      currency: "usd",
      status: "completed",
      createdAt: NOW,
      updatedAt: NOW,
    });
    await db.insert(mailingListSubscribers).values({
      id: subscriberId,
      email: user.email.toUpperCase(),
      name: "Verified subscriber",
      status: "pending",
      createdAt: NOW,
      updatedAt: NOW,
    });
    await Promise.all([
      db.insert(mailingListConsentEvents).values({
        id: randomUUID(),
        subscriberId,
        eventType: "requested",
        policyVersion: "2026-12-28",
        source: "web_subscribe",
        createdAt: NOW,
      }),
      db.insert(studioInquiries).values({
        id: inquiryId,
        name: "Verified inquiry",
        email: user.email.toUpperCase(),
        services: ["recording"],
        createdAt: NOW,
        updatedAt: NOW,
      }),
      db.insert(inviteTokens).values({
        id: inviteId,
        type: "creator_owner",
        email: user.email.toUpperCase(),
        payload: { displayName: "Invite" },
        tokenHash: `test-hash-${inviteId}`,
        expiresAt: new Date("2027-01-01T00:00:00.000Z"),
        createdBy: other.id,
        createdAt: NOW,
      }),
      db.insert(verifications).values({
        id: otpId,
        identifier: `sign-in-otp-${user.email.toUpperCase()}`,
        value: "otp-value",
        expiresAt: new Date("2027-01-01T00:00:00.000Z"),
      }),
    ]);
    const nonActiveJobId = await seedQueueJob({ userId: user.id });
    const emailJobId = await seedQueueJob({ email: user.email.toUpperCase() });
    const activeJobId = await seedQueueJob({ userId: user.id }, true);

    const response = await deleteRequest(user.id);
    expect(response.status).toBe(200);
    expect(response.headers.getSetCookie().every((cookie) => cookie.includes("Max-Age=0"))).toBe(true);
    expect(await db.select({ id: contentAssetGrants.assetId }).from(contentAssetGrants).where(eq(contentAssetGrants.grantedByUserId, user.id))).toEqual([]);
    expect(await db.select({ id: mailingListSubscribers.id }).from(mailingListSubscribers).where(eq(mailingListSubscribers.id, subscriberId))).toEqual([]);
    expect(await db.select({ id: mailingListConsentEvents.id }).from(mailingListConsentEvents).where(eq(mailingListConsentEvents.subscriberId, subscriberId))).toEqual([]);
    expect(await db.select({ id: studioInquiries.id }).from(studioInquiries).where(eq(studioInquiries.id, inquiryId))).toEqual([]);
    expect(await db.select({ id: inviteTokens.id }).from(inviteTokens).where(eq(inviteTokens.id, inviteId))).toEqual([]);
    expect(await db.select({ id: verifications.id }).from(verifications).where(eq(verifications.id, otpId))).toEqual([]);
    expect(await db.select({ userId: founderContributions.userId }).from(founderContributions).where(eq(founderContributions.id, contributionId))).toEqual([{ userId: null }]);
    const jobs = await db.execute<{ id: string; state: string }>(sql`SELECT id, state FROM pgboss.job WHERE id IN (${nonActiveJobId}, ${emailJobId}, ${activeJobId})`);
    expect(jobs).toEqual([{ id: activeJobId, state: "active" }]);

    const deletionLogs = await db.select().from(privacyRequests).where(and(
      eq(privacyRequests.subjectHash, deriveSubjectHash(user.email, config).subjectHash),
      eq(privacyRequests.requestType, "deletion"),
    ));
    expect(deletionLogs).toHaveLength(1);
    expect(deletionLogs[0]).toMatchObject({
      userId: null,
      hashVersion: 1,
      source: "self_service",
      status: "completed",
      exportDayUtc: null,
    });
    expect(deletionLogs[0]?.subjectHash).not.toContain(user.email);
  });
});

describe("admin privacy request and appeal log", () => {
  it("enforces authentication and the admin role", async () => {
    const member = await createUser();
    const body = JSON.stringify({ subjectEmail: `${RUN_TAG}-auth@example.test`, requestType: "access" });
    const unauthenticated = await app.request("/api/admin/privacy-requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
    });
    expect(unauthenticated.status).toBe(401);
    const forbidden = await app.request("/api/admin/privacy-requests", {
      method: "POST",
      headers: { ...testHeaders(member.id), "Content-Type": "application/json" },
      body,
    });
    expect(forbidden.status).toBe(403);
  });

  it("creates pseudonymous requests, paginates and filters them, and enforces appeal transitions and deadlines", async () => {
    const admin = await createUser();
    await withAdminSet([admin.id], async () => {
      const create = async (requestType: string, jurisdiction: string): Promise<Record<string, any>> => {
        const subjectEmail = `${RUN_TAG}-${randomUUID()}@example.test`;
        subjectEmails.add(subjectEmail);
        const response = await app.request("/api/admin/privacy-requests", {
          method: "POST",
          headers: { ...testHeaders(admin.id), "Content-Type": "application/json" },
          body: JSON.stringify({ subjectEmail, requestType, jurisdiction }),
        });
        expect(response.status).toBe(200);
        const body = await response.json() as { request: Record<string, any> };
        expect(body.request.subjectHash).toMatch(/^[a-f0-9]{64}$/);
        expect(JSON.stringify(body)).not.toContain(subjectEmail);
        return body.request;
      };
      const patch = async (id: string, status: string): Promise<Response> => app.request(`/api/admin/privacy-requests/${id}`, {
        method: "PATCH",
        headers: { ...testHeaders(admin.id), "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });

      const first = await create("access", "co_cpa");
      expect(new Date(first.dueAt).getTime() - new Date(first.receivedAt).getTime()).toBe(45 * 24 * 60 * 60 * 1_000);
      const second = await create("correction", "eu_uk_gdpr");
      expect(new Date(second.dueAt).getTime() - new Date(second.receivedAt).getTime()).toBe(30 * 24 * 60 * 60 * 1_000);

      expect((await patch(first.id, "appealed")).status).toBe(409);
      expect((await patch(first.id, "completed")).status).toBe(200);
      const appealedResponse = await patch(first.id, "appealed");
      expect(appealedResponse.status).toBe(200);
      const appealed = (await appealedResponse.json() as { request: Record<string, any> }).request;
      expect(new Date(appealed.appealDueAt).getTime() - new Date(appealed.appealedAt).getTime()).toBe(45 * 24 * 60 * 60 * 1_000);
      const resolvedResponse = await patch(first.id, "appeal_resolved");
      expect(resolvedResponse.status).toBe(200);
      expect((await resolvedResponse.json() as { request: Record<string, any> }).request.appealResolvedAt).not.toBeNull();
      expect((await patch(first.id, "received")).status).toBe(409);

      const filtered = await app.request("/api/admin/privacy-requests?status=appeal_resolved&requestType=access&limit=1", {
        headers: testHeaders(admin.id),
      });
      expect(filtered.status).toBe(200);
      const filteredBody = await filtered.json() as { items: Array<{ id: string }>; nextCursor: string | null };
      expect(filteredBody.items.map((row) => row.id)).toEqual([first.id]);
      expect(filteredBody.nextCursor).toBeNull();

      const page = await app.request("/api/admin/privacy-requests?limit=1", { headers: testHeaders(admin.id) });
      const pageBody = await page.json() as { items: Array<{ id: string }>; nextCursor: string | null };
      expect(pageBody.items).toHaveLength(1);
      expect(pageBody.nextCursor).not.toBeNull();
      const nextPage = await app.request(`/api/admin/privacy-requests?limit=1&cursor=${encodeURIComponent(pageBody.nextCursor ?? "")}`, {
        headers: testHeaders(admin.id),
      });
      expect(nextPage.status).toBe(200);
      const nextBody = await nextPage.json() as { items: Array<{ id: string }> };
      expect(nextBody.items).toHaveLength(1);
      expect(nextBody.items[0]?.id).not.toBe(pageBody.items[0]?.id);
      expect(new Set([first.id, second.id]).size).toBe(2);
    });
  });
});
