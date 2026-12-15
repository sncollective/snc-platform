import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { and, eq, inArray, like, ne } from "drizzle-orm";
import { Hono } from "hono";

import { auth } from "../../src/auth/auth.js";
import { config } from "../../src/config.js";
import { db, sql } from "../../src/db/connection.js";
import { creatorMembers, creatorProfiles } from "../../src/db/schema/creator.schema.js";
import { simulcastDestinations } from "../../src/db/schema/streaming.schema.js";
import { userRoles, users } from "../../src/db/schema/user.schema.js";
import {
  encryptSimulcastStreamKey,
  readStoredSimulcastStreamKey,
} from "../../src/lib/simulcast-crypto.js";
import { errorHandler } from "../../src/middleware/error-handler.js";
import { simulcastRoutes } from "../../src/routes/simulcast.routes.js";
import { streamingConnectRoutes } from "../../src/routes/streaming-connect.routes.js";
import { streamingRoutes } from "../../src/routes/streaming.routes.js";
import { getActiveSimulcastUrls } from "../../src/services/simulcast.js";
import { runSimulcastKeyBackfill } from "../../src/services/simulcast-key-backfill.js";
import { startTwitchConnect } from "../../src/services/streaming-connect.js";

// The simulcast destination address guard against real PostgreSQL, through the real
// routes: a patch is checked against the platform / RTMP URL pair the row will hold,
// and a refused patch or create leaves the table as it was. Only the session lookup
// and the address resolver are replaced.
//
// The same routes then carry the storage contract for third-party stream keys: a
// create, a patch, and an OAuth auto-create persist an authenticated envelope and
// never plaintext; a response exposes at most the policy-derived prefix; a row whose
// key cannot be read is isolated rather than failing its list, patch, or delete; a
// legacy row still reads and forwards until the backfill encrypts it.

// ── Captured logs ──

/** Stands in for pino, so a test can read everything the modules under test logged. */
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
app.route("/api/streaming/connect", streamingConnectRoutes);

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
  /** Omit to generate one; pass it when the stored key must be sealed for this row's id. */
  id?: string;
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

/** Flip the low bit of the first ciphertext byte, keeping a well-formed envelope. */
const flipFirstCiphertextBit = (envelope: string): string => {
  const parts = envelope.split(":");
  const ciphertext = Buffer.from(parts[4] ?? "", "base64url");
  ciphertext[0] = (ciphertext[0] ?? 0) ^ 1;
  parts[4] = ciphertext.toString("base64url");
  return parts.join(":");
};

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

/** The stored credential of a destination, or undefined when it does not exist. */
const storedKeyOf = async (destId: string): Promise<string | undefined> =>
  db
    .select({ streamKey: simulcastDestinations.streamKey })
    .from(simulcastDestinations)
    .where(eq(simulcastDestinations.id, destId))
    .then(([row]) => row?.streamKey);

/** What the service would make of a stored credential, read with the running key. */
const readStored = (storedValue: string, destId: string): unknown =>
  readStoredSimulcastStreamKey(storedValue, destId, config);

/** Seal a key for a row that already has its id. */
const sealFor = (destId: string, streamKey: string): string =>
  encryptSimulcastStreamKey(streamKey, destId, config);

/** A JSON list body, narrowed to the fields the key-storage tests read. */
type ListedDestination = { id: string; label: string; streamKeyPrefix: string };

/** The creator's destinations as the list route returns them. The query has no order; callers look rows up by id. */
const listCreatorDestinationRows = async (): Promise<ListedDestination[]> => {
  const res = await app.request(`/api/streaming/simulcast/${creatorId}`);
  expect(res.status).toBe(200);
  return ((await res.json()) as { destinations: ListedDestination[] }).destinations;
};

const listedPrefix = (rows: readonly ListedDestination[], destId: string): string | undefined =>
  rows.find((row) => row.id === destId)?.streamKeyPrefix;

