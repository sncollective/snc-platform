import { randomUUID } from "node:crypto";

import { hashPassword } from "better-auth/crypto";
import { and, eq, inArray } from "drizzle-orm";
import { Hono } from "hono";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { CreateDmcaNotice, ListDmcaNoticesResponse, Result } from "@snc/shared";

import { auth } from "../../src/auth/auth.js";
import { config } from "../../src/config.js";
import { db } from "../../src/db/connection.js";
import { content } from "../../src/db/schema/content.schema.js";
import { creatorMembers, creatorProfiles } from "../../src/db/schema/creator.schema.js";
import { dmcaNotices, dmcaStrikes } from "../../src/db/schema/dmca.schema.js";
import { channelContent } from "../../src/db/schema/playout-queue.schema.js";
import { privacyRequests } from "../../src/db/schema/privacy-request.schema.js";
import { channels } from "../../src/db/schema/streaming.schema.js";
import { accounts, sessions, userRoles, users } from "../../src/db/schema/user.schema.js";
import { deriveSubjectHash } from "../../src/lib/privacy-subject.js";
import { errorHandler } from "../../src/middleware/error-handler.js";
import { contentMediaRoutes } from "../../src/routes/content-media.routes.js";
import { contentRoutes } from "../../src/routes/content.routes.js";
import { adminDmcaRoutes } from "../../src/routes/admin-dmca.routes.js";
import { adminRoutes } from "../../src/routes/admin.routes.js";
import { legalRoutes } from "../../src/routes/legal.routes.js";
import { meRoutes } from "../../src/routes/me.routes.js";
import {
  closeDmcaNotice,
  createDmcaNotice,
  executeDmcaTakedown,
  listDmcaNotices,
  listDmcaStrikes,
  recordDmcaCounterNotice,
  recordDmcaLitigationHold,
  recordDmcaNotifications,
  restoreDmcaNotice,
  retractDmcaStrike,
} from "../../src/services/dmca.js";
import { storage } from "../../src/storage/index.js";

const RUN_TAG = `dmca-${randomUUID().slice(0, 8)}`;
const TEST_PASSWORD = "dmca-test-password";
const PUBLISHED_AT = new Date("2025-12-15T18:00:00.000Z");
const TAKEDOWN_AT = new Date("2026-01-02T15:00:00.000Z");
const COUNTER_RECEIVED_AT = new Date("2026-01-06T03:00:00.000Z");
const PUT_BACK_EARLIEST = new Date("2026-01-21T03:00:00.000Z");
const app = new Hono();
app.onError(errorHandler);
app.route("/api/content", contentRoutes);
app.route("/api/content", contentMediaRoutes);
app.route("/api/me", meRoutes);
app.route("/api/admin/dmca", adminDmcaRoutes);
app.route("/api/admin", adminRoutes);
app.route("/api/legal", legalRoutes);

const userIds = new Set<string>();
const creatorIds = new Set<string>();
const contentIds = new Set<string>();
const noticeIds = new Set<string>();
const channelIds = new Set<string>();
const storageKeys = new Set<string>();
const subjectEmails = new Set<string>();
const sessionIds = new Map<string, string>();
let actorId = "";
let passwordHash = "";

interface TestUser {
  readonly id: string;
  readonly email: string;
  readonly sessionId: string;
}

const unwrap = <T, E>(result: Result<T, E>): T => {
  if (!result.ok) throw result.error;
  return result.value;
};

const createUser = async (credential = false, role?: "admin" | "stakeholder"): Promise<TestUser> => {
  const id = randomUUID();
  const email = `${RUN_TAG}-${id.slice(0, 8)}@example.test`;
  const sessionId = randomUUID();
  const now = new Date();
  userIds.add(id);
  subjectEmails.add(email);
  sessionIds.set(id, sessionId);
  await db.insert(users).values({
    id,
    name: "DMCA integration user",
    email,
    emailVerified: true,
    createdAt: now,
    updatedAt: now,
  });
  await db.insert(sessions).values({
    id: sessionId,
    userId: id,
    token: `test-session-${id}`,
    expiresAt: new Date(Date.now() + 3_600_000),
    createdAt: now,
    updatedAt: now,
  });
  if (credential) {
    await db.insert(accounts).values({
      id: randomUUID(),
      userId: id,
      accountId: id,
      providerId: "credential",
      password: passwordHash,
      createdAt: now,
      updatedAt: now,
    });
  }
  if (role) {
    await db.insert(userRoles).values({ userId: id, role });
  }
  return { id, email, sessionId };
};

