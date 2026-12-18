import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";

import { ValidationError } from "@snc/shared";
import type { CreateSimulcastDestination } from "@snc/shared";

import {
  decryptSimulcastStreamKey,
  deriveSimulcastStreamKeyPrefix,
  encryptSimulcastStreamKey,
  readStoredSimulcastStreamKey,
} from "../../src/lib/simulcast-crypto.js";
import type { simulcastDestinations } from "../../src/db/schema/streaming.schema.js";
import {
  TEST_BETTER_AUTH_SECRET,
  TEST_SIMULCAST_ENCRYPTION_KEY,
} from "../helpers/test-constants.js";

// The simulcast service against a replaced database, with the real envelope crypto
// and a fixed key. Two things are under test throughout: the address guard at the
// service boundary (a new destination's host must resolve publicly, and a patch is
// checked against the platform / RTMP URL pair the row will hold), and the storage of
// third-party stream keys (only envelopes reach the database, a response exposes at
// most the policy-derived prefix, and an unreadable row degrades on its own).

// ── Real crypto, fixed key ──

const KEY_SOURCE = {
  BETTER_AUTH_SECRET: TEST_BETTER_AUTH_SECRET,
  SIMULCAST_ENCRYPTION_KEY: TEST_SIMULCAST_ENCRYPTION_KEY,
};

const seal = (plaintext: string, destinationId: string): string =>
  encryptSimulcastStreamKey(plaintext, destinationId, KEY_SOURCE);

const open = (envelope: string, destinationId: string): string => {
  const result = decryptSimulcastStreamKey(envelope, destinationId, KEY_SOURCE);
  if (!result.ok) throw result.error;
  return result.value;
};

// ── Mocks ──

const mockSelectWhere = vi.fn();
const mockSelectFrom = vi.fn(() => ({ where: mockSelectWhere }));
const mockSelect = vi.fn(() => ({ from: mockSelectFrom }));

const mockInsertReturning = vi.fn();
const mockInsertValues = vi.fn<(values: Record<string, unknown>) => { returning: typeof mockInsertReturning }>(() => ({ returning: mockInsertReturning }));
const mockInsert = vi.fn(() => ({ values: mockInsertValues }));

const mockReturning = vi.fn();
const mockUpdateWhere = vi.fn(() => ({ returning: mockReturning }));
const mockUpdateSet = vi.fn<(payload: Record<string, unknown>) => { where: typeof mockUpdateWhere }>(() => ({ where: mockUpdateWhere }));
const mockUpdate = vi.fn(() => ({ set: mockUpdateSet }));

const mockDeleteReturning = vi.fn();
const mockDeleteWhere = vi.fn(() => ({ returning: mockDeleteReturning }));
const mockDelete = vi.fn(() => ({ where: mockDeleteWhere }));

const mockCheckCreatorPermission = vi.fn();
const mockResolveHost = vi.fn();
const mockFetch = vi.fn();
const mockLogger = { info: vi.fn(), warn: vi.fn(), error: vi.fn(), child: vi.fn() };

const mockDb = {
  select: mockSelect,
  insert: mockInsert,
  update: mockUpdate,
  delete: mockDelete,
};

// ── Fixtures ──

type DestinationRow = typeof simulcastDestinations.$inferSelect;

const TWITCH_URL = "rtmp://live.twitch.tv/app";
const OFF_DOMAIN_URL = "rtmp://stream.example.com/live";

/** An eight-character key: the prefix policy exposes nothing of it. */
const SHORT_KEY = "sk_abc12";
/** A long key: the prefix policy exposes exactly its first eight characters. */
const LONG_KEY = "rotated_replacement_key";

const TAMPERED_ID = "dest-tampered";
const UNSUPPORTED_ID = "dest-unsupported";
const MALFORMED_ID = "dest-malformed";
const SWAPPED_ID = "dest-swapped";

/** Flip the low bit of the first ciphertext byte, keeping a well-formed envelope. */
const tamperCiphertext = (envelope: string): string => {
  const parts = envelope.split(":");
  const ciphertext = Buffer.from(parts[4] ?? "", "base64url");
  ciphertext[0] = (ciphertext[0] ?? 0) ^ 1;
  parts[4] = ciphertext.toString("base64url");
  return parts.join(":");
};

const makeMockDestinationRow = (overrides: Partial<DestinationRow> = {}): DestinationRow => ({
  id: "dest-1",
  platform: "twitch",
  label: "S/NC Twitch",
  rtmpUrl: TWITCH_URL,
  streamKey: seal("live_sk_test_key", overrides.id ?? "dest-1"),
  isActive: true,
  creatorId: null,
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
  ...overrides,
});

const CREATE_INPUT: CreateSimulcastDestination = {
  platform: "custom",
  label: "Custom",
  rtmpUrl: "rtmp://stream.example.com:1935/live",
  streamKey: SHORT_KEY,
};

