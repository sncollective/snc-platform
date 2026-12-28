import { randomUUID } from "node:crypto";

import { eq, inArray } from "drizzle-orm";
import { Hono } from "hono";
import type { Context } from "hono";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { auth } from "../../src/auth/auth.js";
import { db } from "../../src/db/connection.js";
import { content } from "../../src/db/schema/content.schema.js";
import { creatorMembers, creatorProfiles } from "../../src/db/schema/creator.schema.js";
import { subscriptionPlans, userSubscriptions } from "../../src/db/schema/subscription.schema.js";
import { users } from "../../src/db/schema/user.schema.js";
import { errorHandler } from "../../src/middleware/error-handler.js";
import { contentFeedRoutes } from "../../src/routes/content-feed.routes.js";
import { contentMediaRoutes } from "../../src/routes/content-media.routes.js";
import { contentRoutes } from "../../src/routes/content.routes.js";
import { completeUploadFlow } from "../../src/services/upload-completion.js";
import { storage } from "../../src/storage/index.js";

// Real PostgreSQL, sessions (apart from selecting the session returned by Better
// Auth), and object storage prove caption bytes and their access boundary together.
const ownerUserId = randomUUID();
const strangerUserId = randomUUID();
const subscriberUserId = randomUUID();
const allUserIds = [ownerUserId, strangerUserId, subscriberUserId];
const creatorId = randomUUID();
const planId = randomUUID();
const subscriptionId = randomUUID();
const publicVideoId = randomUUID();
const draftVideoId = randomUUID();
const uncaptionedDraftVideoId = randomUUID();
const subscriberVideoId = randomUUID();
const clearVideoId = randomUUID();
const audioContentId = randomUUID();
const allContentIds = [
  publicVideoId,
  draftVideoId,
  uncaptionedDraftVideoId,
  subscriberVideoId,
  clearVideoId,
  audioContentId,
];
const touchedKeys = new Set<string>();

const mockRequestLogger = {
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
};
type RequestLoggerEnv = { Variables: { logger: typeof mockRequestLogger } };

const app = new Hono();
app.use("*", async (c: Context<RequestLoggerEnv>, next) => {
  c.set("logger", mockRequestLogger);
  await next();
});
app.onError(errorHandler);
app.route("/api/content", contentFeedRoutes);
app.route("/api/content", contentRoutes);
app.route("/api/content", contentMediaRoutes);

const signInAs = (userId: string): void => {
  const now = new Date();
  vi.spyOn(auth.api, "getSession").mockResolvedValue({
    user: {
      id: userId,
      name: "Captions integration user",
      email: `captions-${userId}@example.test`,
      emailVerified: true,
      image: null,
      createdAt: now,
      updatedAt: now,
    },
    session: {
      id: randomUUID(),
      userId,
      token: randomUUID(),
      expiresAt: new Date(now.getTime() + 60_000),
      createdAt: now,
      updatedAt: now,
    },
  } as unknown as Awaited<ReturnType<typeof auth.api.getSession>>);
};

const signOut = (): void => {
  vi.spyOn(auth.api, "getSession").mockResolvedValue(
    null as unknown as Awaited<ReturnType<typeof auth.api.getSession>>,
  );
};

const uploadCaptions = async (
  contentId: string,
  text: string,
  contentType = "text/vtt",
): Promise<Response> => {
  signInAs(ownerUserId);
  const form = new FormData();
  form.append("file", new File([text], "captions.vtt", { type: contentType }));
  const response = await app.request(`/api/content/${contentId}/upload?field=captions`, {
    method: "POST",
    body: form,
  });
  if (response.status === 200) {
    const [row] = await db
      .select({ captionsKey: content.captionsKey })
      .from(content)
      .where(eq(content.id, contentId));
    if (row?.captionsKey) touchedKeys.add(row.captionsKey);
  }
  return response;
};

const readFeedItem = async (contentId: string): Promise<{ id: string; captionsUrl: string | null }> => {
  const response = await app.request(`/api/content?type=video&creatorId=${creatorId}`);
  expect(response.status).toBe(200);
  const { items } = await response.json() as {
    items: Array<{ id: string; captionsUrl: string | null }>;
  };
  const item = items.find((candidate) => candidate.id === contentId);
  expect(item, `Expected ${contentId} in the published feed`).toBeDefined();
  return item!;
};