const headers = (userId?: string): Record<string, string> => ({
  ...(userId ? { "x-test-user-id": userId } : {}),
  "X-Real-IP": "192.0.2.44",
});

const seedContent = async (options: {
  readonly published?: boolean;
  readonly mediaKey?: string | null;
  readonly thumbnailKey?: string | null;
  readonly withOwner?: boolean;
  readonly creatorId?: string;
} = {}) => {
  const owner = options.withOwner === false ? null : await createUser();
  const creatorId = options.creatorId ?? randomUUID();
  const contentId = randomUUID();
  if (!options.creatorId) {
    creatorIds.add(creatorId);
    await db.insert(creatorProfiles).values({
      id: creatorId,
      displayName: "DMCA integration creator",
      createdAt: PUBLISHED_AT,
      updatedAt: PUBLISHED_AT,
    });
  }
  if (owner) {
    await db.insert(creatorMembers).values({
      creatorId,
      userId: owner.id,
      role: "owner",
      createdAt: PUBLISHED_AT,
    });
  }
  contentIds.add(contentId);
  const publishedAt = options.published === false ? null : PUBLISHED_AT;
  await db.insert(content).values({
    id: contentId,
    creatorId,
    type: options.mediaKey ? "video" : "written",
    title: "DMCA integration content",
    body: options.mediaKey ? null : "Protected text",
    mediaKey: options.mediaKey ?? null,
    thumbnailKey: options.thumbnailKey ?? null,
    processingStatus: options.mediaKey ? "ready" : null,
    publishedAt,
    createdAt: PUBLISHED_AT,
    updatedAt: PUBLISHED_AT,
  });
  return { creatorId, contentId, owner, publishedAt };
};

const createNotice = async (input: Partial<CreateDmcaNotice> = {}) => {
  const response = unwrap(await createDmcaNotice({
    reportedUrl: "https://s-nc.test/content/protected",
    workDescription: "Integration protected work",
    claimantName: "Integration Claimant",
    claimantEmail: `${RUN_TAG}-claimant@example.test`,
    ...input,
  }, actorId));
  noticeIds.add(response.notice.id);
  return response.notice;
};

const readContent = async (id: string) => {
  const [row] = await db.select().from(content).where(eq(content.id, id));
  return row;
};

const readNotice = async (id: string) => {
  const [row] = await db.select().from(dmcaNotices).where(eq(dmcaNotices.id, id));
  return row;
};

const readStrikes = async (noticeId: string) =>
  db.select().from(dmcaStrikes).where(eq(dmcaStrikes.noticeId, noticeId));

const startTogether = () => {
  let arrivals = 0;
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => { release = resolve; });
  return async <T>(operation: () => Promise<T>): Promise<T> => {
    arrivals += 1;
    if (arrivals === 2) release();
    await gate;
    return operation();
  };
};

beforeAll(async () => {
  passwordHash = await hashPassword(TEST_PASSWORD);
  actorId = (await createUser()).id;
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
  if (noticeIds.size > 0) await db.delete(dmcaNotices).where(inArray(dmcaNotices.id, [...noticeIds]));
  if (channelIds.size > 0) await db.delete(channels).where(inArray(channels.id, [...channelIds]));
  if (contentIds.size > 0) await db.delete(content).where(inArray(content.id, [...contentIds]));
  if (creatorIds.size > 0) await db.delete(creatorProfiles).where(inArray(creatorProfiles.id, [...creatorIds]));
  if (subjectEmails.size > 0) {
    await db.delete(privacyRequests).where(inArray(privacyRequests.subjectHash,
      [...subjectEmails].map((email) => deriveSubjectHash(email, config).subjectHash)));
  }
  if (userIds.size > 0) await db.delete(users).where(inArray(users.id, [...userIds]));
  for (const key of storageKeys) await storage.delete(key);
});