/** Run the backfill over named destinations only: the rest of a shared database is not this test's to rewrite. */
const backfill = (mode: "apply" | "check", destinationIds: readonly string[]) =>
  runSimulcastKeyBackfill(mode, { destinationIds });

/** The `simulcast_key_unreadable` events logged so far, as the service emitted them. */
const unreadableKeyLogs = (): unknown[] =>
  mockLogger.warn.mock.calls
    .map(([context]) => context)
    .filter((context) => (context as { event?: string }).event === "simulcast_key_unreadable");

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
  // Rows an earlier run or test of this file left behind, then anything else this
  // file ever attached to its creator (renamed rows, auto-created ones).
  await db.delete(simulcastDestinations).where(like(simulcastDestinations.label, `${RUN_LABEL_PREFIX}%`));
  await db
    .delete(simulcastDestinations)
    .where(and(eq(simulcastDestinations.creatorId, creatorId), ne(simulcastDestinations.label, RUN_LABEL)));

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

describe("third-party stream keys are stored as authenticated envelopes (real DB)", () => {
  // 21 and 23 characters: the policy exposes their first eight, which differ.
  const CREATOR_KEY = "creator_secret_key_one";
  const ROTATED_KEY = "rotated_secret_key_two";

  const createCustomDestination = async (
    streamKey: string,
  ): Promise<{ status: number; id: string; label: string; prefix: string }> => {
    const label = `${RUN_LABEL_PREFIX}created ${randomUUID()}`;
    const res = await createCreatorDestination(creatorId, {
      platform: "custom",
      label,
      rtmpUrl: OFF_DOMAIN_URL,
      streamKey,
    });
    const body = (await res.json()) as { destination: ListedDestination };
    return {
      status: res.status,
      id: body.destination?.id ?? "",
      label,
      prefix: body.destination?.streamKeyPrefix ?? "",
    };
  };

  it("persists an envelope on create and on a key-changing patch, and never plaintext", async () => {
    signInAs(ownerId);

    const created = await createCustomDestination(CREATOR_KEY);

    expect(created.status).toBe(201);
    // Eight characters of a longer key, and no key property, in the response.
    expect(created.prefix).toBe("creator_");
    const storedOnCreate = await storedKeyOf(created.id);
    expect(storedOnCreate).toMatch(/^enc:v1:/);
    expect(storedOnCreate).not.toContain(CREATOR_KEY);
    expect(readStored(storedOnCreate ?? "", created.id)).toEqual({ ok: true, value: CREATOR_KEY });

    const patch = await patchCreatorDestination(creatorId, created.id, { streamKey: ROTATED_KEY });

    expect(patch.status).toBe(200);
    expect(await patch.text()).not.toContain(ROTATED_KEY);
    const storedAfterPatch = await storedKeyOf(created.id);
    expect(storedAfterPatch).toMatch(/^enc:v1:/);
    expect(storedAfterPatch).not.toContain(ROTATED_KEY);
    expect(storedAfterPatch).not.toBe(storedOnCreate);
    expect(readStored(storedAfterPatch ?? "", created.id)).toEqual({ ok: true, value: ROTATED_KEY });
  });

  it("lists the policy-derived prefix only, with an empty prefix for a key of eight characters or less", async () => {
    signInAs(ownerId);
    const short = await createCustomDestination("sk_valid");
    const long = await createCustomDestination(CREATOR_KEY);

    const res = await app.request(`/api/streaming/simulcast/${creatorId}`);

    expect(res.status).toBe(200);
    const text = await res.text();
    for (const secret of ["sk_valid", CREATOR_KEY, "live_twitch_key", "custom_key", "enc:v1:"]) {
      expect(text).not.toContain(secret);
    }
    const listed = (JSON.parse(text) as { destinations: ListedDestination[] }).destinations;
    expect(listed).toHaveLength(4);
    expect(Object.fromEntries(listed.map((row) => [row.id, row.streamKeyPrefix]))).toEqual({
      [twitchDestId]: "live_twi",
      [customDestId]: "custom_k",
      [short.id]: "",
      [long.id]: "creator_",
    });
    for (const row of listed) {
      expect(row).not.toHaveProperty("streamKey");
      expect(row).not.toHaveProperty("rawKey");
    }
  });

  it("keeps reading and forwarding a legacy row, then encrypts it once, and passes the check", async () => {
    signInAs(ownerId);
    expect(await storedKeyOf(customDestId)).toBe("custom_key");

    // Controlled read: the management prefix and the forward target come from the legacy
    // plaintext, and reading it writes nothing.
    expect(listedPrefix(await listCreatorDestinationRows(), customDestId)).toBe("custom_k");
    expect(await getActiveSimulcastUrls(creatorId)).not.toContain(`${OFF_DOMAIN_URL}/custom_key`);
    await db.update(simulcastDestinations).set({ isActive: true }).where(eq(simulcastDestinations.id, customDestId));
    expect(await getActiveSimulcastUrls(creatorId)).toContain(`${OFF_DOMAIN_URL}/custom_key`);
    expect(await storedKeyOf(customDestId)).toBe("custom_key");
    expect(unreadableKeyLogs()).toEqual([]);

    expect(await backfill("check", [customDestId])).toMatchObject({ legacy: 1, valid: 0, unreadable: 0 });

    expect(await backfill("apply", [customDestId])).toMatchObject({
      legacy: 0,
      valid: 0,
      encrypted: 1,
      conflicts: 0,
      unreadableIds: [],
      conflictIds: [],
    });
    const sealed = await storedKeyOf(customDestId);
    expect(sealed).toMatch(/^enc:v1:/);
    expect(readStored(sealed ?? "", customDestId)).toEqual({ ok: true, value: "custom_key" });

    // A second run changes nothing, and the check is clean.
    expect(await backfill("apply", [customDestId])).toMatchObject({ legacy: 0, valid: 1, encrypted: 0 });
    expect(await storedKeyOf(customDestId)).toBe(sealed);
    expect(await backfill("check", [customDestId])).toMatchObject({ legacy: 0, valid: 1, unreadable: 0 });

    // The row behaves exactly as before for both readers.
    expect(listedPrefix(await listCreatorDestinationRows(), customDestId)).toBe("custom_k");
    expect(await getActiveSimulcastUrls(creatorId)).toContain(`${OFF_DOMAIN_URL}/custom_key`);
    expect(unreadableKeyLogs()).toEqual([]);
  });

  it("leaves a legacy row outside the backfill's scope alone", async () => {
    // twitchDestId is a legacy row this run does not name.
    expect(await backfill("apply", [customDestId])).toMatchObject({ encrypted: 1 });
    expect(await storedKeyOf(twitchDestId)).toBe("live_twitch_key");
    expect(await storedKeyOf(customDestId)).toMatch(/^enc:v1:/);
  });

  it("isolates a row whose key cannot be read: its list, metadata patch, key recovery and delete all succeed", async () => {
    signInAs(ownerId);
    // A well-formed envelope sealed for another row: it does not authenticate here.
    const broken = await insertDestination({
      creatorId,
      platform: "custom",
      rtmpUrl: OFF_DOMAIN_URL,
      streamKey: sealFor(randomUUID(), "live_sk_other_row_key"),
    });

    // The list succeeds and isolates the row; its healthy legacy sibling keeps its prefix.
    const listed = await listCreatorDestinationRows();
    expect(listed).toHaveLength(3);
    expect(listedPrefix(listed, broken)).toBe("");
    expect(listedPrefix(listed, twitchDestId)).toBe("live_twi");
    expect(unreadableKeyLogs()).toEqual([
      {
        event: "simulcast_key_unreadable",
        destinationId: broken,
        creatorId,
        operation: "list",
        reason: "authentication_failed",
      },
    ]);
    expect(loggedText()).not.toContain("enc:v1:");
    expect(loggedText()).not.toContain("live_sk_other_row_key");

    // A metadata patch does not need the key and does not fail after the write.
    const metadata = await patchCreatorDestination(creatorId, broken, { label: "Still usable" });
    expect(metadata.status).toBe(200);
    expect(((await metadata.json()) as { destination: ListedDestination }).destination).toMatchObject({
      id: broken,
      label: "Still usable",
      streamKeyPrefix: "",
    });

    // A replacement key is the recovery path: it overwrites the unreadable envelope.
    const recovery = await patchCreatorDestination(creatorId, broken, { streamKey: "recovered_key_value" });
    expect(recovery.status).toBe(200);
    const recoveredBody = (await recovery.json()) as { destination: ListedDestination };
    expect(recoveredBody.destination.streamKeyPrefix).toBe("recovere");
    const recovered = await storedKeyOf(broken);
    expect(readStored(recovered ?? "", broken)).toEqual({ ok: true, value: "recovered_key_value" });

    // An unrecoverable destination can still be deleted: prove it on a fresh malformed row.
    const doomed = await insertDestination({
      creatorId,
      platform: "custom",
      rtmpUrl: OFF_DOMAIN_URL,
      streamKey: "enc:v1:AAAA:BBBB:CCCC",
    });
    const deleted = await app.request(`/api/streaming/simulcast/${creatorId}/${doomed}`, { method: "DELETE" });
    expect(deleted.status).toBe(204);
    expect(await storedKeyOf(doomed)).toBeUndefined();
  });

  it("never forwards a key that does not authenticate, and still forwards its valid siblings", async () => {
    const sealedId = randomUUID();
    const tamperedId = randomUUID();
    await insertDestination({
      id: sealedId,
      creatorId,
      platform: "custom",
      rtmpUrl: OFF_DOMAIN_URL,
      streamKey: sealFor(sealedId, "live_sk_sealed_forward_key"),
      isActive: true,
    });
    await insertDestination({
      id: tamperedId,
      creatorId,
      platform: "custom",
      rtmpUrl: OFF_DOMAIN_URL,
      streamKey: flipFirstCiphertextBit(sealFor(tamperedId, "live_sk_tampered_forward_key")),
      isActive: true,
    });
    await insertDestination({
      creatorId,
      platform: "custom",
      rtmpUrl: OFF_DOMAIN_URL,
      streamKey: "legacy_forward_key",
      isActive: true,
    });
    // The legacy row the fixture already holds, made active: it still forwards.
    await db.update(simulcastDestinations).set({ isActive: true }).where(eq(simulcastDestinations.id, customDestId));

    const urls = await getActiveSimulcastUrls(creatorId);

    expect(urls.sort()).toEqual(
      [
        `${OFF_DOMAIN_URL}/live_sk_sealed_forward_key`,
        `${OFF_DOMAIN_URL}/legacy_forward_key`,
        `${OFF_DOMAIN_URL}/custom_key`,
      ].sort(),
    );
    expect(unreadableKeyLogs()).toEqual([
      {
        event: "simulcast_key_unreadable",
        destinationId: tamperedId,
        creatorId,
        operation: "forward",
        reason: "authentication_failed",
      },
    ]);
    const logged = loggedText();
    expect(logged).not.toContain("enc:v1:");
    expect(logged).not.toContain("rtmp://");
    for (const secret of ["live_sk_sealed_forward_key", "live_sk_tampered_forward_key", "legacy_forward_key", "custom_key"]) {
      expect(logged).not.toContain(secret);
    }
  });
});