beforeAll(async () => {
  const now = new Date();
  await db.insert(users).values(allUserIds.map((id) => ({
    id,
    name: "Captions integration user",
    email: `captions-${id}@example.test`,
    emailVerified: true,
    createdAt: now,
    updatedAt: now,
  })));
  await db.insert(creatorProfiles).values({ id: creatorId, displayName: "Captions integration creator" });
  await db.insert(creatorMembers).values({ creatorId, userId: ownerUserId, role: "owner" });
  await db.insert(content).values([
    { id: publicVideoId, creatorId, type: "video", title: "Public captions", mediaKey: "test/public-video.mp4", publishedAt: now },
    { id: draftVideoId, creatorId, type: "video", title: "Draft captions", publishedAt: null },
    { id: uncaptionedDraftVideoId, creatorId, type: "video", title: "Uncaptioned draft", publishedAt: null },
    {
      id: subscriberVideoId,
      creatorId,
      type: "video",
      title: "Subscriber captions",
      mediaKey: "test/subscriber-video.mp4",
      visibility: "subscribers",
      publishedAt: now,
    },
    { id: clearVideoId, creatorId, type: "video", title: "Clear captions", publishedAt: now },
    { id: audioContentId, creatorId, type: "audio", title: "No audio captions", publishedAt: now },
  ]);
  await db.insert(subscriptionPlans).values({
    id: planId,
    name: "Captions integration plan",
    type: "creator",
    creatorId,
    stripePriceId: `price_${randomUUID()}`,
    price: 500,
    interval: "month",
  });
  await db.insert(userSubscriptions).values({
    id: subscriptionId,
    userId: subscriberUserId,
    planId,
    stripeSubscriptionId: `sub_${randomUUID()}`,
    stripeCustomerId: `cus_${randomUUID()}`,
    status: "active",
    currentPeriodEnd: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
  });
});

afterAll(async () => {
  for (const key of touchedKeys) await storage.delete(key);
  await db.delete(userSubscriptions).where(eq(userSubscriptions.id, subscriptionId));
  await db.delete(subscriptionPlans).where(eq(subscriptionPlans.id, planId));
  await db.delete(content).where(inArray(content.id, allContentIds));
  await db.delete(creatorProfiles).where(eq(creatorProfiles.id, creatorId));
  await db.delete(users).where(inArray(users.id, allUserIds));
  vi.restoreAllMocks();
});

