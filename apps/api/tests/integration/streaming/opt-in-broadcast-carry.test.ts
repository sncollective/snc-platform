import { createHash, randomUUID } from "node:crypto";

import { Hono } from "hono";
import { and, eq, inArray } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { auth } from "../../../src/auth/auth.js";
import { config } from "../../../src/config.js";
import { db } from "../../../src/db/connection.js";
import { creatorProfiles } from "../../../src/db/schema/creator.schema.js";
import {
  channels,
  simulcastDestinations,
  streamEvents,
  streamKeys,
  streamSessions,
} from "../../../src/db/schema/streaming.schema.js";
import { userRoles, users } from "../../../src/db/schema/user.schema.js";
import { errorHandler } from "../../../src/middleware/error-handler.js";
import { playoutRoutes } from "../../../src/routes/playout.routes.js";
import { streamingRoutes } from "../../../src/routes/streaming.routes.js";
import {
  activateLiveChannel,
  deactivateLiveChannel,
  ensureCreatorChannel,
} from "../../../src/services/channels.js";
import {
  clearFeaturedLiveCreator,
  getBroadcastFeaturedLiveCreator,
  setBroadcastFeaturedLiveCreator,
} from "../../../src/services/broadcast-carry.js";

const app = new Hono();
app.onError(errorHandler);
app.route("/api/streaming", streamingRoutes);
app.route("/api/playout", playoutRoutes);

let creatorA = "";
let creatorB = "";
let keyA = "";
let keyB = "";
let clientA = "";
let clientB = "";
let broadcastId = "";
let createdBroadcast = false;
let originalFeaturedCreatorId: string | null = null;
let adminId = "";
let memberId = "";
let currentUserId: string | null = null;

const callbackPath = (path: string): string => {
  if (!config.SRS_CALLBACK_SECRET) return path;
  return `${path}?secret=${encodeURIComponent(config.SRS_CALLBACK_SECRET)}`;
};

const publish = async (creatorId: string, clientId: string, rawKey: string) => {
  const stream = `creator-${creatorId}`;
  return app.request(callbackPath("/api/streaming/callbacks/on-publish"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "on_publish",
      client_id: clientId,
      ip: "127.0.0.1",
      vhost: "__defaultVhost__",
      app: "live",
      stream,
      param: `?key=${rawKey}`,
    }),
  });
};

const forward = async (creatorId: string, clientId: string) => {
  const response = await app.request(callbackPath("/api/streaming/callbacks/on-forward"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "on_forward",
      server_id: "integration-srs",
      client_id: clientId,
      ip: "127.0.0.1",
      vhost: "__defaultVhost__",
      app: "live",
      tcUrl: "rtmp://localhost/live",
      stream: `creator-${creatorId}`,
      param: "",
    }),
  });
  return { response, body: await response.json() as { code: number; data?: { urls: string[] } } };
};

const patchFeatured = (creatorId: string | null, force?: boolean) =>
  app.request("/api/playout/broadcast/featured-live-creator", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ creatorId, ...(force === undefined ? {} : { force }) }),
  });

const sessionFor = async (creatorId: string) => {
  const [session] = await db
    .select()
    .from(streamSessions)
    .where(and(eq(streamSessions.creatorId, creatorId), eq(streamSessions.srsClientId, creatorId === creatorA ? clientA : clientB)));
  return session;
};

const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

