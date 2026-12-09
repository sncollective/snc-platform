import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { eq, inArray, like } from "drizzle-orm";
import { Hono } from "hono";

import { auth } from "../../src/auth/auth.js";
import { db } from "../../src/db/connection.js";
import { creatorMembers, creatorProfiles } from "../../src/db/schema/creator.schema.js";
import { simulcastDestinations } from "../../src/db/schema/streaming.schema.js";
import { userRoles, users } from "../../src/db/schema/user.schema.js";
import { errorHandler } from "../../src/middleware/error-handler.js";
import { simulcastRoutes } from "../../src/routes/simulcast.routes.js";
import { streamingRoutes } from "../../src/routes/streaming.routes.js";
import { getActiveSimulcastUrls } from "../../src/services/simulcast.js";

// The simulcast destination address guard against real PostgreSQL, through the real
// routes: a patch is checked against the platform / RTMP URL pair the row will hold,
// and a refused patch or create leaves the table as it was. Only the session lookup
// and the address resolver are replaced.

const mockLookup = vi.hoisted(() => vi.fn());
vi.mock("node:dns/promises", () => ({ lookup: mockLookup }));

const ownerId = randomUUID();
const outsiderId = randomUUID();
const adminId = randomUUID();
const creatorId = randomUUID();
const otherCreatorId = randomUUID();
const RUN_LABEL_PREFIX = "Simulcast guard ";
const RUN_LABEL = `${RUN_LABEL_PREFIX}${randomUUID()}`;

const PUBLIC = [{ address: "93.184.216.34", family: 4 }];
const LOOPBACK = [{ address: "127.0.0.1", family: 4 }];
const PRIVATE = [{ address: "10.0.0.5", family: 4 }];

const TWITCH_URL = "rtmp://live.twitch.tv/app";
const OFF_DOMAIN_URL = "rtmp://stream.example.com/live";

const DOMAIN_MESSAGE = "Built-in simulcast platforms must use their approved RTMP ingest domain";
const HOST_MESSAGE = "RTMP destination host must resolve to a public address";

