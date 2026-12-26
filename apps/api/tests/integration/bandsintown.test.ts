import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { eq, inArray, notInArray } from "drizzle-orm";
import { Hono } from "hono";

import { auth } from "../../src/auth/auth.js";
import { config } from "../../src/config.js";
import { db } from "../../src/db/connection.js";
import { calendarEvents } from "../../src/db/schema/calendar.schema.js";
import { creatorMembers, creatorPressConfigs, creatorProfiles } from "../../src/db/schema/creator.schema.js";
import { bandsintownEvents, creatorBandsintownConfigs } from "../../src/db/schema/bandsintown.schema.js";
import { userRoles, users } from "../../src/db/schema/user.schema.js";
import {
  BANDSINTOWN_CLIENT_ERROR_MESSAGES,
  BandsintownClientError,
} from "../../src/lib/bandsintown-client.js";
import type { BandsintownClient, BandsintownClientErrorCode } from "../../src/lib/bandsintown-client.js";
import { encryptBandsintownApiKey } from "../../src/lib/bandsintown-crypto.js";
import { errorHandler } from "../../src/middleware/error-handler.js";
import { bandsintownRoutes } from "../../src/routes/bandsintown.routes.js";
import { pressRoutes } from "../../src/routes/press.routes.js";
import { upcomingEventsRoutes } from "../../src/routes/upcoming-events.routes.js";
import { handleBandsintownRefresh } from "../../src/jobs/handlers/bandsintown-sync.js";
import { BANDSINTOWN_SYNC_ERROR_MESSAGES } from "../../src/services/bandsintown.js";

// The Bandsintown integration against real PostgreSQL. Only the outbound HTTP client is
// replaced, by a fake whose artist and event payloads still pass through the real parsers.
// Everything else is the production path: routes, authz, encryption, the atomic sync claim,
// the config-version fence, and the CHECK-constrained cache tables.

// ── Captured logs ──

const mockLogger = vi.hoisted(() => {
  const logger = {
    trace: vi.fn(),
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    fatal: vi.fn(),
  };
  return { ...logger, child: vi.fn(() => logger) };
});

vi.mock("../../src/logging/logger.js", () => ({
  rootLogger: mockLogger,
  createRootLogger: vi.fn(() => mockLogger),
}));

/** Every log line at every level, as text, for asserting what never reaches a log. */
const loggedText = (): string =>
  JSON.stringify(Object.values(mockLogger).flatMap((level) => level.mock.calls));

// ── Fake upstream client ──

type EventsOutcome =
  | { readonly kind: "events"; readonly raw: unknown; readonly unsanitized?: boolean }
  | { readonly kind: "error"; readonly code: BandsintownClientErrorCode };

interface UpstreamRequest {
  readonly path: "artist" | "events";
  readonly segment: string;
  readonly appId: string;
}

interface FakeUpstream {
  readonly client: BandsintownClient;
  /** Every request the API made, in order, with the credential it used. */
  readonly requests: UpstreamRequest[];
  /** Raw artist payloads by segment. An unknown segment is a 404 upstream. */
  artists: Map<string, unknown>;
  /** What the events endpoint answers for a segment. */
  outcomes: Map<string, EventsOutcome>;
  /** Awaited by the next events request before it answers: the rendezvous point of the race tests. */
  onEvents: (() => Promise<void>) | undefined;
}

const createFakeUpstream = async (): Promise<FakeUpstream> => {
  const clientModule = await import("../../src/lib/bandsintown-client.js");
  const upstream: FakeUpstream = {
    requests: [],
    artists: new Map(),
    outcomes: new Map(),
    onEvents: undefined,
    client: {
      async getArtist(segment, appId) {
        upstream.requests.push({ path: "artist", segment, appId });
        const raw = upstream.artists.get(segment);
        if (raw === undefined) {
          return { ok: false, error: new BandsintownClientError("artist_not_found", BANDSINTOWN_CLIENT_ERROR_MESSAGES.artist_not_found) };
        }
        return clientModule.parseBandsintownArtist(raw);
      },
      async getUpcomingEvents(segment, appId) {
        upstream.requests.push({ path: "events", segment, appId });
        const hook = upstream.onEvents;
        upstream.onEvents = undefined;
        await hook?.();
        const outcome = upstream.outcomes.get(segment);
        if (outcome === undefined || outcome.kind === "error") {
          const code = outcome?.kind === "error" ? outcome.code : "artist_not_found";
          return { ok: false, error: new BandsintownClientError(code, BANDSINTOWN_CLIENT_ERROR_MESSAGES[code]) };
        }
        if (outcome.unsanitized === true) {
          return { ok: true, value: outcome.raw as never[] };
        }
        return clientModule.sanitizeBandsintownEvents(outcome.raw);
      },
    },
  };
  return upstream;
};

let fake: FakeUpstream;

vi.mock("../../src/lib/bandsintown-client.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../src/lib/bandsintown-client.js")>();
  return { ...actual, getDefaultBandsintownClient: () => fake.client };
});

// ── Rendezvous ──

interface Latch {
  readonly promise: Promise<void>;
  readonly open: () => void;
}

/** A promise the test resolves by hand; the concurrency tests synchronise on these, never on sleeps. */
const latch = (): Latch => {
  let open: () => void = () => {};
  const promise = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { promise, open };
};

/**
 * Hold the next events request open until released. `entered` resolves once that request has
 * reached the fake, i.e. after the sync has claimed its row; the hold is one-shot, so a
 * request made later in the same test (a concurrent save, say) is not held.
 */
const eventsGate = (): { entered: Promise<void>; release: () => void } => {
  const entered = latch();
  const release = latch();
  fake.onEvents = async () => {
    fake.onEvents = undefined;
    entered.open();
    await release.promise;
  };
  return { entered: entered.promise, release: release.open };
};