describe("backfill optimistic concurrency (real DB)", () => {
  const LEGACY_KEY = "legacy-original-key";
  let legacyDestId: string;

  /**
   * Rewrite the legacy row behind the backfill's back right before each of its first
   * `times` update statements executes, the way a concurrent writer would. The rewrite
   * is awaited inside the driver call, so the rendezvous is exact and the test needs
   * no sleep; it runs on the original driver function, so it never recurses here.
   */
  const armConcurrentRewrites = (value: (rewrite: number) => string, times: number) => {
    const originalUnsafe = sql.unsafe.bind(sql) as (query: string, params?: unknown[]) => Promise<unknown>;
    let remaining = times;
    // The cast satisfies postgres.js's overloads; every other query passes through untouched.
    return vi.spyOn(sql, "unsafe").mockImplementation(((query: string, params?: unknown[]) => {
      if (remaining === 0 || !/^update "simulcast_destinations"/i.test(query.trim())) {
        return originalUnsafe(query, params);
      }
      remaining -= 1;
      const rewriteParams = [value(times - remaining), legacyDestId];
      // The update statement is created only after the rewrite has finished: postgres.js
      // starts a query as soon as it is created.
      const run = (): Promise<unknown> =>
        originalUnsafe(
          "update simulcast_destinations set stream_key = $1, updated_at = now() where id = $2",
          rewriteParams,
        ).then(() => originalUnsafe(query, params));
      type Settle = ((value: unknown) => unknown) | null;
      return {
        then: (onFulfilled: Settle, onRejected: Settle) => run().then(onFulfilled, onRejected),
        values: () =>
          run().then((pending) => (pending as { values: () => Promise<unknown> }).values()),
      };
    }) as never);
  };

  /** How many times the backfill sent an update statement. */
  const updateStatements = (spy: { mock: { calls: unknown[][] } }): number =>
    spy.mock.calls.filter(([query]) => typeof query === "string" && /^update "simulcast_destinations"/i.test(query)).length;

  beforeEach(async () => {
    legacyDestId = await insertDestination({
      creatorId,
      platform: "custom",
      rtmpUrl: OFF_DOMAIN_URL,
      streamKey: LEGACY_KEY,
    });
  });

  it("re-reads after a missed update and encrypts the value that is actually stored", async () => {
    const update = armConcurrentRewrites(() => "legacy-concurrent-key", 1);

    const summary = await backfill("apply", [legacyDestId]);

    expect(updateStatements(update)).toBe(2);
    expect(summary).toMatchObject({ encrypted: 1, conflicts: 0, conflictIds: [] });
    const sealed = await storedKeyOf(legacyDestId);
    expect(readStored(sealed ?? "", legacyDestId)).toEqual({ ok: true, value: "legacy-concurrent-key" });
  });

  it("stops after the first attempt and three retries, reports the row, and encrypts it on a later run", async () => {
    // Every attempt, including the retries, meets a row that changed after it was read.
    const update = armConcurrentRewrites((rewrite) => `legacy-rewritten-${rewrite}-key`, 10);

    const summary = await backfill("apply", [legacyDestId]);

    expect(updateStatements(update)).toBe(4);
    expect(summary).toMatchObject({
      encrypted: 0,
      conflicts: 1,
      conflictIds: [legacyDestId],
      unreadableIds: [],
    });
    expect(await storedKeyOf(legacyDestId)).toBe("legacy-rewritten-4-key");

    // The bound stopped the run; a later run without contention encrypts the row.
    update.mockRestore();
    expect(await backfill("apply", [legacyDestId])).toMatchObject({ encrypted: 1, conflicts: 0 });
    const sealed = await storedKeyOf(legacyDestId);
    expect(readStored(sealed ?? "", legacyDestId)).toEqual({ ok: true, value: "legacy-rewritten-4-key" });
  });
});