beforeEach(async () => {
  const suffix = randomUUID();
  creatorA = `test-carry-a-${suffix}`;
  creatorB = `test-carry-b-${suffix}`;
  keyA = `key-a-${suffix}`;
  keyB = `key-b-${suffix}`;
  clientA = `client-a-${suffix}`;
  clientB = `client-b-${suffix}`;
  adminId = `test-carry-admin-${suffix}`;
  memberId = `test-carry-member-${suffix}`;
  currentUserId = adminId;

  await db.insert(creatorProfiles).values([
    { id: creatorA, displayName: "Carry Creator A", handle: `carry-a-${suffix.slice(0, 8)}`, status: "active" },
    { id: creatorB, displayName: "Carry Creator B", handle: `carry-b-${suffix.slice(0, 8)}`, status: "active" },
  ]);
  await db.insert(streamKeys).values([
    {
      id: keyA,
      creatorId: creatorA,
      name: "Integration A",
      keyHash: createHash("sha256").update(keyA).digest("hex"),
      keyPrefix: "carry-a",
    },
    {
      id: keyB,
      creatorId: creatorB,
      name: "Integration B",
      keyHash: createHash("sha256").update(keyB).digest("hex"),
      keyPrefix: "carry-b",
    },
  ]);
  await db.insert(simulcastDestinations).values({
    id: `destination-${suffix}`,
    platform: "custom",
    label: "Creator A relay",
    rtmpUrl: "rtmp://8.8.8.8:1935/live",
    streamKey: "integration-relay-key",
    isActive: true,
    creatorId: creatorA,
  });

  const [existingBroadcast] = await db
    .select({ id: channels.id, featuredLiveCreatorId: channels.featuredLiveCreatorId })
    .from(channels)
    .where(and(eq(channels.role, "broadcast"), eq(channels.isActive, true)))
    .limit(1);
  if (existingBroadcast) {
    broadcastId = existingBroadcast.id;
    originalFeaturedCreatorId = existingBroadcast.featuredLiveCreatorId;
    createdBroadcast = false;
  } else {
    broadcastId = `test-carry-broadcast-${suffix}`;
    originalFeaturedCreatorId = null;
    createdBroadcast = true;
    await db.insert(channels).values({
      id: broadcastId,
      name: "Integration Broadcast",
      ownership: "platform",
      role: "broadcast",
      srsStreamName: `test-carry-broadcast-${suffix}`,
      isActive: true,
    });
  }
  await db
    .update(channels)
    .set({ featuredLiveCreatorId: null })
    .where(eq(channels.id, broadcastId));

  const now = new Date();
  await db.insert(users).values([
    {
      id: adminId,
      name: "Carry Admin",
      email: `carry-admin-${suffix}@example.test`,
      emailVerified: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: memberId,
      name: "Carry Member",
      email: `carry-member-${suffix}@example.test`,
      emailVerified: true,
      createdAt: now,
      updatedAt: now,
    },
  ]);
  await db.insert(userRoles).values([
    { userId: adminId, role: "admin" },
    { userId: memberId, role: "stakeholder" },
  ]);

  vi.spyOn(auth.api, "getSession").mockImplementation(async () => {
    if (currentUserId === null) return null;
    return {
      user: {
        id: currentUserId,
        name: "Carry Test User",
        email: `${currentUserId}@example.test`,
        emailVerified: true,
        image: null,
        createdAt: now,
        updatedAt: now,
      },
      session: {
        id: `auth-session-${currentUserId}`,
        userId: currentUserId,
        token: `token-${currentUserId}`,
        expiresAt: new Date(now.getTime() + 60_000),
        createdAt: now,
        updatedAt: now,
      },
    } as unknown as Awaited<ReturnType<typeof auth.api.getSession>>;
  });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ streams: [] })));
});

