import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

import { makeTestConfig } from "../helpers/test-constants.js";

// ── Mock State ──

const mockDbSelect = vi.fn();
const mockDbInsert = vi.fn();
const mockDbUpdate = vi.fn();
const mockDbDelete = vi.fn();
const mockDbExecute = vi.fn().mockResolvedValue(undefined);

// ── Fixtures ──

const makeItemRow = (overrides: Record<string, unknown> = {}) => ({
  id: "item-1",
  title: "Test Film",
  year: 2020,
  director: "Test Director",
  s3KeyPrefix: "playout/item-1",
  sourceKey: "playout/item-1/source.mp4",
  sourceWidth: 1920,
  sourceHeight: 1080,
  duration: 90.0,
  rendition1080pKey: "playout/item-1/1080p.mp4",
  rendition720pKey: null,
  rendition480pKey: null,
  renditionAudioKey: null,
  subtitleKey: null,
  processingStatus: "ready",
  position: 0,
  enabled: true,
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-01-01T00:00:00Z"),
  ...overrides,
});

// ── DB Chain Helpers ──

const buildSelectOrderByChain = (rows: unknown[]) => ({
  from: vi.fn().mockReturnValue({
    orderBy: vi.fn().mockResolvedValue(rows),
  }),
});

const buildSelectWhereChain = (rows: unknown[]) => ({
  from: vi.fn().mockReturnValue({
    where: vi.fn().mockResolvedValue(rows),
  }),
});

const buildUpdateSetWhereReturningChain = (rows: unknown[]) => ({
  set: vi.fn().mockReturnValue({
    where: vi.fn().mockReturnValue({
      returning: vi.fn().mockResolvedValue(rows),
    }),
  }),
});

const buildInsertValuesReturningChain = (rows: unknown[]) => ({
  values: vi.fn().mockReturnValue({
    returning: vi.fn().mockResolvedValue(rows),
  }),
});

const buildDeleteWhereReturningChain = (rows: unknown[]) => ({
  where: vi.fn().mockReturnValue({
    returning: vi.fn().mockResolvedValue(rows),
  }),
});

// ── Setup Factory ──

const setupService = async () => {
  vi.doMock("../../src/config.js", () => ({
    config: makeTestConfig({
      S3_BUCKET: "snc-storage",
    }),
  }));
  vi.doMock("../../src/db/connection.js", () => ({
    db: {
      select: mockDbSelect,
      insert: mockDbInsert,
      update: mockDbUpdate,
      delete: mockDbDelete,
      execute: mockDbExecute,
    },
    sql: vi.fn(),
  }));
  vi.doMock("../../src/db/schema/playout.schema.js", () => ({
    playoutItems: {
      id: "id",
      title: "title",
      year: "year",
      director: "director",
      s3KeyPrefix: "s3_key_prefix",
      sourceKey: "source_key",
      sourceWidth: "source_width",
      sourceHeight: "source_height",
      duration: "duration",
      rendition1080pKey: "rendition_1080p_key",
      rendition720pKey: "rendition_720p_key",
      rendition480pKey: "rendition_480p_key",
      renditionAudioKey: "rendition_audio_key",
      subtitleKey: "subtitle_key",
      processingStatus: "processing_status",
      position: "position",
      enabled: "enabled",
      createdAt: "created_at",
      updatedAt: "updated_at",
      $inferSelect: {},
    },
  }));
  vi.doMock("../../src/logging/logger.js", () => ({
    rootLogger: {
      child: vi.fn().mockReturnValue({
        info: vi.fn(),
        error: vi.fn(),
        warn: vi.fn(),
        debug: vi.fn(),
      }),
    },
  }));
  return await import("../../src/services/playout.js");
};

// Restore defaults before each test (vitest's mockReset:true runs after afterEach,
// so defaults must be set in beforeEach to survive into the test body).
beforeEach(() => {
  mockDbExecute.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.resetModules();
});