describe("simulcast key maintenance command (real DB)", () => {
  // The command itself, as an operator runs it. Only its refusals and its read-only
  // check run here: an apply covers the whole database, which is not this test's to rewrite.
  const runCommand = (args: readonly string[]): { status: number | null; stdout: string; stderr: string } => {
    const run = spawnSync("bun", ["run", "db:encrypt-simulcast-keys", "--", ...args], {
      cwd: resolve(import.meta.dirname, "../.."),
      encoding: "utf8",
      timeout: 60_000,
      env: process.env,
    });
    return { status: run.status, stdout: run.stdout, stderr: run.stderr };
  };

  const reportLine = (stdout: string): Record<string, unknown> => {
    const line = stdout.split("\n").find((candidate) => candidate.startsWith("{"));
    expect(line).toBeDefined();
    return JSON.parse(line ?? "{}") as Record<string, unknown>;
  };

  it(
    "refuses bad arguments before any write, and names an unreadable row by id on check",
    async () => {
      const legacy = await insertDestination({
        creatorId,
        platform: "custom",
        rtmpUrl: OFF_DOMAIN_URL,
        streamKey: "legacy-cli-untouched-key",
      });
      const unreadable = await insertDestination({
        creatorId,
        platform: "custom",
        rtmpUrl: OFF_DOMAIN_URL,
        streamKey: "enc:v1:AAAA:BBBB:CCCC",
      });

      for (const args of [["--bogus"], ["legacy-row-id"], ["--apply", "--check"]]) {
        const refused = runCommand(args);
        expect(refused.status, args.join(" ")).not.toBe(0);
        expect(refused.stderr).toContain("Usage:");
        expect(refused.stdout).not.toContain("enc:v1:");
      }

      // This run's unreadable row makes the check fail whatever else the database holds.
      const check = runCommand(["--check"]);
      expect(check.status).toBe(1);
      const output = `${check.stdout}\n${check.stderr}`;
      const report = reportLine(check.stdout);
      expect(report.mode).toBe("check");
      expect(report.unreadableIds).toContain(unreadable);
      expect(output).not.toContain("legacy-cli-untouched-key");
      expect(output).not.toContain("enc:v1:");

      // Nothing above wrote: the legacy row is still legacy plaintext.
      expect(await storedKeyOf(legacy)).toBe("legacy-cli-untouched-key");
    },
    180_000,
  );
});