const signInAs = (userId: string): void => {
  const now = new Date();
  vi.spyOn(auth.api, "getSession").mockResolvedValue({
    user: {
      id: userId,
      name: "Simulcast guard test user",
      email: `simulcast-${userId}@example.test`,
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
app.route("/api/simulcast", simulcastRoutes);
app.route("/api/streaming", streamingRoutes);

const withJson = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

const patchCreatorDestination = async (
  targetCreatorId: string,
  destId: string,
  body: unknown,
): Promise<Response> =>
  app.request(
    `/api/streaming/simulcast/${targetCreatorId}/${destId}`,
    withJson("PATCH", body),
  );

const createCreatorDestination = async (
  targetCreatorId: string,
  body: unknown,
): Promise<Response> =>
  app.request(`/api/streaming/simulcast/${targetCreatorId}`, withJson("POST", body));

const patchPlatformDestination = async (destId: string, body: unknown): Promise<Response> =>
  app.request(`/api/simulcast/${destId}`, withJson("PATCH", body));

const insertDestination = (values: {
  platform: string;
  rtmpUrl: string;
  creatorId: string | null;
  streamKey: string;
  isActive?: boolean;
}): Promise<string> =>
  db
    .insert(simulcastDestinations)
    .values({
      id: randomUUID(),
      label: RUN_LABEL,
      ...values,
    })
    .returning({ id: simulcastDestinations.id })
    .then(([row]) => row?.id ?? "");

/**
 * Remove every destination this file has ever written. Platform destinations carry no
 * creator, so nothing cascades them: an interrupted earlier run can leave them behind.
 */
const deleteDestinationsWrittenByThisFile = async (): Promise<void> => {
  await db
    .delete(simulcastDestinations)
    .where(like(simulcastDestinations.label, `${RUN_LABEL_PREFIX}%`));
};

/** Platform and RTMP URL stored for a destination, or undefined when it does not exist. */
const storedPairOf = async (
  destId: string,
): Promise<{ platform: string; rtmpUrl: string } | undefined> => {
  const [row] = await db
    .select({ platform: simulcastDestinations.platform, rtmpUrl: simulcastDestinations.rtmpUrl })
    .from(simulcastDestinations)
    .where(eq(simulcastDestinations.id, destId));
  return row === undefined ? undefined : { platform: row.platform, rtmpUrl: row.rtmpUrl };
};

const destinationCount = async (targetCreatorId: string): Promise<number> => {
  const rows = await db
    .select({ id: simulcastDestinations.id })
    .from(simulcastDestinations)
    .where(eq(simulcastDestinations.creatorId, targetCreatorId));
  return rows.length;
};

/** A service refusal names its reason; it is raised after the request schema accepted the body. */
const expectRefusal = async (res: Response, message: string): Promise<void> => {
  expect(res.status).toBe(400);
  expect(await res.json()).toEqual({ error: { code: "VALIDATION_ERROR", message } });
};

/** A request-schema refusal carries only input-safe field paths. */
const expectSchemaRefusal = async (res: Response, path: string): Promise<void> => {
  expect(res.status).toBe(400);
  const body = await res.json();
  expect(body.error.code).toBe("VALIDATION_ERROR");
  expect(body.error.details.length).toBeGreaterThan(0);
  expect(body.error.details.every((detail: { path: string[] }) => detail.path.join(".") === path)).toBe(true);
};

let twitchDestId: string;
let customDestId: string;
let foreignDestId: string;
let platformDestId: string;

beforeAll(async () => {
  await deleteDestinationsWrittenByThisFile();

  const now = new Date();
  await db.insert(users).values(
    [ownerId, outsiderId, adminId].map((id) => ({
      id,
      name: "Simulcast guard test user",
      email: `simulcast-${id}@example.test`,
      emailVerified: true,
      createdAt: now,
      updatedAt: now,
    })),
  );
  await db.insert(creatorProfiles).values([
    { id: creatorId, displayName: "Simulcast guard creator" },
    { id: otherCreatorId, displayName: "Simulcast guard other creator" },
  ]);
  await db.insert(creatorMembers).values({ creatorId, userId: ownerId, role: "owner" });
  await db.insert(userRoles).values({ userId: adminId, role: "admin" });
});

beforeEach(async () => {
  mockLookup.mockResolvedValue(PUBLIC);
  await db.delete(simulcastDestinations).where(eq(simulcastDestinations.label, RUN_LABEL));

  // Two destinations for the creator, one for another creator, one for the platform.
  twitchDestId = await insertDestination({
    creatorId,
    platform: "twitch",
    rtmpUrl: TWITCH_URL,
    streamKey: "live_twitch_key",
  });
  customDestId = await insertDestination({
    creatorId,
    platform: "custom",
    rtmpUrl: OFF_DOMAIN_URL,
    streamKey: "custom_key",
  });
  foreignDestId = await insertDestination({
    creatorId: otherCreatorId,
    platform: "twitch",
    rtmpUrl: TWITCH_URL,
    streamKey: "live_foreign_key",
  });
  platformDestId = await insertDestination({
    creatorId: null,
    platform: "twitch",
    rtmpUrl: TWITCH_URL,
    streamKey: "live_platform_key",
  });
});

afterAll(async () => {
  await deleteDestinationsWrittenByThisFile();
  // Member and destination rows cascade from the profile; roles cascade from the user.
  await db.delete(creatorProfiles).where(inArray(creatorProfiles.id, [creatorId, otherCreatorId]));
  await db.delete(users).where(inArray(users.id, [ownerId, outsiderId, adminId]));
});

describe("creator destinations keep a guarded platform / URL pair (real DB)", () => {
  it("refuses a URL-only patch that moves a Twitch destination off its ingest domain", async () => {
    signInAs(ownerId);

    const res = await patchCreatorDestination(creatorId, twitchDestId, { rtmpUrl: OFF_DOMAIN_URL });

    await expectRefusal(res, DOMAIN_MESSAGE);
    expect(await storedPairOf(twitchDestId)).toEqual({ platform: "twitch", rtmpUrl: TWITCH_URL });
    expect(mockLookup).not.toHaveBeenCalled();
  });

  it("refuses a platform-only patch that puts Twitch on a URL outside its domain", async () => {
    signInAs(ownerId);

    const res = await patchCreatorDestination(creatorId, customDestId, { platform: "twitch" });

    await expectRefusal(res, DOMAIN_MESSAGE);
    expect(await storedPairOf(customDestId)).toEqual({ platform: "custom", rtmpUrl: OFF_DOMAIN_URL });
    expect(mockLookup).not.toHaveBeenCalled();
  });

  it("refuses a new URL that resolves to a private address, even after switching the platform", async () => {
    signInAs(ownerId);

    // Switching the platform alone leaves a public URL in place, so it is legitimate.
    const switched = await patchCreatorDestination(creatorId, twitchDestId, { platform: "custom" });
    expect(switched.status).toBe(200);
    expect(mockLookup).not.toHaveBeenCalled();

    mockLookup.mockResolvedValue(PRIVATE);
    const res = await patchCreatorDestination(creatorId, twitchDestId, { rtmpUrl: OFF_DOMAIN_URL });

    await expectRefusal(res, HOST_MESSAGE);
    expect(await storedPairOf(twitchDestId)).toEqual({ platform: "custom", rtmpUrl: TWITCH_URL });
  });

  it("stores a new URL whose host resolves publicly", async () => {
    signInAs(ownerId);
    const nextUrl = "rtmp://stream.example.net:1935/live";

    const res = await patchCreatorDestination(creatorId, customDestId, { rtmpUrl: nextUrl });

    expect(res.status).toBe(200);
    expect(mockLookup).toHaveBeenCalledWith("stream.example.net", expect.objectContaining({ all: true }));
    expect(await storedPairOf(customDestId)).toEqual({ platform: "custom", rtmpUrl: nextUrl });
  });

  it("refuses to create a destination whose host resolves to a private address", async () => {
    signInAs(ownerId);
    mockLookup.mockResolvedValue(LOOPBACK);

    const res = await createCreatorDestination(creatorId, {
      platform: "custom",
      label: "Loopback",
      rtmpUrl: "rtmp://127.0.0.1.nip.io/live",
      streamKey: "live_key",
    });

    await expectRefusal(res, HOST_MESSAGE);
    expect(await destinationCount(creatorId)).toBe(2);
  });

  it("refuses to create a destination with a non-canonical address before consulting the resolver", async () => {
    signInAs(ownerId);

    const res = await createCreatorDestination(creatorId, {
      platform: "custom",
      label: "Short form",
      rtmpUrl: "rtmp://127.1/app",
      streamKey: "live_key",
    });

    await expectSchemaRefusal(res, "rtmpUrl");
    expect(mockLookup).not.toHaveBeenCalled();
    expect(await destinationCount(creatorId)).toBe(2);
  });
});

describe("destination patches stay inside their tenant (real DB)", () => {
  it("refuses a caller outside the creator's team before resolving anything", async () => {
    signInAs(outsiderId);

    const res = await patchCreatorDestination(creatorId, twitchDestId, { rtmpUrl: OFF_DOMAIN_URL });

    expect(res.status).toBe(403);
    expect(mockLookup).not.toHaveBeenCalled();
    expect(await storedPairOf(twitchDestId)).toEqual({ platform: "twitch", rtmpUrl: TWITCH_URL });
  });

  it("treats another creator's destination as missing", async () => {
    signInAs(ownerId);

    const res = await patchCreatorDestination(creatorId, foreignDestId, { rtmpUrl: TWITCH_URL });

    expect(res.status).toBe(404);
    expect(mockLookup).not.toHaveBeenCalled();
    expect(await storedPairOf(foreignDestId)).toEqual({ platform: "twitch", rtmpUrl: TWITCH_URL });
  });

  it("treats an unknown destination as missing", async () => {
    signInAs(ownerId);

    const res = await patchCreatorDestination(creatorId, randomUUID(), { rtmpUrl: TWITCH_URL });

    expect(res.status).toBe(404);
    expect(mockLookup).not.toHaveBeenCalled();
  });
});

describe("platform destinations (real DB)", () => {
  it("refuses a URL-only patch that moves a platform destination off its ingest domain", async () => {
    signInAs(adminId);

    const res = await patchPlatformDestination(platformDestId, { rtmpUrl: OFF_DOMAIN_URL });

    await expectRefusal(res, DOMAIN_MESSAGE);
    expect(await storedPairOf(platformDestId)).toEqual({ platform: "twitch", rtmpUrl: TWITCH_URL });
  });

  it("stays closed to non-admins", async () => {
    signInAs(ownerId);

    const res = await patchPlatformDestination(platformDestId, { rtmpUrl: OFF_DOMAIN_URL });

    expect(res.status).toBe(403);
    expect(await storedPairOf(platformDestId)).toEqual({ platform: "twitch", rtmpUrl: TWITCH_URL });
  });
});

describe("forward destinations (real DB)", () => {
  it("does not hand SRS a stored destination that fails the address guard", async () => {
    await insertDestination({
      creatorId,
      platform: "custom",
      rtmpUrl: OFF_DOMAIN_URL,
      streamKey: "key_good",
      isActive: true,
    });
    await insertDestination({
      creatorId,
      platform: "custom",
      rtmpUrl: "rtmp://127.1/app",
      streamKey: "key_loopback",
      isActive: true,
    });
    await insertDestination({
      creatorId,
      platform: "twitch",
      rtmpUrl: OFF_DOMAIN_URL,
      streamKey: "key_off_domain",
      isActive: true,
    });

    const urls = await getActiveSimulcastUrls(creatorId);

    expect(urls).toEqual([`${OFF_DOMAIN_URL}/key_good`]);
  });
});