describe("DMCA HTTP authorization and public legal configuration", () => {
  it("enforces admin-only notice and strike routes with database sessions and roles", async () => {
    const member = await createUser();
    const stakeholder = await createUser(false, "stakeholder");
    const admin = await createUser(false, "admin");
    const paths = ["/api/admin/dmca/notices", "/api/admin/dmca/strikes"];

    for (const path of paths) {
      expect((await app.request(path)).status).toBe(401);
      expect((await app.request(path, { headers: headers(member.id) })).status).toBe(403);
      expect((await app.request(path, { headers: headers(stakeholder.id) })).status).toBe(403);

      const response = await app.request(`${path}?limit=1`, { headers: headers(admin.id) });
      expect(response.status).toBe(200);
      expect(response.headers.get("Cache-Control")).toBe("no-store");
    }

    const createResponse = await app.request(paths[0]!, {
      method: "POST",
      headers: { ...headers(admin.id), "Content-Type": "application/json" },
      body: JSON.stringify({
        reportedUrl: "https://s-nc.test/content/http-created",
        workDescription: "HTTP-created integration work",
        claimantName: "HTTP Integration Claimant",
        claimantEmail: `${RUN_TAG}-http-claimant@example.test`,
      }),
    });
    expect(createResponse.status).toBe(200);
    expect(createResponse.headers.get("Cache-Control")).toBe("no-store");
    const created = await createResponse.json() as { notice: { id: string } };
    noticeIds.add(created.notice.id);

    const fetchResponse = await app.request(`${paths[0]!}/${created.notice.id}`, { headers: headers(admin.id) });
    expect(fetchResponse.status).toBe(200);
    expect(fetchResponse.headers.get("Cache-Control")).toBe("no-store");
    expect(await fetchResponse.json()).toMatchObject({ notice: { id: created.notice.id } });
  });

  it("serves the designated-agent policy without authentication", async () => {
    const response = await app.request("/api/legal/dmca");

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=300");
  });
});