describe("streaming connect auto-creation (real DB)", () => {
  it("stores the Twitch OAuth stream key as an authenticated envelope, with no key in the redirect or logs", async () => {
    const twitchKey = "live_twitch_oauth_secret_key";
    const twitchConfig = { id: config.TWITCH_CLIENT_ID, secret: config.TWITCH_CLIENT_SECRET };
    // Deterministic test-only client configuration: no developer `.env` values needed.
    config.TWITCH_CLIENT_ID = "test-twitch-client-id";
    config.TWITCH_CLIENT_SECRET = "test-twitch-client-secret";
    // Only the external OAuth HTTP calls are replaced.
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL | Request): Promise<Response> => {
        const url = String(input);
        if (url.startsWith("https://id.twitch.tv/oauth2/token")) {
          return Response.json({ access_token: "test-access-token" });
        }
        if (url === "https://api.twitch.tv/helix/users") {
          return Response.json({ data: [{ id: "broadcaster-1" }] });
        }
        if (url.startsWith("https://api.twitch.tv/helix/streams/key")) {
          return Response.json({ data: [{ stream_key: twitchKey }] });
        }
        throw new Error(`Unexpected request during the Twitch connect flow: ${url}`);
      }),
    );

    try {
      const started = startTwitchConnect(ownerId, creatorId);
      if (!started.ok) throw started.error;
      const state = new URL(started.value.authorizationUrl).searchParams.get("state") ?? "";

      const res = await app.request(`/api/streaming/connect/twitch/callback?code=test-code&state=${state}`);

      expect(res.status).toBe(302);
      expect(res.headers.get("location")).toBe(
        `${config.BETTER_AUTH_URL}/creators/${creatorId}/manage/streaming`,
      );
      expect(loggedText()).not.toContain(twitchKey);

      const [row] = await db
        .select({ id: simulcastDestinations.id, streamKey: simulcastDestinations.streamKey })
        .from(simulcastDestinations)
        .where(and(eq(simulcastDestinations.creatorId, creatorId), eq(simulcastDestinations.label, "Twitch")));
      expect(row).toBeDefined();
      expect(row?.streamKey).toMatch(/^enc:v1:/);
      expect(row?.streamKey).not.toContain(twitchKey);
      expect(readStored(row?.streamKey ?? "", row?.id ?? "")).toEqual({ ok: true, value: twitchKey });
    } finally {
      config.TWITCH_CLIENT_ID = twitchConfig.id;
      config.TWITCH_CLIENT_SECRET = twitchConfig.secret;
    }
  });
});