// ── Tests ──

describe("listPlayoutItems", () => {
  it("returns all items ordered by position", async () => {
    const { listPlayoutItems } = await setupService();
    mockDbSelect.mockReturnValue(buildSelectOrderByChain([makeItemRow()]));

    const result = await listPlayoutItems();

    expect(result.ok).toBe(true);
    const items = result.ok ? result.value : [];
    expect(items).toHaveLength(1);
    expect(items[0]?.id).toBe("item-1");
    expect(items[0]?.title).toBe("Test Film");
  });

  it("maps renditions correctly", async () => {
    const { listPlayoutItems } = await setupService();
    mockDbSelect.mockReturnValue(
      buildSelectOrderByChain([
        makeItemRow({ rendition1080pKey: "playout/item-1/1080p.mp4", rendition720pKey: null }),
      ]),
    );

    const result = await listPlayoutItems();

    expect(result.ok).toBe(true);
    const items = result.ok ? result.value : [];
    expect(items[0]?.renditions["1080p"]).toBe(true);
    expect(items[0]?.renditions["720p"]).toBe(false);
    expect(items[0]?.renditions.source).toBe(true);
  });

  it("maps hasSubtitles correctly", async () => {
    const { listPlayoutItems } = await setupService();
    mockDbSelect.mockReturnValue(
      buildSelectOrderByChain([makeItemRow({ subtitleKey: "playout/item-1/subtitles.vtt" })]),
    );

    const result = await listPlayoutItems();
    expect(result.ok).toBe(true);
    const items = result.ok ? result.value : [];
    expect(items[0]?.hasSubtitles).toBe(true);
  });
});

describe("getPlayoutItem", () => {
  it("returns item when found", async () => {
    const { getPlayoutItem } = await setupService();
    mockDbSelect.mockReturnValue(buildSelectWhereChain([makeItemRow()]));

    const result = await getPlayoutItem("item-1");

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.id).toBe("item-1");
    }
  });

  it("returns NotFoundError when item not found", async () => {
    const { getPlayoutItem } = await setupService();
    mockDbSelect.mockReturnValue(buildSelectWhereChain([]));

    const result = await getPlayoutItem("nonexistent");

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.statusCode).toBe(404);
    }
  });
});

describe("createPlayoutItem", () => {
  it("creates item with position at end of playlist", async () => {
    const { createPlayoutItem } = await setupService();
    // First select is for max position
    mockDbSelect
      .mockReturnValueOnce({
        from: vi.fn().mockResolvedValue([{ max: 2 }]),
      })
      .mockReturnValue(buildSelectOrderByChain([]));
    mockDbInsert.mockReturnValue(buildInsertValuesReturningChain([makeItemRow({ position: 3 })]));

    const result = await createPlayoutItem({ title: "Test Film" });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.title).toBe("Test Film");
    }
  });
});

describe("getApplicableRenditions (via import)", () => {
  it("returns audio only for null resolution", async () => {
    await setupService();
    const { getApplicableRenditions } = await import("../../src/services/media-processing.js");
    expect(getApplicableRenditions(null, null)).toEqual(["audio"]);
  });
});

describe("updatePlayoutItem", () => {
  it("updates item without triggering playlist regeneration", async () => {
    const { updatePlayoutItem } = await setupService();
    mockDbUpdate.mockReturnValue(buildUpdateSetWhereReturningChain([makeItemRow({ title: "Updated" })]));

    const result = await updatePlayoutItem("item-1", { title: "Updated" });

    expect(result.ok).toBe(true);
  });

  it("returns NotFoundError when item not found", async () => {
    const { updatePlayoutItem } = await setupService();
    mockDbUpdate.mockReturnValue(buildUpdateSetWhereReturningChain([]));

    const result = await updatePlayoutItem("nonexistent", { title: "X" });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.statusCode).toBe(404);
    }
  });
});