const HOST_REFUSAL = {
  ok: false as const,
  error: new ValidationError("RTMP destination host must resolve to a public address"),
};

// ── Setup ──

/** What the replaced database holds for the destination an update targets. */
let storedRow: DestinationRow;

/** The values handed to the last `insert`. */
const insertedValues = (): Record<string, unknown> =>
  mockInsertValues.mock.calls.at(-1)?.[0] ?? {};

/** The payload handed to the last `update`. */
const updatePayload = (): Record<string, unknown> =>
  mockUpdateSet.mock.calls.at(-1)?.[0] ?? {};

const unreadableLogs = (): Array<Record<string, unknown>> =>
  mockLogger.warn.mock.calls
    .map(([context]) => context as Record<string, unknown>)
    .filter((context) => context.event === "simulcast_key_unreadable");

const setupModule = async (config: Record<string, unknown> = {}) => {
  vi.doMock("../../src/db/connection.js", () => ({ db: mockDb }));
  vi.doMock("../../src/services/creator-team.js", () => ({
    checkCreatorPermission: mockCheckCreatorPermission,
  }));
  vi.doMock("../../src/services/simulcast-host.js", () => ({
    assertRtmpHostResolvesPublicly: mockResolveHost,
  }));
  vi.doMock("../../src/config.js", () => ({ config: { ...KEY_SOURCE, ...config } }));
  vi.doMock("../../src/logging/logger.js", () => ({ rootLogger: { child: mockLogger.child } }));
  return await import("../../src/services/simulcast.js");
};

/**
 * The service with pass-through spies on the two response-formatting reads, so a test
 * can see their order against the playout forward restart, or make one throw.
 */
const setupModuleWithFormattingSpies = async (config: Record<string, unknown> = {}) => {
  const spies = {
    derive: vi.fn(deriveSimulcastStreamKeyPrefix),
    read: vi.fn(readStoredSimulcastStreamKey),
  };
  vi.doMock("../../src/lib/simulcast-crypto.js", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../../src/lib/simulcast-crypto.js")>()),
    deriveSimulcastStreamKeyPrefix: spies.derive,
    readStoredSimulcastStreamKey: spies.read,
  }));
  const service = await setupModule(config);
  return { service, spies };
};

/** Configure a live playout stream so a forward restart reaches SRS. */
const armPlayoutRestart = (): void => {
  vi.stubGlobal("fetch", mockFetch);
  mockSelectWhere.mockResolvedValue([{ srsStreamName: "snc-tv" }]);
  mockFetch.mockResolvedValue({ ok: true, json: async () => ({ streams: [] }) });
};

/** The SRS API request a forward restart makes, or undefined when it made none. */
const restartFetch = () => mockFetch.mock.calls[0];

beforeEach(() => {
  mockLogger.child.mockReturnValue(mockLogger);
  mockResolveHost.mockResolvedValue({ ok: true, value: undefined });
  mockCheckCreatorPermission.mockResolvedValue(true);
  mockSelectWhere.mockResolvedValue([]);
  mockFetch.mockReset();
  storedRow = makeMockDestinationRow({ id: "dest-1" });

  // The replaced database echoes what it was asked to persist, envelope included.
  mockInsertReturning.mockImplementation(() => [
    { ...makeMockDestinationRow(), ...insertedValues() } as DestinationRow,
  ]);
  mockReturning.mockImplementation(() => [
    { ...storedRow, ...updatePayload() } as DestinationRow,
  ]);
  mockDeleteReturning.mockResolvedValue([{ id: "dest-1" }]);
});

afterEach(() => {
  vi.resetModules();
  vi.unstubAllGlobals();
  // Later tests use the real crypto module unless they install formatting spies again.
  vi.doUnmock("../../src/lib/simulcast-crypto.js");
});

// ── Tests ──