describe("DMCA lifecycle and reversible content disablement", () => {
  it("runs notice, takedown, notifications, counter-notice, guarded restore, and strike retraction", async () => {
    const mediaKey = `tus/${RUN_TAG}/lifecycle.mp4`;
    storageKeys.add(mediaKey);
    const fixture = await seedContent({ mediaKey });
    const media = new TextEncoder().encode("preserved media");
    expect((await storage.upload(mediaKey, new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(media);
        controller.close();
      },
    }))).ok).toBe(true);
    const channelId = randomUUID();
    channelIds.add(channelId);
    await db.insert(channels).values({
      id: channelId,
      name: "DMCA test channel",
      creatorId: fixture.creatorId,
      ownership: "creator",
      srsStreamName: `${RUN_TAG}-${channelId}`,
      createdAt: PUBLISHED_AT,
      updatedAt: PUBLISHED_AT,
    });
    await db.insert(channelContent).values({
      id: randomUUID(),
      channelId,
      contentId: fixture.contentId,
      createdAt: PUBLISHED_AT,
    });

    const notice = await createNotice({ contentId: fixture.contentId });
    expect(notice.targetCreatorId).toBe(fixture.creatorId);
    expect(notice.targetUserId).toBe(fixture.owner?.id);
    expect(notice.targetSubjectHash).toBe(deriveSubjectHash(fixture.owner!.email, config).subjectHash);
    expect(notice.targetSubjectHashVersion).toBe(1);

    const takedown = unwrap(await executeDmcaTakedown(notice.id, { issueStrike: true }, actorId, TAKEDOWN_AT));
    expect(takedown.strike?.status).toBe("active");
    expect(takedown.notice.previousPublishedAt).toBe(PUBLISHED_AT.toISOString());
    expect(takedown.sharedAssetContentIds).toEqual([]);
    expect((await app.request(`/api/content/${fixture.contentId}`)).status).toBe(404);
    expect((await app.request(`/api/content/${fixture.contentId}/media`)).status).toBe(404);
    expect((await app.request(`/api/content/${fixture.contentId}/publish`, {
      method: "POST",
      headers: headers(fixture.owner?.id),
    })).status).toBe(404);
    expect(await db.select().from(channelContent).where(eq(channelContent.contentId, fixture.contentId))).toEqual([]);
    expect((await storage.head(mediaKey)).ok).toBe(true);
    expect(await readContent(fixture.contentId)).toMatchObject({
      deletedAt: TAKEDOWN_AT,
      dmcaDisabledAt: TAKEDOWN_AT,
      publishedAt: null,
      mediaKey,
    });

    unwrap(await recordDmcaNotifications(notice.id, {
      subjectNotifiedAt: new Date("2026-01-03T15:00:00.000Z"),
    }, actorId));
    const counter = unwrap(await recordDmcaCounterNotice(notice.id, {
      receivedAt: COUNTER_RECEIVED_AT,
      counterNoticeReference: "counter-001",
    }, actorId));
    expect(counter.notice.putBackEarliestAt).toBe(PUT_BACK_EARLIEST.toISOString());
    expect(counter.notice.putBackLatestAt).toBe("2026-01-27T03:00:00.000Z");
    unwrap(await recordDmcaNotifications(notice.id, {
      claimantForwardedAt: new Date("2026-01-07T03:00:00.000Z"),
    }, actorId));

    const overdue = unwrap(await listDmcaNotices({
      limit: 20,
      sort: "put_back_due",
      overduePutBack: true,
    }, new Date("2026-01-28T00:00:00.000Z")));
    expect(overdue.items.map((item) => item.id)).toContain(notice.id);
    expect(overdue.items.find((item) => item.id === notice.id)?.overduePutBack).toBe(true);

    const close = await closeDmcaNotice(notice.id, {}, actorId);
    expect(close.ok).toBe(false);
    if (!close.ok) expect(close.error).toMatchObject({ statusCode: 409, code: "INVALID_STATE_TRANSITION" });
    const early = await restoreDmcaNotice(notice.id, { restoreBasis: "no_action_filed" }, actorId,
      new Date(PUT_BACK_EARLIEST.getTime() - 1));
    expect(early.ok).toBe(false);
    if (!early.ok) expect(early.error).toMatchObject({ statusCode: 409, code: "DMCA_PUT_BACK_WINDOW_NOT_ELAPSED" });

    const restored = unwrap(await restoreDmcaNotice(notice.id, { restoreBasis: "no_action_filed" }, actorId, PUT_BACK_EARLIEST));
    expect(restored).toMatchObject({
      strikeRetracted: true,
      contentRestored: true,
      contentRestoreReason: null,
      claimantForwardUnrecorded: false,
    });
    expect(await readContent(fixture.contentId)).toMatchObject({
      deletedAt: null,
      dmcaDisabledAt: null,
      publishedAt: PUBLISHED_AT,
    });
    expect((await readStrikes(notice.id))[0]?.status).toBe("retracted");
    expect((await app.request(`/api/content/${fixture.contentId}`)).status).toBe(200);
  });

  it("restores a draft without inventing a publication timestamp and flags unrecorded forwarding", async () => {
    const fixture = await seedContent({ published: false });
    const notice = await createNotice({ contentId: fixture.contentId });
    unwrap(await executeDmcaTakedown(notice.id, { issueStrike: true }, actorId, TAKEDOWN_AT));
    unwrap(await recordDmcaCounterNotice(notice.id, { receivedAt: COUNTER_RECEIVED_AT }, actorId));

    const restored = unwrap(await restoreDmcaNotice(notice.id, { restoreBasis: "no_action_filed" }, actorId, PUT_BACK_EARLIEST));

    expect(restored.claimantForwardUnrecorded).toBe(true);
    expect(restored.contentRestored).toBe(true);
    expect((await readContent(fixture.contentId))?.publishedAt).toBeNull();
  });

  it("resolves litigation hold through court_resolved restoration", async () => {
    const fixture = await seedContent();
    const notice = await createNotice({ contentId: fixture.contentId });
    unwrap(await executeDmcaTakedown(notice.id, { issueStrike: true }, actorId, TAKEDOWN_AT));
    unwrap(await recordDmcaCounterNotice(notice.id, { receivedAt: COUNTER_RECEIVED_AT }, actorId));
    unwrap(await recordDmcaLitigationHold(notice.id, { litigationReference: "1:26-cv-00001" }, actorId));

    const restored = unwrap(await restoreDmcaNotice(notice.id, { restoreBasis: "court_resolved" }, actorId));

    expect(restored.contentRestored).toBe(true);
    expect(restored.notice.restoreBasis).toBe("court_resolved");
  });

  it("keeps content disabled and the strike active after permanent post-takedown closure", async () => {
    const fixture = await seedContent();
    const notice = await createNotice({ contentId: fixture.contentId });
    unwrap(await executeDmcaTakedown(notice.id, { issueStrike: true }, actorId, TAKEDOWN_AT));

    const closed = unwrap(await closeDmcaNotice(notice.id, { resolutionNotes: "Permanent closure" }, actorId));

    expect(closed.notice.status).toBe("closed");
    expect((await readContent(fixture.contentId))?.dmcaDisabledAt).toEqual(TAKEDOWN_AT);
    expect((await readStrikes(notice.id))[0]?.status).toBe("active");
  });

  it("handles a creator self-delete before takedown and never restores that content", async () => {
    const fixture = await seedContent();
    const notice = await createNotice({ contentId: fixture.contentId });
    expect((await app.request(`/api/content/${fixture.contentId}`, {
      method: "DELETE",
      headers: headers(fixture.owner?.id),
    })).status).toBe(204);

    const takedown = unwrap(await executeDmcaTakedown(notice.id, { issueStrike: true }, actorId, TAKEDOWN_AT));
    expect(takedown.alreadyRemovedByCreator).toBe(true);
    expect(takedown.notice.previousPublishedAt).toBeNull();
    expect(takedown.strike?.status).toBe("active");
    expect((await readContent(fixture.contentId))?.dmcaDisabledAt).toBeNull();
    unwrap(await recordDmcaCounterNotice(notice.id, { receivedAt: COUNTER_RECEIVED_AT }, actorId));

    const restored = unwrap(await restoreDmcaNotice(notice.id, { restoreBasis: "claimant_withdrawn" }, actorId));
    expect(restored).toMatchObject({
      strikeRetracted: true,
      contentRestored: false,
      contentRestoreReason: "already_removed_by_creator",
    });
  });

  it("reports shared library siblings without disabling them", async () => {
    const sharedKey = `library/ab/${"a".repeat(64)}.jpg`;
    const first = await seedContent({ mediaKey: sharedKey });
    const second = await seedContent({ mediaKey: sharedKey });
    const notice = await createNotice({ contentId: first.contentId });

    const takedown = unwrap(await executeDmcaTakedown(notice.id, { issueStrike: true }, actorId, TAKEDOWN_AT));

    expect(takedown.sharedAssetContentIds).toEqual([second.contentId]);
    expect((await readContent(second.contentId))?.deletedAt).toBeNull();
    expect((await readContent(second.contentId))?.dmcaDisabledAt).toBeNull();
  });

  it("skips missing content cleanly on takedown and restore while retaining target strikes", async () => {
    const fixture = await seedContent();
    const notice = await createNotice({ contentId: fixture.contentId });
    await db.delete(content).where(eq(content.id, fixture.contentId));

    const takedown = unwrap(await executeDmcaTakedown(notice.id, { issueStrike: true }, actorId, TAKEDOWN_AT));
    expect(takedown).toMatchObject({
      alreadyRemovedByCreator: false,
      sharedAssetContentIds: [],
    });
    expect(takedown.notice).toMatchObject({
      status: "takedown_executed",
      contentId: null,
      previousPublishedAt: null,
      alreadyRemovedByCreator: false,
    });
    expect(takedown.strike?.status).toBe("active");

    const restored = unwrap(await restoreDmcaNotice(notice.id, { restoreBasis: "claimant_withdrawn" }, actorId));
    expect(restored).toMatchObject({
      contentRestored: false,
      contentRestoreReason: "no_content_linked",
      strikeRetracted: true,
    });
  });
});

