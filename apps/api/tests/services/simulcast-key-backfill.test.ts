import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ValidationError } from "@snc/shared";

import {
  decryptSimulcastStreamKey,
  encryptSimulcastStreamKey,
} from "../../src/lib/simulcast-crypto.js";
import {
  TEST_BETTER_AUTH_SECRET,
  TEST_SIMULCAST_ENCRYPTION_KEY,
} from "../helpers/test-constants.js";

// The simulcast key backfill against a replaced database, with the real envelope
// crypto and a fixed key. The scan only classifies; apply rewrites a legacy row under
// a predicate on the value it read, re-reads after a miss, and gives up after a
// bounded number of retries; the report names counts and ids, never a stored value.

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

type CredentialRow = { id: string; streamKey: string };

const legacyRow = (id: string, streamKey = `legacy-key-${id}`): CredentialRow => ({ id, streamKey });
const sealedRow = (id: string, streamKey = `sealed-key-${id}`): CredentialRow => ({
  id,
  streamKey: seal(streamKey, id),
});
const tamperedRow = (id: string): CredentialRow => {
  const parts = seal(`sealed-key-${id}`, id).split(":");
  const ciphertext = Buffer.from(parts[4] ?? "", "base64url");
  ciphertext[0] = (ciphertext[0] ?? 0) ^ 1;
  parts[4] = ciphertext.toString("base64url");
  return { id, streamKey: parts.join(":") };
};

// ── Mocks ──

/** One batch of the id-ordered scan: `.select().from().where().orderBy().limit(100)`. */
const mockScan = vi.fn<() => Promise<CredentialRow[]>>();
/** The single-row re-read after a missed update: `.select().from().where().limit(1)`. */
const mockReread = vi.fn<() => Promise<CredentialRow[]>>();
const mockLimit = vi.fn((rows: number) => (rows === 1 ? mockReread() : mockScan()));
const mockSelectWhere = vi.fn(() => ({ orderBy: () => ({ limit: mockLimit }), limit: mockLimit }));
const mockSelectFrom = vi.fn(() => ({ where: mockSelectWhere }));
const mockSelect = vi.fn(() => ({ from: mockSelectFrom }));

const mockUpdateReturning = vi.fn<() => Promise<Array<{ id: string }>>>();
const mockUpdateWhere = vi.fn(() => ({ returning: mockUpdateReturning }));
const mockUpdateSet = vi.fn<(payload: Record<string, unknown>) => { where: typeof mockUpdateWhere }>(() => ({ where: mockUpdateWhere }));
const mockUpdate = vi.fn(() => ({ set: mockUpdateSet }));

const mockDb = { select: mockSelect, update: mockUpdate };

const updatePayload = (): Record<string, unknown> => mockUpdateSet.mock.calls.at(-1)?.[0] ?? {};

const setupModule = async () => {
  vi.doMock("../../src/db/connection.js", () => ({ db: mockDb }));
  vi.doMock("../../src/config.js", () => ({ config: KEY_SOURCE }));
  return await import("../../src/services/simulcast-key-backfill.js");
};

beforeEach(() => {
  mockScan.mockResolvedValue([]);
  mockReread.mockResolvedValue([]);
  mockUpdateReturning.mockResolvedValue([{ id: "updated" }]);
});

afterEach(() => {
  vi.resetModules();
});

// ── Tests ──