describe("createSimulcastDestination", () => {
  it("inserts the destination once its host resolves publicly", async () => {
    const { createSimulcastDestination } = await setupModule();

    const result = await createSimulcastDestination(CREATE_INPUT);

    expect(mockResolveHost).toHaveBeenCalledWith(CREATE_INPUT.rtmpUrl);
    expect(mockInsertValues).toHaveBeenCalledWith(
      expect.objectContaining({ platform: "custom", rtmpUrl: CREATE_INPUT.rtmpUrl }),
    );
    expect(result).toMatchObject({ ok: true, value: { rtmpUrl: CREATE_INPUT.rtmpUrl } });
  });

  it("stores only an envelope bound to the generated destination id", async () => {
    const { createSimulcastDestination } = await setupModule();

    const result = await createSimulcastDestination(CREATE_INPUT);

    const persisted = insertedValues();
    expect(persisted.streamKey).toMatch(/^enc:v1:/);
    expect(String(persisted.streamKey)).not.toContain(SHORT_KEY);
    expect(open(String(persisted.streamKey), String(persisted.id))).toBe(SHORT_KEY);
    expect(result).toMatchObject({ ok: true, value: { id: persisted.id, streamKeyPrefix: "" } });
    expect(JSON.stringify(result)).not.toContain(String(persisted.streamKey));
    expect(result.ok && result.value).not.toHaveProperty("streamKey");
    expect(result.ok && result.value).not.toHaveProperty("rawKey");
  });

  it("derives the response prefix from the submitted key, without decrypting", async () => {
    const {
      service: { createSimulcastDestination, listSimulcastDestinations },
      spies,
    } = await setupModuleWithFormattingSpies();

    const created = await createSimulcastDestination({ ...CREATE_INPUT, streamKey: LONG_KEY });

    expect(created).toMatchObject({ ok: true, value: { streamKeyPrefix: "rotated_" } });
    expect(spies.derive).toHaveBeenCalledWith(LONG_KEY);
    expect(spies.read).not.toHaveBeenCalled();

    // A later list reads the envelope the insert persisted, and shows the same prefix.
    mockSelectWhere.mockResolvedValue([
      { ...makeMockDestinationRow(), ...insertedValues() } as DestinationRow,
    ]);
    const listed = await listSimulcastDestinations();
    expect(listed).toMatchObject({ ok: true, value: [{ streamKeyPrefix: "rotated_" }] });
    expect(spies.read).toHaveBeenCalledTimes(1);
  });

  it("returns the host refusal and inserts nothing", async () => {
    mockResolveHost.mockResolvedValue(HOST_REFUSAL);
    const { createSimulcastDestination } = await setupModule();

    const result = await createSimulcastDestination(CREATE_INPUT);

    expect(result).toEqual(HOST_REFUSAL);
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it("writes nothing when the configured encryption key is invalid", async () => {
    const { createSimulcastDestination } = await setupModule({ SIMULCAST_ENCRYPTION_KEY: "too-short" });

    await expect(createSimulcastDestination(CREATE_INPUT)).rejects.toMatchObject({
      code: "SIMULCAST_KEY_CONFIGURATION",
    });
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it("forms the response before it restarts playout forward", async () => {
    const { service, spies } = await setupModuleWithFormattingSpies({ SRS_API_URL: "http://srs.invalid:1985" });
    armPlayoutRestart();

    await service.createSimulcastDestination({ ...CREATE_INPUT, streamKey: LONG_KEY });

    expect(restartFetch()).toBeDefined();
    expect(mockInsert.mock.invocationCallOrder[0]).toBeLessThan(spies.derive.mock.invocationCallOrder[0]!);
    expect(spies.derive.mock.invocationCallOrder[0]).toBeLessThan(mockFetch.mock.invocationCallOrder[0]!);
  });

  it("scopes publisher kicks to the active broadcast channel", async () => {
    const { createSimulcastDestination } = await setupModule({ SRS_API_URL: "http://srs.invalid:1985" });
    armPlayoutRestart();

    await createSimulcastDestination(CREATE_INPUT);

    const condition = mockSelectWhere.mock.calls.at(-1)?.[0] as SQL;
    const query = new PgDialect().sqlToQuery(condition);
    expect(query.sql).toContain("is_active");
    expect(query.sql).toContain("role");
    expect(query.params).toContain("broadcast");
  });

  it("does not restart playout forward when forming the response fails", async () => {
    const { service, spies } = await setupModuleWithFormattingSpies({ SRS_API_URL: "http://srs.invalid:1985" });
    armPlayoutRestart();
    spies.derive.mockImplementation(() => {
      throw new Error("response formatting failed");
    });

    await expect(service.createSimulcastDestination(CREATE_INPUT)).rejects.toThrow("response formatting failed");

    expect(mockFetch).not.toHaveBeenCalled();
  });
});

describe("createCreatorSimulcastDestination", () => {
  it("does not resolve the host for a caller who may not manage the creator's destinations", async () => {
    mockCheckCreatorPermission.mockResolvedValue(false);
    const { createCreatorSimulcastDestination } = await setupModule();

    const result = await createCreatorSimulcastDestination("user-1", "creator-1", CREATE_INPUT);

    expect(result).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
    expect(mockResolveHost).not.toHaveBeenCalled();
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it("refuses a URL the syntactic guard rejects, whatever the caller validated", async () => {
    const { createCreatorSimulcastDestination } = await setupModule();

    const result = await createCreatorSimulcastDestination("user-1", "creator-1", {
      ...CREATE_INPUT,
      rtmpUrl: "rtmp://127.1/app",
    });

    expect(result).toMatchObject({ ok: false, error: { code: "VALIDATION_ERROR" } });
    expect(mockResolveHost).not.toHaveBeenCalled();
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it("refuses a built-in platform on a URL outside its ingest domain, whatever the caller validated", async () => {
    const { createCreatorSimulcastDestination } = await setupModule();

    const result = await createCreatorSimulcastDestination("user-1", "creator-1", {
      ...CREATE_INPUT,
      platform: "twitch",
      rtmpUrl: OFF_DOMAIN_URL,
    });

    expect(result).toMatchObject({ ok: false, error: { code: "VALIDATION_ERROR" } });
    expect(mockResolveHost).not.toHaveBeenCalled();
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it("refuses the host before the per-creator cap", async () => {
    mockSelectWhere.mockResolvedValue([{ count: 5 }]);
    mockResolveHost.mockResolvedValue(HOST_REFUSAL);
    const { createCreatorSimulcastDestination } = await setupModule();

    const result = await createCreatorSimulcastDestination("user-1", "creator-1", CREATE_INPUT);

    expect(result).toEqual(HOST_REFUSAL);
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it("stores only an envelope bound to the generated destination id", async () => {
    const { createCreatorSimulcastDestination } = await setupModule();

    const result = await createCreatorSimulcastDestination("user-1", "creator-1", {
      ...CREATE_INPUT,
      streamKey: LONG_KEY,
    });

    const persisted = insertedValues();
    expect(persisted.streamKey).toMatch(/^enc:v1:/);
    expect(String(persisted.streamKey)).not.toContain(LONG_KEY);
    expect(open(String(persisted.streamKey), String(persisted.id))).toBe(LONG_KEY);
    expect(persisted.creatorId).toBe("creator-1");
    expect(result).toMatchObject({
      ok: true,
      value: { id: persisted.id, creatorId: "creator-1", streamKeyPrefix: "rotated_" },
    });
    expect(JSON.stringify(result)).not.toContain(LONG_KEY);
    expect(JSON.stringify(result)).not.toContain(String(persisted.streamKey));
    expect(result.ok && result.value).not.toHaveProperty("streamKey");
    expect(result.ok && result.value).not.toHaveProperty("rawKey");
  });

  it("never restarts playout forward, even with SRS configured and a live playout stream", async () => {
    const { createCreatorSimulcastDestination } = await setupModule({ SRS_API_URL: "http://srs.invalid:1985" });
    armPlayoutRestart();

    await createCreatorSimulcastDestination("user-1", "creator-1", CREATE_INPUT);

    expect(mockInsert).toHaveBeenCalledTimes(1);
    expect(mockFetch).not.toHaveBeenCalled();
  });
});

describe("updateSimulcastDestination", () => {
  it("refuses a URL-only patch that moves a built-in destination off its ingest domain", async () => {
    mockSelectWhere.mockResolvedValue([{ platform: "twitch", rtmpUrl: TWITCH_URL }]);
    const { updateSimulcastDestination } = await setupModule();

    const result = await updateSimulcastDestination("dest-1", { rtmpUrl: OFF_DOMAIN_URL });

    expect(result).toMatchObject({ ok: false, error: { code: "VALIDATION_ERROR" } });
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(mockResolveHost).not.toHaveBeenCalled();
  });

  it("refuses a platform-only patch that puts a built-in platform on a URL outside its domain", async () => {
    mockSelectWhere.mockResolvedValue([{ platform: "custom", rtmpUrl: OFF_DOMAIN_URL }]);
    const { updateSimulcastDestination } = await setupModule();

    const result = await updateSimulcastDestination("dest-1", { platform: "twitch" });

    expect(result).toMatchObject({ ok: false, error: { code: "VALIDATION_ERROR" } });
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("re-checks the stored URL when only the platform changes, without a lookup", async () => {
    mockSelectWhere.mockResolvedValue([{ platform: "custom", rtmpUrl: "rtmp://127.1/app" }]);
    const { updateSimulcastDestination } = await setupModule();

    const result = await updateSimulcastDestination("dest-1", { platform: "custom" });

    expect(result).toMatchObject({ ok: false, error: { code: "VALIDATION_ERROR" } });
    expect(mockResolveHost).not.toHaveBeenCalled();
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("writes platform and RTMP URL together after guarding the pair", async () => {
    mockSelectWhere.mockResolvedValue([{ platform: "twitch", rtmpUrl: TWITCH_URL }]);
    const { updateSimulcastDestination } = await setupModule();

    const result = await updateSimulcastDestination("dest-1", {
      rtmpUrl: "rtmps://live.twitch.tv:443/app",
      label: "Renamed",
    });

    expect(mockResolveHost).toHaveBeenCalledWith("rtmps://live.twitch.tv:443/app");
    expect(mockUpdateSet).toHaveBeenCalledWith({
      platform: "twitch",
      rtmpUrl: "rtmps://live.twitch.tv:443/app",
      label: "Renamed",
      updatedAt: expect.any(Date),
    });
    expect(result).toMatchObject({ ok: true });
  });

  it("refuses a new URL whose host does not resolve publicly", async () => {
    mockSelectWhere.mockResolvedValue([{ platform: "custom", rtmpUrl: OFF_DOMAIN_URL }]);
    mockResolveHost.mockResolvedValue(HOST_REFUSAL);
    const { updateSimulcastDestination } = await setupModule();

    const result = await updateSimulcastDestination("dest-1", {
      rtmpUrl: "rtmp://10.0.0.5.nip.io/live",
    });

    expect(result).toEqual(HOST_REFUSAL);
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("leaves the pair alone when the patch does not move it", async () => {
    const { updateSimulcastDestination } = await setupModule();

    const result = await updateSimulcastDestination("dest-1", {
      label: "Renamed",
      isActive: false,
    });

    expect(result).toMatchObject({ ok: true, value: { streamKeyPrefix: "live_sk_" } });
    expect(mockSelect).not.toHaveBeenCalled();
    expect(mockResolveHost).not.toHaveBeenCalled();
    expect(mockUpdateSet).toHaveBeenCalledWith({
      label: "Renamed",
      isActive: false,
      updatedAt: expect.any(Date),
    });
  });

  it("reports a missing destination without a lookup or a write", async () => {
    mockSelectWhere.mockResolvedValue([]);
    const { updateSimulcastDestination } = await setupModule();

    const result = await updateSimulcastDestination("missing", { rtmpUrl: TWITCH_URL });

    expect(result).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    expect(mockResolveHost).not.toHaveBeenCalled();
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("does not reach the playout forward restart when the patch is refused", async () => {
    vi.stubGlobal("fetch", mockFetch);
    mockSelectWhere.mockResolvedValue([{ platform: "twitch", rtmpUrl: TWITCH_URL }]);
    const { updateSimulcastDestination } = await setupModule({
      SRS_API_URL: "http://srs.invalid:1985",
    });

    const result = await updateSimulcastDestination("dest-1", { rtmpUrl: OFF_DOMAIN_URL });

    expect(result).toMatchObject({ ok: false, error: { code: "VALIDATION_ERROR" } });
    expect(mockSelect).toHaveBeenCalledTimes(1);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("encrypts a submitted key against the patched destination's id", async () => {
    storedRow = makeMockDestinationRow({ id: "dest-1", streamKey: "legacy_plain_key" });
    const { updateSimulcastDestination } = await setupModule();

    const result = await updateSimulcastDestination("dest-1", {
      streamKey: LONG_KEY,
      label: "Rotated",
    });

    const payload = updatePayload();
    expect(payload.streamKey).toMatch(/^enc:v1:/);
    expect(String(payload.streamKey)).not.toContain(LONG_KEY);
    expect(open(String(payload.streamKey), "dest-1")).toBe(LONG_KEY);
    expect(result).toMatchObject({ ok: true, value: { label: "Rotated", streamKeyPrefix: "rotated_" } });
    expect(mockSelect).not.toHaveBeenCalled();
  });

  it("writes nothing when a submitted key cannot be encrypted", async () => {
    const { updateSimulcastDestination } = await setupModule({ SIMULCAST_ENCRYPTION_KEY: "not-a-key" });

    await expect(updateSimulcastDestination("dest-1", { streamKey: LONG_KEY })).rejects.toMatchObject({
      code: "SIMULCAST_KEY_CONFIGURATION",
    });
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("returns an empty prefix, not an error, for a patch that leaves an unreadable key alone", async () => {
    storedRow = makeMockDestinationRow({
      id: "dest-1",
      streamKey: tamperCiphertext(seal("live_sk_test_key", "dest-1")),
    });
    const { updateSimulcastDestination } = await setupModule();

    const result = await updateSimulcastDestination("dest-1", { isActive: false });

    expect(result).toMatchObject({ ok: true, value: { isActive: false, streamKeyPrefix: "" } });
    expect(updatePayload()).not.toHaveProperty("streamKey");
    expect(mockSelect).not.toHaveBeenCalled();
    expect(unreadableLogs()).toEqual([
      {
        event: "simulcast_key_unreadable",
        destinationId: "dest-1",
        creatorId: null,
        operation: "update",
        reason: "authentication_failed",
      },
    ]);
  });

  it("recovers an unreadable destination when a replacement key is submitted", async () => {
    storedRow = makeMockDestinationRow({
      id: "dest-1",
      streamKey: tamperCiphertext(seal("live_sk_test_key", "dest-1")),
    });
    const { service, spies } = await setupModuleWithFormattingSpies();

    const result = await service.updateSimulcastDestination("dest-1", { streamKey: LONG_KEY });

    expect(open(String(updatePayload().streamKey), "dest-1")).toBe(LONG_KEY);
    expect(result).toMatchObject({ ok: true, value: { streamKeyPrefix: "rotated_" } });
    expect(spies.read).not.toHaveBeenCalled();
    expect(unreadableLogs()).toEqual([]);
  });

  it("returns an empty prefix for a key of eight characters or less", async () => {
    storedRow = makeMockDestinationRow({ id: "dest-1", streamKey: seal("sk_valid", "dest-1") });
    const { updateSimulcastDestination } = await setupModule();

    const result = await updateSimulcastDestination("dest-1", { label: "Renamed" });

    expect(result).toMatchObject({ ok: true, value: { streamKeyPrefix: "" } });
    expect(unreadableLogs()).toEqual([]);
  });

  it("reads a legacy plaintext row for its prefix without rewriting it", async () => {
    storedRow = makeMockDestinationRow({ id: "dest-1", streamKey: "legacy_plain_key" });
    const { updateSimulcastDestination } = await setupModule();

    const result = await updateSimulcastDestination("dest-1", { label: "Renamed" });

    expect(result).toMatchObject({ ok: true, value: { streamKeyPrefix: "legacy_p" } });
    expect(updatePayload()).not.toHaveProperty("streamKey");
    expect(unreadableLogs()).toEqual([]);
  });

  it("forms the response before it restarts playout forward, with and without a new key", async () => {
    storedRow = makeMockDestinationRow({
      id: "dest-1",
      streamKey: tamperCiphertext(seal("live_sk_test_key", "dest-1")),
    });
    const { service, spies } = await setupModuleWithFormattingSpies({ SRS_API_URL: "http://srs.invalid:1985" });
    armPlayoutRestart();

    await service.updateSimulcastDestination("dest-1", { streamKey: LONG_KEY });
    expect(spies.derive.mock.invocationCallOrder[0]).toBeLessThan(mockFetch.mock.invocationCallOrder[0]!);

    mockFetch.mockClear();
    await service.updateSimulcastDestination("dest-1", { isActive: false });
    expect(spies.read.mock.invocationCallOrder[0]).toBeLessThan(mockFetch.mock.invocationCallOrder[0]!);
  });

  it.each([
    { name: "a submitted key", patch: { streamKey: LONG_KEY }, read: false },
    { name: "no new key", patch: { isActive: false }, read: true },
  ])("does not restart playout forward when forming the response fails for $name", async ({ patch, read }) => {
    const { service, spies } = await setupModuleWithFormattingSpies({ SRS_API_URL: "http://srs.invalid:1985" });
    armPlayoutRestart();
    spies.derive.mockImplementation(() => {
      throw new Error("response formatting failed");
    });
    spies.read.mockImplementation(() => {
      throw new Error("response formatting failed");
    });

    await expect(service.updateSimulcastDestination("dest-1", patch)).rejects.toThrow("response formatting failed");

    expect(read ? spies.read : spies.derive).toHaveBeenCalled();
    expect(mockFetch).not.toHaveBeenCalled();
  });
});

describe("updateCreatorSimulcastDestination", () => {
  it("refuses a URL-only patch that moves a built-in destination off its ingest domain", async () => {
    mockSelectWhere.mockResolvedValue([{ platform: "twitch", rtmpUrl: TWITCH_URL }]);
    const { updateCreatorSimulcastDestination } = await setupModule();

    const result = await updateCreatorSimulcastDestination("user-1", "creator-1", "dest-1", {
      rtmpUrl: OFF_DOMAIN_URL,
    });

    expect(result).toMatchObject({ ok: false, error: { code: "VALIDATION_ERROR" } });
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("does not resolve the host for a caller who may not manage the creator's destinations", async () => {
    mockCheckCreatorPermission.mockResolvedValue(false);
    const { updateCreatorSimulcastDestination } = await setupModule();

    const result = await updateCreatorSimulcastDestination("user-1", "creator-1", "dest-1", {
      rtmpUrl: OFF_DOMAIN_URL,
    });

    expect(result).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
    expect(mockSelect).not.toHaveBeenCalled();
    expect(mockResolveHost).not.toHaveBeenCalled();
  });

  it("reports another creator's destination as missing without a lookup", async () => {
    mockSelectWhere.mockResolvedValue([]);
    const { updateCreatorSimulcastDestination } = await setupModule();

    const result = await updateCreatorSimulcastDestination("user-1", "creator-1", "foreign-dest", {
      rtmpUrl: TWITCH_URL,
    });

    expect(result).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    expect(mockResolveHost).not.toHaveBeenCalled();
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("encrypts a submitted key against the patched destination's id and keeps the creator scope", async () => {
    storedRow = makeMockDestinationRow({ id: "dest-1", creatorId: "creator-1", streamKey: "legacy_plain_key" });
    const { updateCreatorSimulcastDestination } = await setupModule();

    const result = await updateCreatorSimulcastDestination("user-1", "creator-1", "dest-1", {
      streamKey: LONG_KEY,
    });

    expect(open(String(updatePayload().streamKey), "dest-1")).toBe(LONG_KEY);
    expect(String(updatePayload().streamKey)).not.toContain(LONG_KEY);
    expect(result).toMatchObject({ ok: true, value: { id: "dest-1", streamKeyPrefix: "rotated_" } });
    expect(JSON.stringify(result)).not.toContain(LONG_KEY);
  });

  it("recovers an unreadable destination with a replacement key, without reading the old value", async () => {
    storedRow = makeMockDestinationRow({
      id: "dest-1",
      creatorId: "creator-1",
      streamKey: "enc:v2:AAAAAAAAAAAAAAAA:AAAAAAAAAAAAAAAAAAAAAA:YQ",
    });
    const { service, spies } = await setupModuleWithFormattingSpies();

    const result = await service.updateCreatorSimulcastDestination("user-1", "creator-1", "dest-1", {
      streamKey: SHORT_KEY,
    });

    expect(open(String(updatePayload().streamKey), "dest-1")).toBe(SHORT_KEY);
    expect(result).toMatchObject({ ok: true, value: { streamKeyPrefix: "" } });
    expect(spies.read).not.toHaveBeenCalled();
    expect(unreadableLogs()).toEqual([]);
  });

  it("returns an empty prefix, not an error, for a metadata patch on an unreadable key", async () => {
    storedRow = makeMockDestinationRow({
      id: "dest-1",
      creatorId: "creator-1",
      streamKey: "enc:v2:AAAAAAAAAAAAAAAA:AAAAAAAAAAAAAAAAAAAAAA:YQ",
    });
    const { updateCreatorSimulcastDestination } = await setupModule();

    const result = await updateCreatorSimulcastDestination("user-1", "creator-1", "dest-1", {
      isActive: true,
    });

    expect(result).toMatchObject({ ok: true, value: { isActive: true, streamKeyPrefix: "" } });
    expect(updatePayload()).not.toHaveProperty("streamKey");
    expect(unreadableLogs()).toEqual([
      {
        event: "simulcast_key_unreadable",
        destinationId: "dest-1",
        creatorId: "creator-1",
        operation: "update",
        reason: "unsupported_version",
      },
    ]);
  });
});

describe("deleting a destination with an unreadable key", () => {
  it.each([
    {
      name: "deleteSimulcastDestination",
      remove: async (): Promise<unknown> => {
        const { deleteSimulcastDestination } = await setupModule();
        return deleteSimulcastDestination("dest-1");
      },
    },
    {
      name: "deleteCreatorSimulcastDestination",
      remove: async (): Promise<unknown> => {
        const { deleteCreatorSimulcastDestination } = await setupModule();
        return deleteCreatorSimulcastDestination("user-1", "creator-1", "dest-1");
      },
    },
  ])("$name still deletes it, without a read", async ({ remove }) => {
    const { spies } = await setupModuleWithFormattingSpies();

    const result = await remove();

    expect(result).toEqual({ ok: true, value: undefined });
    expect(mockDeleteWhere).toHaveBeenCalledTimes(1);
    expect(spies.read).not.toHaveBeenCalled();
    expect(unreadableLogs()).toEqual([]);
  });
});

describe("listing destinations beside an unreadable row", () => {
  /** One healthy row and one whose stored envelope does not authenticate. */
  const seedList = (): void => {
    mockSelectWhere.mockResolvedValue([
      makeMockDestinationRow({ id: "dest-healthy", creatorId: "creator-1", streamKey: seal(LONG_KEY, "dest-healthy") }),
      makeMockDestinationRow({
        id: "dest-broken",
        creatorId: "creator-1",
        streamKey: tamperCiphertext(seal("live_sk_test_key", "dest-broken")),
      }),
    ]);
  };

  it("keeps the healthy row's prefix and gives the unreadable row an empty prefix", async () => {
    seedList();
    const { listSimulcastDestinations, listCreatorSimulcastDestinations } = await setupModule();

    for (const listed of [
      await listSimulcastDestinations(),
      await listCreatorSimulcastDestinations("user-1", "creator-1"),
    ]) {
      expect(listed).toMatchObject({
        ok: true,
        value: [
          { id: "dest-healthy", streamKeyPrefix: "rotated_" },
          { id: "dest-broken", streamKeyPrefix: "" },
        ],
      });
      const serialized = JSON.stringify(listed);
      expect(serialized).not.toContain(LONG_KEY);
      expect(serialized).not.toContain("enc:v1:");
      for (const destination of listed.ok ? listed.value : []) {
        expect(destination).not.toHaveProperty("streamKey");
        expect(destination).not.toHaveProperty("rawKey");
      }
    }

    expect(unreadableLogs()).toEqual([
      {
        event: "simulcast_key_unreadable",
        destinationId: "dest-broken",
        creatorId: "creator-1",
        operation: "list",
        reason: "authentication_failed",
      },
      {
        event: "simulcast_key_unreadable",
        destinationId: "dest-broken",
        creatorId: "creator-1",
        operation: "list",
        reason: "authentication_failed",
      },
    ]);
    expect(JSON.stringify(mockLogger.warn.mock.calls)).not.toContain("enc:v1:");
    expect(JSON.stringify(mockLogger.warn.mock.calls)).not.toContain("live_sk_test_key");
  });

  it("fails loudly on an invalid configured key instead of degrading every encrypted row", async () => {
    // A misconfigured key is not an unreadable row: reporting each row as unreadable
    // would hide the configuration error behind per-row degradation.
    seedList();
    const { listSimulcastDestinations } = await setupModule({ SIMULCAST_ENCRYPTION_KEY: "too-short" });

    await expect(listSimulcastDestinations()).rejects.toMatchObject({
      code: "SIMULCAST_KEY_CONFIGURATION",
    });
    expect(unreadableLogs()).toEqual([]);
  });

  it("returns an empty prefix for a healthy row whose key is eight characters or less", async () => {
    mockSelectWhere.mockResolvedValue([
      makeMockDestinationRow({ id: "dest-1", streamKey: seal("sk_valid", "dest-1") }),
      makeMockDestinationRow({ id: "dest-2", streamKey: "sixchr" }),
    ]);
    const { listSimulcastDestinations } = await setupModule();

    const listed = await listSimulcastDestinations();

    expect(listed).toMatchObject({
      ok: true,
      value: [{ id: "dest-1", streamKeyPrefix: "" }, { id: "dest-2", streamKeyPrefix: "" }],
    });
    expect(unreadableLogs()).toEqual([]);
  });
});

describe("getActiveSimulcastUrls", () => {
  const forwardRow = (
    id: string,
    streamKey: string,
    rtmpUrl = OFF_DOMAIN_URL,
  ): { id: string; creatorId: string | null; platform: string; rtmpUrl: string; streamKey: string } => ({
    id,
    creatorId: "creator-1",
    platform: "custom",
    rtmpUrl,
    streamKey,
  });

  it("does not hand SRS an active destination that fails the address guard", async () => {
    mockSelectWhere.mockResolvedValue([
      forwardRow("good", "key-good"),
      forwardRow("loopback", "key-loopback", "rtmp://127.1/app"),
      { ...forwardRow("off-domain", "key-off-domain"), platform: "twitch" },
    ]);
    const { getActiveSimulcastUrls } = await setupModule();

    const urls = await getActiveSimulcastUrls("creator-1");

    expect(urls).toEqual([`${OFF_DOMAIN_URL}/key-good`]);
  });

  it("composes the full target for an encrypted destination and reads a legacy one, writing nothing", async () => {
    mockSelectWhere.mockResolvedValue([
      forwardRow("dest-sealed", seal("live_sk_secret_value", "dest-sealed")),
      forwardRow("dest-legacy", "legacy_plain_key"),
    ]);
    const { getActiveSimulcastUrls } = await setupModule();

    const urls = await getActiveSimulcastUrls("creator-1");

    expect(urls).toEqual([
      `${OFF_DOMAIN_URL}/live_sk_secret_value`,
      `${OFF_DOMAIN_URL}/legacy_plain_key`,
    ]);
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(unreadableLogs()).toEqual([]);
  });

  it("skips each unreadable destination on its own and still returns its valid sibling", async () => {
    mockSelectWhere.mockResolvedValue([
      forwardRow("dest-sealed", seal("live_sk_secret_value", "dest-sealed")),
      forwardRow(TAMPERED_ID, tamperCiphertext(seal("live_sk_tampered", TAMPERED_ID))),
      forwardRow(MALFORMED_ID, "enc:v1:AAAA:BBBB:CCCC"),
      forwardRow(UNSUPPORTED_ID, `enc:v2:${seal("live_sk_old", UNSUPPORTED_ID).slice(7)}`),
      forwardRow(SWAPPED_ID, seal("live_sk_foreign", "another-destination")),
    ]);
    const { getActiveSimulcastUrls } = await setupModule();

    const urls = await getActiveSimulcastUrls("creator-1");

    expect(urls).toEqual([`${OFF_DOMAIN_URL}/live_sk_secret_value`]);

    const logs = unreadableLogs();
    expect(logs.map((log) => log.destinationId)).toEqual([
      TAMPERED_ID,
      MALFORMED_ID,
      UNSUPPORTED_ID,
      SWAPPED_ID,
    ]);
    expect(logs.map((log) => log.reason)).toEqual([
      "authentication_failed",
      "malformed",
      "unsupported_version",
      "authentication_failed",
    ]);
    for (const log of logs) {
      expect(log).toMatchObject({ creatorId: "creator-1", operation: "forward" });
    }
    const logged = JSON.stringify(mockLogger.warn.mock.calls);
    for (const secret of ["live_sk_secret_value", "live_sk_tampered", "live_sk_old", "live_sk_foreign"]) {
      expect(logged).not.toContain(secret);
    }
    expect(logged).not.toContain("enc:v1:");
    expect(logged).not.toContain("rtmp://");
    expect(mockUpdate).not.toHaveBeenCalled();
  });
});

describe("the prefix policy is the only source of a displayed prefix", () => {
  it("exposes nothing of a key of eight characters or less and eight characters of a longer one", () => {
    expect(deriveSimulcastStreamKeyPrefix("sixchr")).toBe("");
    expect(deriveSimulcastStreamKeyPrefix(SHORT_KEY)).toBe("");
    expect(deriveSimulcastStreamKeyPrefix(LONG_KEY)).toBe("rotated_");
  });
});