describe("content captions integration", () => {
  it("uploads and publicly serves WebVTT with safe headers, while rejecting non-WebVTT bytes", async () => {
    const uploaded = await uploadCaptions(publicVideoId, "\uFEFFWEBVTT\n\n00:00.000 --> 00:01.000\nHello");
    expect(uploaded.status).toBe(200);
    const metadata = await uploaded.json();
    expect(metadata.captionsUrl).toContain(`/api/content/${publicVideoId}/captions?v=`);
    expect(metadata.captionsLanguage).toBe("en");

    const [stored] = await db.select().from(content).where(eq(content.id, publicVideoId));
    expect(stored?.captionsKey).toBeTruthy();
    expect(stored?.captionsLanguage).toBe("en");
    const head = await storage.head(stored!.captionsKey!);
    expect(head.ok && head.value.contentType).toBe("text/vtt; charset=utf-8");

    signOut();
    expect((await readFeedItem(publicVideoId)).captionsUrl).toContain(`/api/content/${publicVideoId}/captions?v=`);
    const served = await app.request(`/api/content/${publicVideoId}/captions`);
    expect(served.status).toBe(200);
    expect(served.headers.get("Content-Type")).toBe("text/vtt; charset=utf-8");
    expect(served.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(served.headers.get("Cache-Control")).toBe("public, max-age=3600");
    expect(await served.text()).toContain("00:00.000 --> 00:01.000");

    const rejected = await uploadCaptions(publicVideoId, "<script>alert(1)</script>");
    expect(rejected.status).toBe(400);
    const [unchanged] = await db.select().from(content).where(eq(content.id, publicVideoId));
    expect(unchanged?.captionsKey).toBe(stored?.captionsKey);
  });

  it("returns 404 for draft captions to unauthenticated users", async () => {
    expect((await uploadCaptions(draftVideoId, "WEBVTT\n")).status).toBe(200);
    signOut();
    const response = await app.request(`/api/content/${draftVideoId}/captions`);
    expect(response.status).toBe(404);
  });

  it("returns the non-leaking draft 404 before checking for a captions object", async () => {
    signOut();
    const response = await app.request(`/api/content/${uncaptionedDraftVideoId}/captions`);
    expect(response.status).toBe(404);
    expect((await response.json()).error.message).toBe("Content not found");
  });

  it("enforces subscriber 401, 403, and 200 gates with private caching and metadata nulling", async () => {
    expect((await uploadCaptions(subscriberVideoId, "WEBVTT\n")).status).toBe(200);

    signOut();
    const unauthenticated = await app.request(`/api/content/${subscriberVideoId}/captions`);
    expect(unauthenticated.status).toBe(401);
    const gatedMetadata = await app.request(`/api/content/${subscriberVideoId}`);
    expect(gatedMetadata.status).toBe(200);
    expect((await gatedMetadata.json()).captionsUrl).toBeNull();
    expect((await readFeedItem(subscriberVideoId)).captionsUrl).toBeNull();

    signInAs(strangerUserId);
    const unsubscribed = await app.request(`/api/content/${subscriberVideoId}/captions`);
    expect(unsubscribed.status).toBe(403);
    expect((await readFeedItem(subscriberVideoId)).captionsUrl).toBeNull();

    signInAs(subscriberUserId);
    const subscribed = await app.request(`/api/content/${subscriberVideoId}/captions`);
    expect(subscribed.status).toBe(200);
    expect(subscribed.headers.get("Cache-Control")).toBe("private, max-age=3600");
    expect(await subscribed.text()).toBe("WEBVTT\n");
    const visibleMetadata = await app.request(`/api/content/${subscriberVideoId}`);
    expect((await visibleMetadata.json()).captionsUrl).toContain("/captions?v=");
    expect((await readFeedItem(subscriberVideoId)).captionsUrl).toContain("/captions?v=");
  });

  it("updates caption language and clearCaptions removes both the row reference and object", async () => {
    expect((await uploadCaptions(clearVideoId, "WEBVTT\n")).status).toBe(200);
    signInAs(ownerUserId);
    const languageUpdate = await app.request(`/api/content/${clearVideoId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ captionsLanguage: "en-US" }),
    });
    expect(languageUpdate.status).toBe(200);
    expect((await languageUpdate.json()).captionsLanguage).toBe("en-US");

    const [before] = await db.select().from(content).where(eq(content.id, clearVideoId));
    const key = before?.captionsKey;
    expect(key).toBeTruthy();
    const cleared = await app.request(`/api/content/${clearVideoId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clearCaptions: true }),
    });
    expect(cleared.status).toBe(200);
    expect((await cleared.json()).captionsUrl).toBeNull();
    expect((await storage.download(key!)).ok).toBe(false);
    const [after] = await db.select().from(content).where(eq(content.id, clearVideoId));
    expect(after).toMatchObject({ captionsKey: null, captionsLanguage: null });
  });

  it("deletes a real stored captions object when completion rejects non-WebVTT bytes", async () => {
    const [before] = await db.select().from(content).where(eq(content.id, publicVideoId));
    const rejectedText = "<script>alert(1)</script>";
    const key = `content/${publicVideoId}/captions/rejected-${randomUUID()}.vtt`;
    touchedKeys.add(key);
    const uploaded = await storage.upload(key, new Blob([rejectedText]).stream(), {
      contentType: "text/vtt",
      contentLength: new TextEncoder().encode(rejectedText).byteLength,
    });
    expect(uploaded.ok).toBe(true);

    await expect(completeUploadFlow({
      body: { key, purpose: "content-captions", resourceId: publicVideoId },
      userId: ownerUserId,
      roles: [],
      storage,
      logger: mockRequestLogger,
    })).rejects.toThrow("Captions must be a valid WebVTT file beginning with WEBVTT");

    expect((await storage.head(key)).ok).toBe(false);
    const [after] = await db.select().from(content).where(eq(content.id, publicVideoId));
    expect(after?.captionsKey).toBe(before?.captionsKey);
  });

  it("rejects captions on non-video content", async () => {
    const response = await uploadCaptions(audioContentId, "WEBVTT\n");
    expect(response.status).toBe(400);
    const [row] = await db.select().from(content).where(eq(content.id, audioContentId));
    expect(row?.captionsKey).toBeNull();
  });
});