describe("parseSimulcastKeyBackfillArgs", () => {
  it.each([
    { args: [], mode: "dry-run" },
    { args: ["--apply"], mode: "apply" },
    { args: ["--check"], mode: "check" },
  ])("reads $args as the $mode mode", async ({ args, mode }) => {
    const { parseSimulcastKeyBackfillArgs } = await setupModule();

    expect(parseSimulcastKeyBackfillArgs(args)).toBe(mode);
  });

  it.each([
    { args: ["--apply", "--check"] },
    { args: ["--check", "--apply"] },
    { args: ["--apply", "--apply"] },
    { args: ["--unknown"] },
    { args: ["apply"] },
    { args: ["--"] },
    { args: ["legacy-row-id"] },
    { args: ["--apply", "extra"] },
    { args: [""] },
  ])("refuses $args with the usage line", async ({ args }) => {
    const { parseSimulcastKeyBackfillArgs } = await setupModule();

    expect(() => parseSimulcastKeyBackfillArgs(args)).toThrowError(
      expect.objectContaining({ name: "ValidationError", message: expect.stringContaining("Usage:") }),
    );
  });
});

describe("simulcastKeyBackfillExitCode", () => {
  it.each([
    { mode: "dry-run" as const, summary: { legacy: 3, unreadable: 0, conflicts: 0 }, exitCode: 0 },
    { mode: "check" as const, summary: { legacy: 3, unreadable: 0, conflicts: 0 }, exitCode: 1 },
    { mode: "check" as const, summary: { legacy: 0, unreadable: 0, conflicts: 0 }, exitCode: 0 },
    { mode: "apply" as const, summary: { legacy: 0, unreadable: 1, conflicts: 0 }, exitCode: 1 },
    { mode: "apply" as const, summary: { legacy: 0, unreadable: 0, conflicts: 1 }, exitCode: 1 },
    { mode: "apply" as const, summary: { legacy: 0, unreadable: 0, conflicts: 0 }, exitCode: 0 },
  ])("$mode with $summary exits $exitCode", async ({ mode, summary, exitCode }) => {
    const { simulcastKeyBackfillExitCode } = await setupModule();
    const full = { legacy: 0, valid: 0, unreadable: 0, encrypted: 0, conflicts: 0, unreadableIds: [], conflictIds: [] };

    expect(simulcastKeyBackfillExitCode(mode, { ...full, ...summary })).toBe(exitCode);
  });
});

