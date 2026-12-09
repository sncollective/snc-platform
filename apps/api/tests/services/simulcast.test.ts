import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ValidationError } from "@snc/shared";
import type { CreateSimulcastDestination } from "@snc/shared";

import type { simulcastDestinations } from "../../src/db/schema/streaming.schema.js";

// The address guard at the service boundary: a new destination's host must resolve
// publicly, and a patch is checked against the platform / RTMP URL pair the row will
// hold. The database and the resolver are replaced; the schemas and the address
// classification are real.

// ── Mocks ──

const mockSelectWhere = vi.fn();
const mockSelectFrom = vi.fn(() => ({ where: mockSelectWhere }));
const mockSelect = vi.fn(() => ({ from: mockSelectFrom }));

const mockInsertReturning = vi.fn();
const mockInsertValues = vi.fn(() => ({ returning: mockInsertReturning }));
const mockInsert = vi.fn(() => ({ values: mockInsertValues }));

const mockReturning = vi.fn();
const mockUpdateWhere = vi.fn(() => ({ returning: mockReturning }));
const mockUpdateSet = vi.fn(() => ({ where: mockUpdateWhere }));
const mockUpdate = vi.fn(() => ({ set: mockUpdateSet }));

const mockCheckCreatorPermission = vi.fn();
const mockResolveHost = vi.fn();
const mockFetch = vi.fn();
const mockLogger = { info: vi.fn(), warn: vi.fn(), error: vi.fn(), child: vi.fn() };

const mockDb = { select: mockSelect, insert: mockInsert, update: mockUpdate };

// ── Fixtures ──

type DestinationRow = typeof simulcastDestinations.$inferSelect;

const TWITCH_URL = "rtmp://live.twitch.tv/app";
const OFF_DOMAIN_URL = "rtmp://stream.example.com/live";

const makeMockDestinationRow = (overrides: Partial<DestinationRow> = {}): DestinationRow => ({
  id: "dest-1",
  platform: "twitch",
  label: "S/NC Twitch",
  rtmpUrl: TWITCH_URL,
  streamKey: "live_sk_test_key",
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
  streamKey: "sk_abc123",
};

const HOST_REFUSAL = {
  ok: false as const,
  error: new ValidationError("RTMP destination host must resolve to a public address"),
};

// ── Setup ──

const setupModule = async (config: Record<string, unknown> = {}) => {
  vi.doMock("../../src/db/connection.js", () => ({ db: mockDb }));
  vi.doMock("../../src/services/creator-team.js", () => ({
    checkCreatorPermission: mockCheckCreatorPermission,
  }));
  vi.doMock("../../src/services/simulcast-host.js", () => ({
    assertRtmpHostResolvesPublicly: mockResolveHost,
  }));
  vi.doMock("../../src/config.js", () => ({ config }));
  vi.doMock("../../src/logging/logger.js", () => ({ rootLogger: { child: mockLogger.child } }));
  return await import("../../src/services/simulcast.js");
};

beforeEach(() => {
  mockLogger.child.mockReturnValue(mockLogger);
  mockResolveHost.mockResolvedValue({ ok: true, value: undefined });
  mockCheckCreatorPermission.mockResolvedValue(true);
  mockSelectWhere.mockResolvedValue([]);
  mockInsertReturning.mockResolvedValue([makeMockDestinationRow()]);
  mockReturning.mockResolvedValue([makeMockDestinationRow()]);
});

afterEach(() => {
  vi.resetModules();
});

// ── Tests ──

describe("createSimulcastDestination", () => {
  it("inserts the destination once its host resolves publicly", async () => {
    mockInsertReturning.mockResolvedValue([
      makeMockDestinationRow({ platform: CREATE_INPUT.platform, rtmpUrl: CREATE_INPUT.rtmpUrl }),
    ]);
    const { createSimulcastDestination } = await setupModule();

    const result = await createSimulcastDestination(CREATE_INPUT);

    expect(mockResolveHost).toHaveBeenCalledWith(CREATE_INPUT.rtmpUrl);
    expect(mockInsertValues).toHaveBeenCalledWith(
      expect.objectContaining({ platform: "custom", rtmpUrl: CREATE_INPUT.rtmpUrl }),
    );
    expect(result).toMatchObject({ ok: true, value: { rtmpUrl: CREATE_INPUT.rtmpUrl } });
  });

  it("returns the host refusal and inserts nothing", async () => {
    mockResolveHost.mockResolvedValue(HOST_REFUSAL);
    const { createSimulcastDestination } = await setupModule();

    const result = await createSimulcastDestination(CREATE_INPUT);

    expect(result).toEqual(HOST_REFUSAL);
    expect(mockInsert).not.toHaveBeenCalled();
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

    expect(result).toMatchObject({ ok: true });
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
});

describe("getActiveSimulcastUrls", () => {
  it("does not hand SRS an active destination that fails the address guard", async () => {
    mockSelectWhere.mockResolvedValue([
      { id: "good", platform: "custom", rtmpUrl: OFF_DOMAIN_URL, streamKey: "key-good" },
      { id: "loopback", platform: "custom", rtmpUrl: "rtmp://127.1/app", streamKey: "key-loopback" },
      { id: "off-domain", platform: "twitch", rtmpUrl: OFF_DOMAIN_URL, streamKey: "key-off-domain" },
    ]);
    const { getActiveSimulcastUrls } = await setupModule();

    const urls = await getActiveSimulcastUrls("creator-1");

    expect(urls).toEqual([`${OFF_DOMAIN_URL}/key-good`]);
  });
});