afterEach(async () => {
  const creatorIds = [creatorA, creatorB];
  const sessionIds = await db
    .select({ id: streamSessions.id })
    .from(streamSessions)
    .where(inArray(streamSessions.creatorId, creatorIds));
  if (sessionIds.length > 0) {
    await db.delete(streamEvents).where(inArray(streamEvents.sessionId, sessionIds.map((row) => row.id)));
  }
  await db.delete(channels).where(inArray(channels.creatorId, creatorIds));
  await db.delete(creatorProfiles).where(inArray(creatorProfiles.id, creatorIds));
  await db.delete(users).where(inArray(users.id, [adminId, memberId]));

  if (createdBroadcast) {
    await db.delete(channels).where(eq(channels.id, broadcastId));
  } else if (broadcastId) {
    await db
      .update(channels)
      .set({ featuredLiveCreatorId: originalFeaturedCreatorId, updatedAt: new Date() })
      .where(eq(channels.id, broadcastId));
  }
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("opt-in broadcast carry (real PostgreSQL)", () => {
  it("publishes creators concurrently, defaults to own destinations, and carries only the selection", async () => {
    const [publishA, publishB] = await Promise.all([
      publish(creatorA, clientA, keyA),
      publish(creatorB, clientB, keyB),
    ]);
    expect(publishA.status).toBe(200);
    expect(publishB.status).toBe(200);

    const creatorChannels = await db
      .select({ srsStreamName: channels.srsStreamName })
      .from(channels)
      .where(inArray(channels.creatorId, [creatorA, creatorB]));
    expect(creatorChannels.map((channel) => channel.srsStreamName).sort()).toEqual([
      `creator-${creatorA}`,
      `creator-${creatorB}`,
    ].sort());

    const defaultForward = await forward(creatorA, clientA);
    expect(defaultForward.body.data?.urls).toEqual(["rtmp://8.8.8.8:1935/live/integration-relay-key"]);
    expect(defaultForward.body.data?.urls).not.toContain(config.LIQUIDSOAP_RTMP_URL);

    const selected = await patchFeatured(creatorA);
    expect(selected.status).toBe(200);

    const carriedForward = await forward(creatorA, clientA);
    expect(carriedForward.body.data?.urls).toEqual([
      config.LIQUIDSOAP_RTMP_URL,
      "rtmp://8.8.8.8:1935/live/integration-relay-key",
    ]);
    expect((await sessionFor(creatorA))?.carriedOnBroadcast).toBe(true);

    const otherForward = await forward(creatorB, clientB);
    expect(otherForward.body.data?.urls).toEqual([]);
    expect((await sessionFor(creatorB))?.carriedOnBroadcast).toBe(false);

    const state = await getBroadcastFeaturedLiveCreator();
    expect(state.isFeaturedCreatorLive).toBe(true);
    expect(state.carriedCreator?.id).toBe(creatorA);

    const conflict = await patchFeatured(creatorB);
    expect(conflict.status).toBe(409);
    expect((await conflict.json()).error.code).toBe("FEATURED_CREATOR_LIVE");
  });

  it("keeps a selected but not-yet-carried live creator unlocked and freely editable", async () => {
    expect((await publish(creatorB, clientB, keyB)).status).toBe(200);
    expect((await forward(creatorB, clientB)).body.data?.urls).toEqual([]);

    const selected = await setBroadcastFeaturedLiveCreator(creatorB);
    expect(selected.ok).toBe(true);
    if (selected.ok) {
      expect(selected.value.featuredLiveCreatorId).toBe(creatorB);
      expect(selected.value.isFeaturedCreatorLive).toBe(false);
    }

    const cleared = await setBroadcastFeaturedLiveCreator(null);
    expect(cleared.ok).toBe(true);
    if (cleared.ok) expect(cleared.value.isFeaturedCreatorLive).toBe(false);
  });

  it("preserves the lock on SRS code 500 and clears it after a confirmed retry", async () => {
    await publish(creatorA, clientA, keyA);
    expect((await setBroadcastFeaturedLiveCreator(creatorA)).ok).toBe(true);
    await forward(creatorA, clientA);

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ code: 500 })));
    const failed = await patchFeatured(null, true);
    expect(failed.status).toBe(502);
    expect((await failed.json()).error.code).toBe("SRS_KICK_FAILED");

    const [lockedBroadcast] = await db
      .select({ featuredLiveCreatorId: channels.featuredLiveCreatorId })
      .from(channels)
      .where(eq(channels.id, broadcastId));
    expect(lockedBroadcast?.featuredLiveCreatorId).toBe(creatorA);
    expect((await sessionFor(creatorA))?.carriedOnBroadcast).toBe(true);

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(null, 404)));
    const retried = await patchFeatured(null, true);
    expect(retried.status).toBe(200);
    expect((await sessionFor(creatorA))?.carriedOnBroadcast).toBe(false);
    const state = await getBroadcastFeaturedLiveCreator();
    expect(state.featuredLiveCreatorId).toBeNull();
    expect(state.isFeaturedCreatorLive).toBe(false);
  });

  it("reconciles a mature stale carry but never a fresh one", async () => {
    await publish(creatorA, clientA, keyA);
    await setBroadcastFeaturedLiveCreator(creatorA);
    await forward(creatorA, clientA);

    const freshFetch = vi.fn().mockResolvedValue(jsonResponse({ streams: [] }));
    vi.stubGlobal("fetch", freshFetch);
    const freshConflict = await setBroadcastFeaturedLiveCreator(creatorB);
    expect(freshConflict.ok).toBe(false);
    if (!freshConflict.ok) expect(freshConflict.error.statusCode).toBe(409);
    expect(freshFetch).not.toHaveBeenCalled();

    await db
      .update(streamSessions)
      .set({ startedAt: new Date(Date.now() - 20_000) })
      .where(eq(streamSessions.srsClientId, clientA));
    const switched = await setBroadcastFeaturedLiveCreator(creatorB);

    expect(switched.ok).toBe(true);
    expect(freshFetch).toHaveBeenCalledWith(
      `${config.SRS_API_URL}/api/v1/streams?count=100`,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect((await sessionFor(creatorA))?.endedAt).not.toBeNull();
  });

  it("keeps an archived creator's open carry visible and blocking after selection clears", async () => {
    await publish(creatorA, clientA, keyA);
    await setBroadcastFeaturedLiveCreator(creatorA);
    await forward(creatorA, clientA);

    await clearFeaturedLiveCreator(creatorA);
    await db
      .update(creatorProfiles)
      .set({ status: "archived" })
      .where(eq(creatorProfiles.id, creatorA));

    const state = await getBroadcastFeaturedLiveCreator();
    expect(state.featuredLiveCreatorId).toBeNull();
    expect(state.isFeaturedCreatorLive).toBe(true);
    expect(state.carriedCreator).toEqual({
      id: creatorA,
      displayName: "Carry Creator A",
      handle: expect.any(String),
    });

    const blocked = await setBroadcastFeaturedLiveCreator(creatorB);
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.error.statusCode).toBe(409);
  });

  it("reclaims an inactive legacy livestream name for the next creator", async () => {
    expect((await ensureCreatorChannel(creatorA, "Carry Creator A")).ok).toBe(true);
    expect((await ensureCreatorChannel(creatorB, "Carry Creator B")).ok).toBe(true);
    await db.insert(streamSessions).values([
      {
        id: `legacy-session-a-${randomUUID()}`,
        creatorId: creatorA,
        streamKeyId: keyA,
        srsClientId: clientA,
        srsStreamName: "livestream",
      },
      {
        id: `legacy-session-b-${randomUUID()}`,
        creatorId: creatorB,
        streamKeyId: keyB,
        srsClientId: clientB,
        srsStreamName: "livestream",
      },
    ]);
    const sessionA = await sessionFor(creatorA);
    const sessionB = await sessionFor(creatorB);

    expect((await activateLiveChannel({
      creatorId: creatorA,
      creatorName: "Carry Creator A",
      streamSessionId: sessionA!.id,
      srsStreamName: "livestream",
    })).ok).toBe(true);
    expect((await deactivateLiveChannel(sessionA!.id)).ok).toBe(true);

    // Simulate a pre-reclaim legacy row left behind by an older shutdown path.
    await db
      .update(channels)
      .set({ srsStreamName: "livestream" })
      .where(eq(channels.creatorId, creatorA));
    const activatedB = await activateLiveChannel({
      creatorId: creatorB,
      creatorName: "Carry Creator B",
      streamSessionId: sessionB!.id,
      srsStreamName: "livestream",
    });
    expect(activatedB.ok).toBe(true);

    const rows = await db
      .select({ creatorId: channels.creatorId, srsStreamName: channels.srsStreamName })
      .from(channels)
      .where(inArray(channels.creatorId, [creatorA, creatorB]));
    expect(rows).toEqual(expect.arrayContaining([
      { creatorId: creatorA, srsStreamName: `creator-${creatorA}` },
      { creatorId: creatorB, srsStreamName: "livestream" },
    ]));
  });

  it("enforces 401 and 403 on the admin carry endpoint with real role lookups", async () => {
    currentUserId = null;
    expect((await app.request("/api/playout/broadcast/featured-live-creator")).status).toBe(401);

    currentUserId = memberId;
    expect((await app.request("/api/playout/broadcast/featured-live-creator")).status).toBe(403);
    expect((await patchFeatured(creatorB)).status).toBe(403);

    currentUserId = adminId;
    expect((await app.request("/api/playout/broadcast/featured-live-creator")).status).toBe(200);
  });
});