describe("DMCA notice ordering and overdue filtering", () => {
  it("pages put-back deadlines with nulls last and preserves non-overdue non-counter notices", async () => {
    const fixture = await seedContent({ withOwner: false, published: false });
    const earlier = await createNotice({ targetCreatorId: fixture.creatorId });
    const later = await createNotice({ targetCreatorId: fixture.creatorId });
    const received = await createNotice({ targetCreatorId: fixture.creatorId });
    const takedown = await createNotice({ targetCreatorId: fixture.creatorId });

    for (const notice of [earlier, later]) {
      unwrap(await executeDmcaTakedown(notice.id, { issueStrike: false }, actorId, TAKEDOWN_AT));
      unwrap(await recordDmcaCounterNotice(notice.id, { receivedAt: COUNTER_RECEIVED_AT }, actorId));
    }
    unwrap(await executeDmcaTakedown(takedown.id, { issueStrike: false }, actorId, TAKEDOWN_AT));
    await db.update(dmcaNotices).set({
      putBackEarliestAt: new Date("2026-01-15T03:00:00.000Z"),
      putBackLatestAt: new Date("2026-01-20T03:00:00.000Z"),
    }).where(eq(dmcaNotices.id, earlier.id));
    await db.update(dmcaNotices).set({
      putBackEarliestAt: new Date("2026-01-22T03:00:00.000Z"),
      putBackLatestAt: new Date("2026-01-25T03:00:00.000Z"),
    }).where(eq(dmcaNotices.id, later.id));

    const nullDeadlineIds = [received.id, takedown.id].sort();
    const expectedOrder = [earlier.id, later.id, ...nullDeadlineIds];
    let cursor: string | null = null;
    for (const expectedId of expectedOrder) {
      const page: ListDmcaNoticesResponse = unwrap(await listDmcaNotices({
        creatorId: fixture.creatorId,
        limit: 1,
        sort: "put_back_due",
        ...(cursor === null ? {} : { cursor }),
      }));
      expect(page.items.map((item) => item.id)).toEqual([expectedId]);
      cursor = page.nextCursor;
    }
    expect(cursor).toBeNull();

    const now = new Date("2026-01-22T03:00:00.000Z");
    const notOverdue = unwrap(await listDmcaNotices({
      creatorId: fixture.creatorId,
      limit: 20,
      sort: "put_back_due",
      overduePutBack: false,
    }, now));
    expect(new Set(notOverdue.items.map((item) => item.id)))
      .toEqual(new Set([later.id, received.id, takedown.id]));

    const takedownsNotOverdue = unwrap(await listDmcaNotices({
      creatorId: fixture.creatorId,
      status: "takedown_executed",
      limit: 20,
      sort: "put_back_due",
      overduePutBack: false,
    }, now));
    expect(takedownsNotOverdue.items.map((item) => item.id)).toEqual([takedown.id]);
  });
});