describe("runSimulcastKeyBackfill", () => {
  it.each([{ mode: "dry-run" as const }, { mode: "check" as const }])(
    "only classifies rows in $mode mode",
    async ({ mode }) => {
    mockScan.mockResolvedValue([
      legacyRow("row-legacy"),
      sealedRow("row-valid"),
      tamperedRow("row-broken"),
    ]);
    const { runSimulcastKeyBackfill } = await setupModule();

    const summary = await runSimulcastKeyBackfill(mode, { keySource: KEY_SOURCE });

    expect(summary).toMatchObject({
      legacy: 1,
      valid: 1,
      unreadable: 1,
      encrypted: 0,
      conflicts: 0,
      unreadableIds: ["row-broken"],
      conflictIds: [],
    });
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(mockSelectWhere).toHaveBeenCalledTimes(1);
  });

  it("classifies a stored value that is empty or not a supported envelope as unreadable", async () => {
    mockScan.mockResolvedValue([
      { id: "row-empty", streamKey: "" },
      { id: "row-v2", streamKey: `enc:v2:${seal("x", "row-v2").slice(7)}` },
      { id: "row-malformed", streamKey: "enc:v1:AAAA:BBBB" },
      sealedRow("row-valid"),
    ]);
    const { runSimulcastKeyBackfill } = await setupModule();

    const summary = await runSimulcastKeyBackfill("check", { keySource: KEY_SOURCE });

    expect(summary).toMatchObject({
      legacy: 0,
      valid: 1,
      unreadable: 3,
      unreadableIds: ["row-empty", "row-v2", "row-malformed"],
    });
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("continues past a full batch in id order", async () => {
    const firstBatch = Array.from({ length: 100 }, (_, index) => sealedRow(`row-${String(index).padStart(3, "0")}`));
    mockScan
      .mockResolvedValueOnce(firstBatch)
      .mockResolvedValueOnce([legacyRow("row-zzz")]);
    const { runSimulcastKeyBackfill } = await setupModule();

    const summary = await runSimulcastKeyBackfill("dry-run", { keySource: KEY_SOURCE });

    expect(summary).toMatchObject({ legacy: 1, valid: 100 });
    expect(mockLimit).toHaveBeenNthCalledWith(1, 100);
    expect(mockLimit).toHaveBeenNthCalledWith(2, 100);
  });

  it("stops after a short final batch", async () => {
    mockScan.mockResolvedValueOnce([legacyRow("row-a"), legacyRow("row-b")]);
    const { runSimulcastKeyBackfill } = await setupModule();

    await runSimulcastKeyBackfill("dry-run", { keySource: KEY_SOURCE });

    expect(mockScan).toHaveBeenCalledTimes(1);
  });

  it("reports counts and ids only, never a stored value", async () => {
    mockScan.mockResolvedValue([legacyRow("row-legacy"), sealedRow("row-valid"), tamperedRow("row-broken")]);
    const { runSimulcastKeyBackfill } = await setupModule();

    const summary = await runSimulcastKeyBackfill("apply", { keySource: KEY_SOURCE });
    const report = JSON.stringify(summary);

    expect(report).not.toContain("legacy-key-row-legacy");
    expect(report).not.toContain("sealed-key-");
    expect(report).not.toContain("enc:");
  });

  describe("apply", () => {
    it("encrypts only legacy rows, each under its own id, and leaves valid envelopes alone", async () => {
      mockScan.mockResolvedValue([legacyRow("row-legacy"), sealedRow("row-valid")]);
      const { runSimulcastKeyBackfill } = await setupModule();

      const summary = await runSimulcastKeyBackfill("apply", { keySource: KEY_SOURCE });

      expect(mockUpdate).toHaveBeenCalledTimes(1);
      const payload = updatePayload();
      expect(payload.streamKey).toMatch(/^enc:v1:/);
      expect(open(String(payload.streamKey), "row-legacy")).toBe("legacy-key-row-legacy");
      expect(summary).toMatchObject({
        legacy: 0,
        valid: 1,
        encrypted: 1,
        conflicts: 0,
        unreadableIds: [],
        conflictIds: [],
      });
    });

    it("is idempotent: a second pass over the sealed rows changes nothing", async () => {
      const { runSimulcastKeyBackfill } = await setupModule();
      mockScan.mockResolvedValueOnce([legacyRow("row-legacy")]);
      await runSimulcastKeyBackfill("apply", { keySource: KEY_SOURCE });

      const persisted = String(updatePayload().streamKey);
      mockUpdate.mockClear();
      mockScan.mockResolvedValueOnce([{ id: "row-legacy", streamKey: persisted }]);
      const second = await runSimulcastKeyBackfill("apply", { keySource: KEY_SOURCE });

      expect(mockUpdate).not.toHaveBeenCalled();
      expect(second).toMatchObject({ legacy: 0, valid: 1, encrypted: 0 });
    });

    it("still reports an unreadable envelope, and rewrites nothing for it", async () => {
      mockScan.mockResolvedValue([legacyRow("row-legacy"), tamperedRow("row-broken")]);
      const { runSimulcastKeyBackfill } = await setupModule();

      const summary = await runSimulcastKeyBackfill("apply", { keySource: KEY_SOURCE });

      expect(mockUpdate).toHaveBeenCalledTimes(1);
      expect(summary).toMatchObject({ encrypted: 1, unreadable: 1, unreadableIds: ["row-broken"] });
    });

    it("leaves a legacy row as a reported conflict when every attempt misses", async () => {
      mockScan.mockResolvedValueOnce([legacyRow("row-legacy")]);
      mockReread.mockResolvedValue([legacyRow("row-legacy", "rewritten-legacy-value")]);
      mockUpdateReturning.mockResolvedValue([]);
      const { runSimulcastKeyBackfill } = await setupModule();

      const summary = await runSimulcastKeyBackfill("apply", { keySource: KEY_SOURCE });

      // The first attempt and three retries, then the row is reported, never looped on.
      expect(mockUpdate).toHaveBeenCalledTimes(4);
      expect(summary).toMatchObject({
        encrypted: 0,
        conflicts: 1,
        conflictIds: ["row-legacy"],
        unreadableIds: [],
      });
    });

    it("retries against the newly read value when a concurrent writer left legacy plaintext", async () => {
      const concurrent = legacyRow("row-legacy", "concurrent-legacy-value");
      mockScan.mockResolvedValueOnce([legacyRow("row-legacy")]);
      mockReread.mockResolvedValue([concurrent]);
      mockUpdateReturning
        .mockResolvedValueOnce([]) // the predicate still names the value that was scanned
        .mockResolvedValueOnce([{ id: "row-legacy" }]);
      const { runSimulcastKeyBackfill } = await setupModule();

      const summary = await runSimulcastKeyBackfill("apply", { keySource: KEY_SOURCE });

      expect(mockUpdate).toHaveBeenCalledTimes(2);
      expect(open(String(updatePayload().streamKey), "row-legacy")).toBe("concurrent-legacy-value");
      expect(summary).toMatchObject({ encrypted: 1, conflicts: 0, conflictIds: [] });
    });

    it("authenticates and skips a row a concurrent writer already sealed", async () => {
      mockScan.mockResolvedValueOnce([legacyRow("row-legacy")]);
      mockReread.mockResolvedValue([{ id: "row-legacy", streamKey: seal("sealed-by-other-writer", "row-legacy") }]);
      mockUpdateReturning.mockResolvedValueOnce([]);
      const { runSimulcastKeyBackfill } = await setupModule();

      const summary = await runSimulcastKeyBackfill("apply", { keySource: KEY_SOURCE });

      expect(mockUpdate).toHaveBeenCalledTimes(1);
      expect(summary).toMatchObject({ valid: 1, encrypted: 0, conflicts: 0, unreadableIds: [] });
    });

    it("reports a row a concurrent writer left unreadable, and does not overwrite it", async () => {
      mockScan.mockResolvedValueOnce([legacyRow("row-legacy")]);
      mockReread.mockResolvedValue([tamperedRow("row-legacy")]);
      mockUpdateReturning.mockResolvedValueOnce([]);
      const { runSimulcastKeyBackfill } = await setupModule();

      const summary = await runSimulcastKeyBackfill("apply", { keySource: KEY_SOURCE });

      expect(mockUpdate).toHaveBeenCalledTimes(1);
      expect(summary).toMatchObject({ encrypted: 0, conflicts: 0, unreadable: 1, unreadableIds: ["row-legacy"] });
    });

    it("moves on when the row was deleted while it was being processed", async () => {
      mockScan.mockResolvedValueOnce([legacyRow("row-legacy"), legacyRow("row-after")]);
      mockReread.mockResolvedValueOnce([]);
      mockUpdateReturning
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ id: "row-after" }]);
      const { runSimulcastKeyBackfill } = await setupModule();

      const summary = await runSimulcastKeyBackfill("apply", { keySource: KEY_SOURCE });

      expect(mockUpdate).toHaveBeenCalledTimes(2);
      expect(summary).toMatchObject({
        legacy: 0,
        valid: 0,
        encrypted: 1,
        conflicts: 0,
        unreadableIds: [],
        conflictIds: [],
      });
    });

    it("propagates a database failure without retrying the row", async () => {
      mockScan.mockResolvedValueOnce([legacyRow("row-legacy")]);
      mockUpdateReturning.mockRejectedValueOnce(new Error("database unavailable"));
      const { runSimulcastKeyBackfill } = await setupModule();

      await expect(runSimulcastKeyBackfill("apply", { keySource: KEY_SOURCE })).rejects.toThrow("database unavailable");

      expect(mockUpdate).toHaveBeenCalledTimes(1);
      expect(mockReread).not.toHaveBeenCalled();
    });
  });
});