// ── Fixtures ──

const ownerId = randomUUID();
const editorId = randomUUID();
const viewerId = randomUUID();
const outsiderId = randomUUID();
const adminId = randomUUID();

const creatorId = randomUUID();
const otherCreatorId = randomUUID();
const inactiveCreatorId = randomUUID();
const missingCreatorId = randomUUID();
const handle = `bit-${randomUUID().slice(0, 8)}`;

const ARTIST_KEY = "artist-api-key-1";
const OTHER_KEY = "artist-api-key-2";
const ARTIST = { id: 15532000, name: "Animal Future", url: "https://www.bandsintown.com/a/15532000-animal-future" };
const OTHER_ARTIST = { id: 42, name: "Other Band", url: "https://www.bandsintown.com/a/42-other-band" };
const ARTIST_URL = "https://www.bandsintown.com/a/15532000-animal-future";

// Far enough ahead that "upcoming" holds for the life of this file, fixed so labels are exact.
const SOON = "2096-08-15T22:00:00";
const LATER = "2096-09-02T19:00:00";

/** A raw upstream event, as Bandsintown shapes it. */
const rawEvent = (id: string, datetime: string, extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  id,
  url: `https://www.bandsintown.com/e/${id}`,
  datetime,
  title: `Show ${id}`,
  description: "",
  venue: { name: `Venue ${id}`, type: "Venue", city: "Fort Collins", region: "CO", country: "United States" },
  offers: [{ type: "Tickets", url: `https://tickets.example/${id}`, status: "available" }],
  lineup: ["Animal Future"],
  ...extra,
});

/** `YYYY-MM-DD` roughly `daysAhead` days from now, for shows that must sit in a particular order beside a calendar event. */
const dateInDays = (daysAhead: number): string =>
  new Date(Date.now() + daysAhead * 24 * 3600 * 1000).toISOString().slice(0, 10);