describe("DMCA overlap and lock serialization", () => {
  it("keeps content disabled until the last overlapping notice restores", async () => {
    const fixture = await seedContent();
    const first = await createNotice({ contentId: fixture.contentId });
    const second = await createNotice({ contentId: fixture.contentId });
    unwrap(await executeDmcaTakedown(first.id, { issueStrike: true }, actorId, TAKEDOWN_AT));
    unwrap(await executeDmcaTakedown(second.id, { issueStrike: true }, actorId,
      new Date(TAKEDOWN_AT.getTime() + 1_000)));

    const firstRestore = unwrap(await restoreDmcaNotice(first.id, { restoreBasis: "claimant_withdrawn" }, actorId));
    expect(firstRestore).toMatchObject({ contentRestored: false, contentRestoreReason: "overlapping_hold" });
    expect((await readContent(fixture.contentId))?.dmcaDisabledAt).toEqual(TAKEDOWN_AT);

    const secondRestore = unwrap(await restoreDmcaNotice(second.id, { restoreBasis: "claimant_withdrawn" }, actorId));
    expect(secondRestore.contentRestored).toBe(true);
    expect((await readContent(fixture.contentId))?.publishedAt).toEqual(PUBLISHED_AT);
  });

  it("serializes a two-notice takedown/restore Promise race without deadlock", async () => {
    const fixture = await seedContent();
    const restoring = await createNotice({ contentId: fixture.contentId });
    const takingDown = await createNotice({ contentId: fixture.contentId });
    unwrap(await executeDmcaTakedown(restoring.id, { issueStrike: true }, actorId, TAKEDOWN_AT));
    const rendezvous = startTogether();

    const [takedown, restore] = await Promise.all([
      rendezvous(() => executeDmcaTakedown(takingDown.id, { issueStrike: true }, actorId,
        new Date(TAKEDOWN_AT.getTime() + 1_000))),
      rendezvous(() => restoreDmcaNotice(restoring.id, { restoreBasis: "claimant_withdrawn" }, actorId)),
    ]);

    expect(takedown.ok).toBe(true);
    expect(restore.ok).toBe(true);
    expect((await readNotice(restoring.id))?.status).toBe("restored");
    expect((await readNotice(takingDown.id))?.status).toBe("takedown_executed");
    expect((await readContent(fixture.contentId))?.dmcaDisabledAt).not.toBeNull();
    expect((await readStrikes(restoring.id)).length).toBe(1);
    expect((await readStrikes(takingDown.id)).length).toBe(1);

    const finalRestore = unwrap(await restoreDmcaNotice(takingDown.id, { restoreBasis: "claimant_withdrawn" }, actorId));
    expect(finalRestore.contentRestored).toBe(true);
    expect((await readContent(fixture.contentId))?.publishedAt).toEqual(PUBLISHED_AT);
  });

  it("serializes a same-notice takedown/restore Promise race with one strike and no deadlock", async () => {
    const fixture = await seedContent();
    const notice = await createNotice({ contentId: fixture.contentId });
    const rendezvous = startTogether();

    const [takedown, restore] = await Promise.all([
      rendezvous(() => executeDmcaTakedown(notice.id, { issueStrike: true }, actorId, TAKEDOWN_AT)),
      rendezvous(() => restoreDmcaNotice(notice.id, { restoreBasis: "claimant_withdrawn" }, actorId)),
    ]);

    expect(takedown.ok).toBe(true);
    if (!restore.ok) expect(restore.error).toMatchObject({ statusCode: 409, code: "INVALID_STATE_TRANSITION" });
    expect(["takedown_executed", "restored"]).toContain((await readNotice(notice.id))?.status);
    expect((await readStrikes(notice.id)).length).toBe(1);
    const finalContent = await readContent(fixture.contentId);
    if (restore.ok) {
      expect(finalContent).toMatchObject({ deletedAt: null, dmcaDisabledAt: null, publishedAt: PUBLISHED_AT });
    } else {
      expect(finalContent?.dmcaDisabledAt).toEqual(TAKEDOWN_AT);
    }
  });
});

describe("repeat-infringer enforcement and erasure", () => {
  it("ignores retracted strikes for deactivation, clears featured placement, and never auto-reactivates", async () => {
    const fixture = await seedContent({ published: false });
    const channelId = randomUUID();
    channelIds.add(channelId);
    await db.insert(channels).values({
      id: channelId,
      name: "DMCA repeat-infringer broadcast",
      creatorId: fixture.creatorId,
      ownership: "creator",
      role: "broadcast",
      srsStreamName: `${RUN_TAG}-${channelId}`,
      featuredLiveCreatorId: fixture.creatorId,
      createdAt: PUBLISHED_AT,
      updatedAt: PUBLISHED_AT,
    });
    const notices = [];
    for (let index = 0; index < 4; index += 1) {
      notices.push(await createNotice({ targetCreatorId: fixture.creatorId }));
    }

    const first = unwrap(await executeDmcaTakedown(notices[0]!.id, { issueStrike: true }, actorId,
      new Date("2026-01-01T12:00:00.000Z")));
    const second = unwrap(await executeDmcaTakedown(notices[1]!.id, { issueStrike: true }, actorId,
      new Date("2026-01-02T12:00:00.000Z")));
    expect(second.activeStrikeCount).toBe(2);
    unwrap(await retractDmcaStrike(first.strike!.id, { reason: "First strike resolved" }, actorId));

    const third = unwrap(await executeDmcaTakedown(notices[2]!.id, { issueStrike: true }, actorId,
      new Date("2026-01-03T12:00:00.000Z")));
    expect(third).toMatchObject({
      activeStrikeCount: 2,
      repeatInfringerThresholdReached: false,
      creatorDeactivated: false,
    });
    expect((await db.select().from(creatorProfiles).where(eq(creatorProfiles.id, fixture.creatorId)))[0]?.status).toBe("active");
    expect((await db.select().from(channels).where(eq(channels.id, channelId)))[0]?.featuredLiveCreatorId)
      .toBe(fixture.creatorId);

    const fourth = unwrap(await executeDmcaTakedown(notices[3]!.id, { issueStrike: true }, actorId,
      new Date("2026-01-04T12:00:00.000Z")));
    expect(fourth).toMatchObject({
      activeStrikeCount: 3,
      repeatInfringerThresholdReached: true,
      creatorDeactivated: true,
    });
    expect((await db.select().from(creatorProfiles).where(eq(creatorProfiles.id, fixture.creatorId)))[0]?.status).toBe("inactive");
    expect((await db.select().from(channels).where(eq(channels.id, channelId)))[0]?.featuredLiveCreatorId).toBeNull();

    unwrap(await retractDmcaStrike(fourth.strike!.id, { reason: "Post-deactivation resolution" }, actorId));
    expect((await db.select().from(creatorProfiles).where(eq(creatorProfiles.id, fixture.creatorId)))[0]?.status).toBe("inactive");
    const strikes = unwrap(await listDmcaStrikes(
      { creatorId: fixture.creatorId, limit: 20 },
      new Date("2026-01-05T12:00:00.000Z"),
    ));
    expect(strikes.activeRollingCount).toBe(2);
    expect(strikes.items.find((strike) => strike.id === fourth.strike?.id)?.status).toBe("retracted");
  });

  it("sets the user-level threshold flag across direct user-targeted notices", async () => {
    const target = await createUser();
    let thresholdReached = false;
    for (let index = 0; index < 3; index += 1) {
      const notice = await createNotice({ targetUserId: target.id });
      const result = unwrap(await executeDmcaTakedown(notice.id, { issueStrike: true }, actorId,
        new Date(`2026-01-0${index + 1}T12:00:00.000Z`)));
      thresholdReached = result.userRepeatInfringerThresholdReached;
    }

    expect(thresholdReached).toBe(true);
  });

  it("allows creator-only strike targets to be erased without a non-null target CHECK", async () => {
    const fixture = await seedContent({ withOwner: false, published: false });
    const notice = await createNotice({ targetCreatorId: fixture.creatorId });
    const takedown = unwrap(await executeDmcaTakedown(notice.id, { issueStrike: true }, actorId));
    expect(takedown.strike).toMatchObject({ userId: null, subjectHash: null });

    await expect(db.delete(creatorProfiles).where(eq(creatorProfiles.id, fixture.creatorId))).resolves.toBeDefined();
    expect((await readStrikes(notice.id))[0]).toMatchObject({ creatorId: null, userId: null, subjectHash: null });
    expect((await readNotice(notice.id))?.targetCreatorId).toBeNull();
  });

  it("excludes claimant data from export and preserves pseudonymous DMCA records through account deletion", async () => {
    const target = await createUser(true);
    const notice = await createNotice({ targetUserId: target.id });
    const takedown = unwrap(await executeDmcaTakedown(notice.id, { issueStrike: true }, actorId));
    const exportResponse = await app.request("/api/me/export", { headers: headers(target.id) });

    expect(exportResponse.status).toBe(200);
    const exported = await exportResponse.text();
    expect(exported).not.toContain("dmca_notices");
    expect(exported).not.toContain("claimantEmail");
    expect(exported).not.toContain(`${RUN_TAG}-claimant@example.test`);

    const deleteResponse = await app.request("/api/me/delete", {
      method: "POST",
      headers: { ...headers(target.id), "Content-Type": "application/json" },
      body: JSON.stringify({ confirmation: "DELETE", password: TEST_PASSWORD }),
    });
    expect(deleteResponse.status).toBe(200);
    expect((await readNotice(notice.id))?.targetUserId).toBeNull();
    expect((await readStrikes(notice.id))[0]).toMatchObject({
      userId: null,
      subjectHash: deriveSubjectHash(target.email, config).subjectHash,
      subjectHashVersion: 1,
    });
    expect(takedown.strike?.subjectHash).toBe(deriveSubjectHash(target.email, config).subjectHash);
  });
});