const signInAs = (userId: string): void => {
  const now = new Date();
  vi.spyOn(auth.api, "getSession").mockResolvedValue({
    user: {
      id: userId,
      name: "Bandsintown test user",
      email: `bandsintown-${userId}@example.test`,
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

const app = new Hono();
app.onError(errorHandler);
app.route("/api/creators", bandsintownRoutes);
app.route("/api/creators", pressRoutes);
app.route("/api/events/upcoming", upcomingEventsRoutes);

// Every route limiter is per IP; a fresh address per request keeps the authz matrix under the caps.
let ipCounter = 0;
const request = async (path: string, init: RequestInit = {}): Promise<Response> => {
  ipCounter += 1;
  return app.request(path, {
    ...init,
    headers: { ...(init.headers ?? {}), "x-forwarded-for": `10.99.${Math.floor(ipCounter / 250) % 250}.${(ipCounter % 250) + 1}` },
  });
};
const withJson = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

const baseUrl = (id: string): string => `/api/creators/${id}`;
const showsUrl = (id: string): string => `${baseUrl(id)}/shows`;
const configUrl = (id: string): string => `${baseUrl(id)}/bandsintown`;
const syncUrl = (id: string): string => `${baseUrl(id)}/bandsintown/sync`;

/** A manager's manual sync of a creator, by handle or UUID. */
const manualSync = (id: string): Promise<Response> => request(syncUrl(id), { method: "POST" });

type ConfigRow = typeof creatorBandsintownConfigs.$inferSelect;
type EventRow = typeof bandsintownEvents.$inferSelect;

const configRow = async (targetCreatorId: string): Promise<ConfigRow | undefined> => {
  const [row] = await db
    .select()
    .from(creatorBandsintownConfigs)
    .where(eq(creatorBandsintownConfigs.creatorId, targetCreatorId));
  return row;
};

const eventRows = async (targetCreatorId: string): Promise<EventRow[]> =>
  db
    .select()
    .from(bandsintownEvents)
    .where(eq(bandsintownEvents.creatorId, targetCreatorId))
    .orderBy(bandsintownEvents.localDatetime);

/** Parse a JSON response body. */
const readJson = async (res: Response): Promise<Record<string, unknown>> =>
  (await res.json()) as Record<string, unknown>;

/** Save a connection as `userId`, optionally setting (string), keeping (undefined) or clearing (null) the key. */
const connect = async (
  targetCreatorId: string,
  artistIdentifier: string,
  apiKey?: string | null,
  userId: string = ownerId,
): Promise<Response> => {
  signInAs(userId);
  return request(configUrl(targetCreatorId), withJson("PUT", {
    artistIdentifier,
    ...(apiKey !== undefined ? { apiKey } : {}),
  }));
};

/** Seed a connection row directly, as a completed sync would have left it. */
const seedConnection = async (values: {
  creatorId: string;
  artistIdentifier: string;
  encryptedApiKey: string | null;
  lastSyncAttemptAt: Date;
}): Promise<void> => {
  await db.delete(creatorBandsintownConfigs).where(eq(creatorBandsintownConfigs.creatorId, values.creatorId));
  await db.insert(creatorBandsintownConfigs).values({
    artistDisplayName: "Seeded",
    artistUrl: "https://www.bandsintown.com/a/1-seeded",
    configVersion: 1,
    lastSyncStatus: "ok",
    lastSyncedAt: values.lastSyncAttemptAt,
    ...values,
  });
};

/** Move a creator's last attempt two hours back so both the cooldown and the TTL consider it stale. */
const makeStale = async (targetCreatorId: string): Promise<void> => {
  await db
    .update(creatorBandsintownConfigs)
    .set({ lastSyncAttemptAt: new Date(Date.now() - 2 * 3600 * 1000) })
    .where(eq(creatorBandsintownConfigs.creatorId, targetCreatorId));
};

const wipeCreator = async (targetCreatorId: string): Promise<void> => {
  await db.delete(creatorBandsintownConfigs).where(eq(creatorBandsintownConfigs.creatorId, targetCreatorId));
};

const savedPressContent = { enabled: true, template: "A" as const, forFansOf: [], members: [], streamingLinks: [], highlights: [], pressQuotes: [], photos: [], gallery: [], releases: [] };

// ── Lifecycle ──

let platformAppId: string | undefined;
let calendarEventId: string;

beforeAll(async () => {
  fake = await createFakeUpstream();

  const now = new Date();
  await db.insert(users).values(
    [ownerId, editorId, viewerId, outsiderId, adminId].map((id) => ({
      id,
      name: "Bandsintown test user",
      email: `bandsintown-${id}@example.test`,
      emailVerified: true,
      createdAt: now,
      updatedAt: now,
    })),
  );
  await db.insert(creatorProfiles).values([
    { id: creatorId, displayName: "Bandsintown creator", handle, status: "active" },
    { id: otherCreatorId, displayName: "Bandsintown other creator", status: "active" },
    { id: inactiveCreatorId, displayName: "Bandsintown inactive creator", status: "inactive" },
  ]);
  await db.insert(creatorMembers).values([
    { creatorId, userId: ownerId, role: "owner" },
    { creatorId, userId: editorId, role: "editor" },
    { creatorId, userId: viewerId, role: "viewer" },
  ]);
  await db.insert(userRoles).values({ userId: adminId, role: "admin" });
  calendarEventId = randomUUID();
  await db.insert(calendarEvents).values({
    id: calendarEventId,
    title: "Platform calendar show",
    description: "",
    startAt: new Date(Date.now() + 3 * 24 * 3600 * 1000),
    eventType: "show",
    visibility: "public",
    createdBy: ownerId,
    creatorId,
  });
  // Only this file writes connections, so a row left by an interrupted earlier run is this
  // file's to clear: a stale leftover would otherwise be picked up by the refresh batch.
  await db.delete(creatorBandsintownConfigs).where(notInArray(
    creatorBandsintownConfigs.creatorId,
    [creatorId, otherCreatorId, inactiveCreatorId],
  ));
});

beforeEach(async () => {
  mockLogger.warn.mockClear();
  fake.requests.length = 0;
  fake.artists = new Map([
    ["id_15532000", ARTIST],
    ["Animal Future", ARTIST],
    ["id_42", OTHER_ARTIST],
    ["Other Band", OTHER_ARTIST],
  ]);
  fake.outcomes = new Map([
    ["id_15532000", { kind: "events", raw: [rawEvent("139838659", SOON), rawEvent("139838660", LATER)] }],
    ["id_42", { kind: "events", raw: [rawEvent("7", "2096-10-01T20:00:00")] }],
  ]);
  fake.onEvents = undefined;
  signInAs(ownerId);
  platformAppId = config.BANDSINTOWN_APP_ID;
  await Promise.all([wipeCreator(creatorId), wipeCreator(otherCreatorId), wipeCreator(inactiveCreatorId)]);
  await db.delete(creatorPressConfigs).where(eq(creatorPressConfigs.creatorId, creatorId));
  await db.delete(bandsintownEvents).where(inArray(bandsintownEvents.creatorId, [creatorId, otherCreatorId, inactiveCreatorId]));
});

afterAll(async () => {
  await Promise.all([wipeCreator(creatorId), wipeCreator(otherCreatorId), wipeCreator(inactiveCreatorId)]);
  await db.delete(bandsintownEvents).where(inArray(bandsintownEvents.creatorId, [creatorId, otherCreatorId, inactiveCreatorId]));
  await db.delete(calendarEvents).where(eq(calendarEvents.id, calendarEventId));
  await db.delete(creatorPressConfigs).where(eq(creatorPressConfigs.creatorId, creatorId));
  await db.delete(creatorProfiles).where(inArray(creatorProfiles.id, [creatorId, otherCreatorId, inactiveCreatorId]));
  await db.delete(users).where(inArray(users.id, [ownerId, editorId, viewerId, outsiderId, adminId]));
});

// ── A1: config, authz, crypto & redaction ──

describe("authorization matrix across the Bandsintown routes (real DB)", () => {
  const manageRoutes: ReadonlyArray<readonly [string, string, number]> = [
    ["GET", "/bandsintown", 200],
    ["PUT", "/bandsintown", 200],
    ["POST", "/bandsintown/sync", 404],
    ["DELETE", "/bandsintown", 204],
  ];

  const send = async (method: string, path: string): Promise<Response> =>
    request(path, method === "GET" || method === "DELETE" ? { method } : withJson(method, { artistIdentifier: "Animal Future", apiKey: ARTIST_KEY }));

  it.each(manageRoutes)("%s %s refuses an unauthenticated caller with 401", async (method, suffix) => {
    vi.spyOn(auth.api, "getSession").mockResolvedValue(null);

    const res = await send(method, `${baseUrl(creatorId)}${suffix}`);

    expect(res.status).toBe(401);
    expect(fake.requests).toHaveLength(0);
  });

  it.each(manageRoutes)("%s %s refuses a non-member and a viewer with 403", async (method, suffix) => {
    for (const userId of [outsiderId, viewerId]) {
      signInAs(userId);
      const res = await send(method, `${baseUrl(creatorId)}${suffix}`);
      expect(res.status, `${method} ${suffix} as ${userId}`).toBe(403);
    }
    expect(await configRow(creatorId)).toBeUndefined();
    expect(fake.requests).toHaveLength(0);
  });

  it.each(manageRoutes)("%s %s answers 404 for a creator that does not exist", async (method, suffix) => {
    const res = await send(method, `${baseUrl(missingCreatorId)}${suffix}`);

    expect(res.status).toBe(404);
    expect(fake.requests).toHaveLength(0);
  });

  it.each(manageRoutes)("%s %s admits an editor, the owner, and a platform admin", async (method, suffix) => {
    // Nothing is connected yet: a sync of an unconnected creator is a 404 and a disconnect is idempotent.
    const expected = suffix === "/bandsintown/sync" ? 404 : method === "DELETE" ? 204 : 200;
    for (const userId of [editorId, ownerId, adminId]) {
      signInAs(userId);
      const res = await send(method, `${baseUrl(creatorId)}${suffix}`);
      expect(res.status, `${method} ${suffix} as ${userId}`).toBe(expected);
    }
  });

  it("serves public shows without auth to an active creator only", async () => {
    vi.spyOn(auth.api, "getSession").mockResolvedValue(null);

    const res = await request(showsUrl(creatorId));

    expect(res.status).toBe(200);
    expect(await readJson(res)).toEqual({ shows: [], artistUrl: null, lastSyncedAt: null });
  });

  it("resolves the creator by handle and by UUID identically on every route", async () => {
    const saved = await connect(handle, "Animal Future", ARTIST_KEY);
    expect(saved.status).toBe(200);

    const viaHandle = await request(`${baseUrl(handle)}/bandsintown`);
    const viaId = await request(configUrl(creatorId));
    expect(viaHandle.status).toBe(200);
    expect(viaHandle.headers.get("Cache-Control")).toBe("no-store");
    expect(await viaHandle.json()).toEqual(await viaId.json());

    expect((await request(`${baseUrl(handle)}/shows`)).status).toBe(200);
    // The save just synced, so the manual sync on either identifier is inside its cooldown.
    expect((await manualSync(handle)).status).toBe(429);
    expect((await manualSync(creatorId)).status).toBe(429);

    expect((await request(`${baseUrl(handle)}/bandsintown`, { method: "DELETE" })).status).toBe(204);
    expect(await configRow(creatorId)).toBeUndefined();
  });

  it("lets an admin connect an inactive creator but hides its shows from the public route", async () => {
    const saved = await connect(inactiveCreatorId, ARTIST_URL, ARTIST_KEY, adminId);
    expect(saved.status).toBe(200);

    expect((await request(showsUrl(inactiveCreatorId))).status).toBe(404);
    expect((await request(showsUrl(missingCreatorId))).status).toBe(404);
  });

  it("saves an encrypted key, reports only that one is stored, and never echoes the key or app_id", async () => {
    const res = await connect(creatorId, ARTIST_URL, ARTIST_KEY);
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");

    const body = await readJson(res);
    expect(body).toMatchObject({
      connected: true,
      artistIdentifier: "id_15532000",
      artistDisplayName: "Animal Future",
      artistUrl: ARTIST_URL,
      apiKeyConfigured: true,
      lastSyncStatus: "ok",
      upcomingCount: 2,
    });
    expect(JSON.stringify(body)).not.toContain(ARTIST_KEY);
    expect("apiKey" in body).toBe(false);
    expect("encryptedApiKey" in body).toBe(false);

    const row = await configRow(creatorId);
    expect(row?.encryptedApiKey).toMatch(/^enc:v1:/);
    expect(row?.encryptedApiKey).not.toContain(ARTIST_KEY);
    expect(row?.configVersion).toBe(1);
    expect(fake.requests.map((r) => r.appId)).toEqual([ARTIST_KEY, ARTIST_KEY]);
    expect(loggedText()).not.toContain(ARTIST_KEY);
    expect(loggedText()).not.toContain("app_id");
  });

  it("keeps the stored key when apiKey is omitted and re-encrypts when a new key is given", async () => {
    await connect(creatorId, "Animal Future", ARTIST_KEY);
    const first = await configRow(creatorId);

    expect((await connect(creatorId, "Animal Future")).status).toBe(200);
    expect(fake.requests.slice(-2).map((r) => r.appId)).toEqual([ARTIST_KEY, ARTIST_KEY]);
    expect((await configRow(creatorId))?.encryptedApiKey).toBe(first?.encryptedApiKey);
    expect((await configRow(creatorId))?.configVersion).toBe(2);

    expect((await connect(creatorId, "Animal Future", OTHER_KEY)).status).toBe(200);
    expect(fake.requests.slice(-2).map((r) => r.appId)).toEqual([OTHER_KEY, OTHER_KEY]);
    expect((await configRow(creatorId))?.encryptedApiKey).not.toBe(first?.encryptedApiKey);
    expect((await configRow(creatorId))?.configVersion).toBe(3);
  });

  it("rejects apiKey null without a platform fallback and accepts it with one", async () => {
    config.BANDSINTOWN_APP_ID = undefined;
    try {
      const refused = await connect(creatorId, "Animal Future", null);
      expect(refused.status).toBe(400);
      expect(await readJson(refused)).toMatchObject({ error: { code: "VALIDATION_ERROR" } });
      expect(await configRow(creatorId)).toBeUndefined();
      expect(fake.requests).toHaveLength(0);

      config.BANDSINTOWN_APP_ID = "platform-app-id";
      const accepted = await connect(creatorId, "Animal Future", null);
      expect(accepted.status).toBe(200);
      expect(await readJson(accepted)).toMatchObject({
        connected: true,
        apiKeyConfigured: false,
        platformFallbackAvailable: true,
      });
      expect(fake.requests.map((r) => r.appId)).toEqual(["platform-app-id", "platform-app-id"]);
      expect((await configRow(creatorId))?.encryptedApiKey).toBeNull();

      // Omitting the key with nothing stored also lands on the platform fallback.
      expect((await connect(creatorId, "Animal Future")).status).toBe(200);
      expect(fake.requests.slice(-2).map((r) => r.appId)).toEqual(["platform-app-id", "platform-app-id"]);
    } finally {
      config.BANDSINTOWN_APP_ID = platformAppId;
    }
  });

  it("requires a key when none is stored and no platform fallback exists", async () => {
    config.BANDSINTOWN_APP_ID = undefined;
    try {
      const refused = await connect(creatorId, "Animal Future");
      expect(refused.status).toBe(400);
      expect(await readJson(refused)).toMatchObject({ error: { code: "VALIDATION_ERROR", message: expect.stringContaining("API key is required") } });
      expect(fake.requests).toHaveLength(0);
    } finally {
      config.BANDSINTOWN_APP_ID = platformAppId;
    }
  });

  it("returns 409 when a second creator links the same artist under another spelling", async () => {
    expect((await connect(creatorId, "Animal Future", ARTIST_KEY)).status).toBe(200);

    const duplicate = await connect(otherCreatorId, ARTIST_URL, OTHER_KEY, adminId);

    expect(duplicate.status).toBe(409);
    expect(await readJson(duplicate)).toEqual({
      error: { code: "CONFLICT", message: "Another creator is already linked to this Bandsintown artist" },
    });
    expect(await configRow(otherCreatorId)).toBeUndefined();
    expect(await eventRows(otherCreatorId)).toHaveLength(0);
    expect((await connect(otherCreatorId, "id_15532000", OTHER_KEY, adminId)).status).toBe(409);
  });

  it("maps an unknown artist and a rejected key to 400 and an upstream outage to 502, writing nothing", async () => {
    const unknown = await connect(creatorId, "Nobody Here", ARTIST_KEY);
    expect(unknown.status).toBe(400);
    expect(await readJson(unknown)).toMatchObject({ error: { code: "VALIDATION_ERROR", message: BANDSINTOWN_SYNC_ERROR_MESSAGES.artist_not_found } });

    fake.outcomes.set("id_15532000", { kind: "error", code: "invalid_credentials" });
    const rejected = await connect(creatorId, "Animal Future", ARTIST_KEY);
    expect(rejected.status).toBe(400);
    expect(await readJson(rejected)).toMatchObject({ error: { code: "VALIDATION_ERROR", message: BANDSINTOWN_SYNC_ERROR_MESSAGES.invalid_credentials } });

    fake.outcomes.set("id_15532000", { kind: "error", code: "upstream_error" });
    const outage = await connect(creatorId, "Animal Future", ARTIST_KEY);
    expect(outage.status).toBe(502);
    expect(await readJson(outage)).toEqual({ error: { code: "BANDSINTOWN_UPSTREAM_ERROR", message: BANDSINTOWN_SYNC_ERROR_MESSAGES.upstream_error } });

    expect(await configRow(creatorId)).toBeUndefined();
    expect(await eventRows(creatorId)).toHaveLength(0);
    expect(loggedText()).not.toContain("app_id");
  });
});

// ── A2: caching, cooldown, failure policy & races ──

describe("sync, cache replacement and concurrency (real DB)", () => {
  it("populates the cache on save, upserts unchanged rows by id on resync, and deletes removed shows", async () => {
    await connect(creatorId, "Animal Future", ARTIST_KEY);
    const first = await eventRows(creatorId);
    expect(first.map((row) => [row.externalId, row.localDatetime])).toEqual([
      ["139838659", SOON],
      ["139838660", LATER],
    ]);
    expect(first[0]).toMatchObject({
      title: "Show 139838659",
      venueName: "Venue 139838659",
      venueCity: "Fort Collins",
      venueCountry: "United States",
      startsAt: new Date(`${SOON}.000Z`),
      eventUrl: "https://www.bandsintown.com/e/139838659",
      ticketUrl: "https://tickets.example/139838659",
      offerStatus: "available",
      lineup: ["Animal Future"],
    });

    fake.outcomes.set("id_15532000", { kind: "events", raw: [
      rawEvent("139838660", LATER, { title: "Renamed" }),
      rawEvent("139838661", "2096-09-20T19:00:00"),
    ] });
    await makeStale(creatorId);
    const res = await manualSync(creatorId);
    expect(res.status).toBe(200);

    const second = await eventRows(creatorId);
    expect(second.map((row) => row.externalId)).toEqual(["139838660", "139838661"]);
    expect(second[0]?.id).toBe(first[1]?.id);
    expect(second[0]?.title).toBe("Renamed");
    expect(await readJson(res)).toMatchObject({ lastSyncStatus: "ok", lastSyncError: null, upcomingCount: 2 });
  });

  it("treats an empty upstream list as a successful sync that clears the cache", async () => {
    await connect(creatorId, "Animal Future", ARTIST_KEY);
    fake.outcomes.set("id_15532000", { kind: "events", raw: [] });
    await makeStale(creatorId);

    const res = await manualSync(creatorId);

    expect(res.status).toBe(200);
    expect(await eventRows(creatorId)).toHaveLength(0);
    expect(await readJson(res)).toMatchObject({ connected: true, upcomingCount: 0, lastSyncStatus: "ok" });
  });

  it("rolls the whole replace back when a row violates the cache table's CHECK constraint", async () => {
    await connect(creatorId, "Animal Future", ARTIST_KEY);
    const before = await eventRows(creatorId);
    const shape = { title: "t", description: "", venueName: "v", venueCity: "", venueRegion: "", venueCountry: "", venueType: "Venue", eventUrl: null, ticketUrl: null, offerStatus: null, lineup: [] };
    // A client that bypassed sanitization is exactly what the DB constraint is the last line against.
    fake.outcomes.set("id_15532000", {
      kind: "events",
      unsanitized: true,
      raw: [
        { ...shape, id: "139838659", localDatetime: "2096-09-09T20:00:00", startsAt: new Date("2096-09-09T20:00:00Z") },
        { ...shape, id: "bad", localDatetime: "2096-13-45T99:99:99", startsAt: new Date("2096-09-09T20:00:00Z") },
      ],
    });
    await makeStale(creatorId);

    const res = await manualSync(creatorId);

    expect(res.status).toBe(500);
    expect(await eventRows(creatorId)).toEqual(before);
    expect(await configRow(creatorId)).toMatchObject({ lastSyncStatus: "ok", lastSyncError: null });
  });

  it("refuses a manual sync inside the cooldown with 429 and Retry-After", async () => {
    await connect(creatorId, "Animal Future", ARTIST_KEY);

    const res = await manualSync(creatorId);

    expect(res.status).toBe(429);
    const retryAfter = Number(res.headers.get("Retry-After"));
    expect(retryAfter).toBeGreaterThanOrEqual(1);
    expect(retryAfter).toBeLessThanOrEqual(60);
    expect(await readJson(res)).toMatchObject({
      error: { code: "RATE_LIMIT_EXCEEDED", details: { retryAfterSeconds: retryAfter } },
    });
    // The refused call never reached upstream.
    expect(fake.requests).toHaveLength(2);
  });

  it("returns 404 for a manual sync of a creator that is not connected", async () => {
    expect((await manualSync(creatorId)).status).toBe(404);
    expect(fake.requests).toHaveLength(0);
  });

  it("keeps cached shows and lastSyncedAt across an upstream failure and records the fixed error", async () => {
    await connect(creatorId, "Animal Future", ARTIST_KEY);
    const cached = await eventRows(creatorId);
    const syncedAt = (await configRow(creatorId))?.lastSyncedAt;
    fake.outcomes.set("id_15532000", { kind: "error", code: "rate_limited" });
    await makeStale(creatorId);

    const res = await manualSync(creatorId);

    expect(res.status).toBe(502);
    expect(await readJson(res)).toEqual({ error: { code: "BANDSINTOWN_UPSTREAM_ERROR", message: BANDSINTOWN_SYNC_ERROR_MESSAGES.rate_limited } });
    const after = await configRow(creatorId);
    expect(await eventRows(creatorId)).toEqual(cached);
    expect(after?.lastSyncStatus).toBe("error");
    expect(after?.lastSyncError).toBe(BANDSINTOWN_SYNC_ERROR_MESSAGES.rate_limited);
    expect(after?.lastSyncedAt?.getTime()).toBe(syncedAt?.getTime());
    expect(after?.lastSyncAttemptAt?.getTime()).toBeGreaterThan(Date.now() - 5_000);
    expect(mockLogger.warn.mock.calls.map(([context]) => (context as { code?: string }).code)).toContain("rate_limited");
    expect(loggedText()).not.toContain("app_id");
  });

  it("records a decrypt failure on the stored key without touching cached shows", async () => {
    await connect(creatorId, "Animal Future", ARTIST_KEY);
    const cached = await eventRows(creatorId);
    // A well-formed envelope sealed for another creator: the creator-bound AAD check fails.
    await db.update(creatorBandsintownConfigs)
      .set({ encryptedApiKey: encryptBandsintownApiKey(ARTIST_KEY, otherCreatorId, config) })
      .where(eq(creatorBandsintownConfigs.creatorId, creatorId));
    await makeStale(creatorId);

    const res = await manualSync(creatorId);

    expect(res.status).toBe(500);
    expect(await readJson(res)).toEqual({ error: { code: "BANDSINTOWN_KEY_DECRYPT_FAILED", message: expect.stringContaining("could not be decrypted") } });
    expect(await eventRows(creatorId)).toEqual(cached);
    expect(await configRow(creatorId)).toMatchObject({
      lastSyncStatus: "error",
      lastSyncError: BANDSINTOWN_SYNC_ERROR_MESSAGES.decrypt_failed,
      configVersion: 1,
    });
    // The key never decrypted, so no upstream request was made.
    expect(fake.requests).toHaveLength(2);
    expect(mockLogger.warn.mock.calls.some(([context]) => (context as { event?: string }).event === "bandsintown_key_unreadable")).toBe(true);
    expect(loggedText()).not.toContain(ARTIST_KEY);
  });

  it("lets exactly one of two concurrent manual syncs claim the work", async () => {
    await connect(creatorId, "Animal Future", ARTIST_KEY);
    await makeStale(creatorId);
    const gate = eventsGate();

    const first = manualSync(creatorId);
    await gate.entered;

    const second = await manualSync(creatorId);

    expect(second.status).toBe(429);

    gate.release();
    expect((await first).status).toBe(200);
    expect(fake.requests.filter((r) => r.path === "events")).toHaveLength(2);
  });

  it("writes nothing when the creator is disconnected while a sync is in flight", async () => {
    await connect(creatorId, "Animal Future", ARTIST_KEY);
    await makeStale(creatorId);
    const gate = eventsGate();

    const inFlight = manualSync(creatorId);
    await gate.entered;

    expect((await request(configUrl(creatorId), { method: "DELETE" })).status).toBe(204);

    gate.release();
    const settled = await inFlight;

    expect(settled.status).toBe(409);
    expect(await readJson(settled)).toEqual({ error: { code: "CONFLICT", message: "Bandsintown configuration changed while syncing — please retry" } });
    expect(await configRow(creatorId)).toBeUndefined();
    expect(await eventRows(creatorId)).toHaveLength(0);
  });

  it("refuses a stale sync that would overwrite the cache of a newly saved artist", async () => {
    await connect(creatorId, "Animal Future", ARTIST_KEY);
    await makeStale(creatorId);
    const gate = eventsGate();

    const inFlight = manualSync(creatorId);
    await gate.entered;

    // The manager re-links the creator to another artist while the old sync is upstream.
    expect((await connect(creatorId, "Other Band", OTHER_KEY)).status).toBe(200);

    gate.release();
    const settled = await inFlight;

    expect(settled.status).toBe(409);
    expect(await configRow(creatorId)).toMatchObject({ artistIdentifier: "id_42", configVersion: 2, lastSyncStatus: "ok" });
    expect(await eventRows(creatorId).then((rows) => rows.map((row) => row.externalId))).toEqual(["7"]);
  });

  it("disconnect clears the config, the shows and the public response, and is idempotent", async () => {
    await connect(creatorId, "Animal Future", ARTIST_KEY);

    expect((await request(configUrl(creatorId), { method: "DELETE" })).status).toBe(204);
    expect(await configRow(creatorId)).toBeUndefined();
    expect(await eventRows(creatorId)).toHaveLength(0);
    expect(await request(showsUrl(creatorId)).then(readJson)).toEqual({ shows: [], artistUrl: null, lastSyncedAt: null });
    expect((await request(configUrl(creatorId), { method: "DELETE" })).status).toBe(204);
  });
});

// ── Background refresh ──

describe("handleBandsintownRefresh (real DB)", () => {
  it("refreshes stale creators, skips fresh and inactive ones, and continues past per-creator failures", async () => {
    await connect(creatorId, "Animal Future", ARTIST_KEY);
    await connect(otherCreatorId, "Other Band", OTHER_KEY, adminId);
    await seedConnection({
      creatorId: inactiveCreatorId,
      artistIdentifier: "id_999",
      encryptedApiKey: encryptBandsintownApiKey(ARTIST_KEY, inactiveCreatorId, config),
      lastSyncAttemptAt: new Date(Date.now() - 3 * 3600 * 1000),
    });
    // creator: stale and upstream rate limited -> failure recorded, batch continues.
    fake.outcomes.set("id_15532000", { kind: "error", code: "rate_limited" });
    await makeStale(creatorId);
    const freshAttempt = (await configRow(otherCreatorId))?.lastSyncAttemptAt;

    const summary = await handleBandsintownRefresh();

    expect(summary).toEqual({ skipped: false, selected: 1, synced: 0, bypassed: 0, failed: 1 });
    expect(await configRow(creatorId)).toMatchObject({ lastSyncStatus: "error", lastSyncError: BANDSINTOWN_SYNC_ERROR_MESSAGES.rate_limited });
    expect((await configRow(otherCreatorId))?.lastSyncAttemptAt?.getTime()).toBe(freshAttempt?.getTime());
    expect(fake.requests.filter((r) => r.segment === "id_999")).toHaveLength(0);
    expect(mockLogger.warn.mock.calls.map(([context]) => (context as { event?: string }).event)).toContain("bandsintown_refresh_creator_failed");
  });

  it("resyncs a stale creator successfully and treats a concurrent reconfiguration as a skip", async () => {
    await connect(creatorId, "Animal Future", ARTIST_KEY);
    await makeStale(creatorId);

    expect(await handleBandsintownRefresh()).toEqual({ skipped: false, selected: 1, synced: 1, bypassed: 0, failed: 0 });
    expect(await configRow(creatorId)).toMatchObject({ lastSyncStatus: "ok" });

    await makeStale(creatorId);
    const gate = eventsGate();
    const inFlight = handleBandsintownRefresh();
    await gate.entered;
    expect((await connect(creatorId, "Other Band", OTHER_KEY)).status).toBe(200);
    gate.release();

    expect(await inFlight).toEqual({ skipped: false, selected: 1, synced: 0, bypassed: 1, failed: 0 });
    expect(await eventRows(creatorId).then((rows) => rows.map((row) => row.externalId))).toEqual(["7"]);
  });

  it("is non-reentrant: a second run while one is in flight returns at once and touches nothing", async () => {
    await connect(creatorId, "Animal Future", ARTIST_KEY);
    await makeStale(creatorId);
    const gate = eventsGate();

    const first = handleBandsintownRefresh();
    await gate.entered;

    const before = fake.requests.length;
    const second = await handleBandsintownRefresh();

    expect(second).toEqual({ skipped: true, selected: 0, synced: 0, bypassed: 0, failed: 0 });
    expect(fake.requests.length).toBe(before);

    gate.release();
    expect(await first).toMatchObject({ skipped: false, selected: 1, synced: 1 });
  });
});

// ── A3: press page ──

describe("press page live dates (real DB)", () => {
  it("returns formatted live dates from the venue-local date, with the artist page as the live-dates link", async () => {
    await db.insert(creatorPressConfigs).values({ creatorId, content: savedPressContent });
    await connect(creatorId, "Animal Future", ARTIST_KEY);

    const res = await request(`${baseUrl(creatorId)}/press`);

    expect(res.status).toBe(200);
    const body = await readJson(res);
    expect(body.liveDates).toEqual([
      {
        id: expect.any(String),
        dateTime: SOON,
        dateLabel: "Aug 15, 2096",
        venue: "Venue 139838659",
        city: "Fort Collins, CO, United States",
        ticketUrl: "https://tickets.example/139838659",
        ctaLabel: "Tickets",
      },
      expect.objectContaining({ dateTime: LATER, dateLabel: "Sep 2, 2096", ctaLabel: "Tickets" }),
    ]);
    expect((body.content as Record<string, unknown>).liveDatesUrl).toBe(ARTIST_URL);
  });

  it("labels a Bandsintown event page as RSVP when there is no ticket offer", async () => {
    await db.insert(creatorPressConfigs).values({ creatorId, content: savedPressContent });
    fake.outcomes.set("id_15532000", { kind: "events", raw: [rawEvent("139838659", SOON, { offers: [] })] });
    await connect(creatorId, "Animal Future", ARTIST_KEY);

    const body = await request(`${baseUrl(creatorId)}/press`).then(readJson);

    expect(body.liveDates).toEqual([expect.objectContaining({ ticketUrl: "https://www.bandsintown.com/e/139838659", ctaLabel: "RSVP" })]);
  });

  it("keeps an explicit live-dates URL and omits live dates for an unconnected creator", async () => {
    await db.insert(creatorPressConfigs).values({
      creatorId,
      content: { ...savedPressContent, template: "B", liveDatesUrl: "https://animalfuture.example/shows" },
    });

    const res = await request(`${baseUrl(creatorId)}/press`);

    expect(res.status).toBe(200);
    const body = await readJson(res);
    expect(body.liveDates).toEqual([]);
    expect((body.content as Record<string, unknown>).liveDatesUrl).toBe("https://animalfuture.example/shows");
  });

  it("still returns 404 when the press page is not enabled or the creator is inactive or missing", async () => {
    await db.insert(creatorPressConfigs).values({ creatorId, content: { ...savedPressContent, enabled: false } });

    expect((await request(`${baseUrl(creatorId)}/press`)).status).toBe(404);
    expect((await request(`${baseUrl(inactiveCreatorId)}/press`)).status).toBe(404);
    expect((await request(`${baseUrl(missingCreatorId)}/press`)).status).toBe(404);
  });
});

// ── A4: creator public shows ──

describe("public creator shows (real DB)", () => {
  it("returns ordered upcoming shows for an active creator and empty arrays when unconnected", async () => {
    expect(await request(showsUrl(creatorId)).then(readJson)).toEqual({ shows: [], artistUrl: null, lastSyncedAt: null });

    await connect(creatorId, "Animal Future", ARTIST_KEY);
    fake.outcomes.set("id_15532000", { kind: "events", raw: [
      rawEvent("past", "2000-01-01T20:00:00"),
      rawEvent("b", LATER),
      rawEvent("a", SOON),
    ] });
    await makeStale(creatorId);
    expect((await manualSync(creatorId)).status).toBe(200);

    const body = await request(showsUrl(creatorId)).then(readJson);
    expect(body.shows).toMatchObject([
      { localDatetime: SOON, ticketUrl: "https://tickets.example/a", venueCity: "Fort Collins" },
      { localDatetime: LATER, ticketUrl: "https://tickets.example/b" },
    ]);
    expect((body.shows as Array<{ id: string; title: string }>).map((show) => show.title)).toEqual(["Show a", "Show b"]);
    expect(body.artistUrl).toBe(ARTIST_URL);
    expect(body.lastSyncedAt).toEqual(expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/));
  });

  it("returns 404 for an inactive or missing creator", async () => {
    expect((await request(showsUrl(inactiveCreatorId))).status).toBe(404);
    expect((await request(showsUrl(missingCreatorId))).status).toBe(404);
  });
});

// ── A5: landing "Coming Up" merge ──

describe("landing upcoming events merge (real DB)", () => {
  it("merges calendar events and active creators' shows chronologically up to the limit", async () => {
    const dayAfterTomorrow = dateInDays(2);
    fake.outcomes.set("id_15532000", { kind: "events", raw: [rawEvent("soon", `${dayAfterTomorrow}T19:00:00`)] });
    await connect(creatorId, "Animal Future", ARTIST_KEY);

    const all = await request("/api/events/upcoming?limit=20").then(readJson);
    const allItems = all.items as Array<Record<string, unknown>>;
    const ours = allItems.filter((item) => item.creatorId === creatorId);
    expect(ours).toHaveLength(2);
    const [first, second] = ours as [Record<string, unknown>, Record<string, unknown>];
    expect(first).toMatchObject({
      source: "bandsintown",
      title: "Show soon",
      eventType: "show",
      endAt: null,
      reminded: false,
      creatorId,
      creatorName: "Bandsintown creator",
      location: "Fort Collins, CO, United States",
      ticketUrl: "https://tickets.example/soon",
      externalUrl: "https://www.bandsintown.com/e/soon",
      localDatetime: `${dayAfterTomorrow}T19:00:00`,
      startAt: `${dayAfterTomorrow}T19:00:00.000Z`,
    });
    expect(second).toMatchObject({ source: "calendar", id: calendarEventId, title: "Platform calendar show", reminded: false });
    expect(String(first.startAt) < String(second.startAt)).toBe(true);
    for (let i = 1; i < allItems.length; i++) {
      expect(String(allItems[i - 1]?.startAt) <= String(allItems[i]?.startAt)).toBe(true);
    }

    const limited = await request("/api/events/upcoming?limit=1").then(readJson);
    expect(limited.items).toHaveLength(1);
    expect((limited.items as Array<Record<string, unknown>>)[0]).toEqual(allItems[0]);
  });

  it("excludes shows of inactive creators and refuses a reminder on a Bandsintown show id", async () => {
    await connect(creatorId, "Animal Future", ARTIST_KEY);
    await connect(inactiveCreatorId, "Other Band", ARTIST_KEY, adminId);
    expect(await eventRows(inactiveCreatorId)).toHaveLength(1);

    const items = await request("/api/events/upcoming").then(readJson).then((body) => body.items as Array<Record<string, unknown>>);

    expect(items.some((item) => item.creatorId === inactiveCreatorId)).toBe(false);
    expect(items.some((item) => item.creatorId === creatorId && item.source === "bandsintown")).toBe(true);

    const showId = (await eventRows(creatorId))[0]?.id ?? "";
    const remind = await request(`/api/events/upcoming/${showId}/remind`, { method: "POST" });
    expect(remind.status).toBe(404);
  });
});
