/**
 * Integration test: `deactivatePlayoutChannel` 409 guard and core-protection projections
 * against real PostgreSQL.
 *
 * Exercises the actual SQL predicate (`role = 'broadcast'`, `is_active = true`,
 * `default_playout_channel_id = channelId`) against PostgreSQL while mocking only
 * Liquidsoap config regeneration and health polling so no live playout engine is restarted.
 *
 * Covers:
 * - Active broadcast fallback playout channel returns 409 Conflict (`ConflictError`),
 *   remains `is_active = true` in PostgreSQL, and is projected with `isCoreProtected: true`
 *   in `getActiveChannels` and `listActivePlayoutChannels`.
 * - Unreferenced active playout channel deactivates cleanly (`is_active = false`) even
 *   while an active broadcast channel exists referencing a different fallback channel.
 * - Active playout channel referenced only by an inactive (`is_active = false`) broadcast
 *   channel deactivates cleanly (`is_active = false`).
 * - Non-playout channels (e.g. a broadcast channel ID) return 404 (`NotFoundError`).
 *
 * Requires: real dev DB (PostgreSQL) accessible via DATABASE_URL in .env.
 * Run with: bun run --filter @snc/api test:integration
 */

import { describe, it, expect, beforeEach, afterEach, afterAll, vi } from "vitest";
import { ok } from "@snc/shared";

const { mockRegenerateAndRestart, mockWaitForHealth } = vi.hoisted(() => ({
  mockRegenerateAndRestart: vi.fn(),
  mockWaitForHealth: vi.fn(),
}));

vi.mock("../../../src/services/liquidsoap-config.js", () => ({
  regenerateAndRestart: mockRegenerateAndRestart,
  waitForHealth: mockWaitForHealth,
}));

// ── Stable test IDs ──

const PREFIX = "test-deact-guard";
const ACTIVE_FALLBACK_PLAYOUT_ID = `${PREFIX}-playout-protected`;
const UNREFERENCED_PLAYOUT_ID = `${PREFIX}-playout-unreferenced`;
const INACTIVE_REF_PLAYOUT_ID = `${PREFIX}-playout-inactive-ref`;
const ACTIVE_BROADCAST_ID = `${PREFIX}-broadcast-active`;
const INACTIVE_BROADCAST_ID = `${PREFIX}-broadcast-inactive`;

const BROADCAST_IDS = [ACTIVE_BROADCAST_ID, INACTIVE_BROADCAST_ID];
const PLAYOUT_IDS = [
  ACTIVE_FALLBACK_PLAYOUT_ID,
  UNREFERENCED_PLAYOUT_ID,
  INACTIVE_REF_PLAYOUT_ID,
];

// ── Fixture helpers ──

const cleanupFixtures = async (): Promise<void> => {
  const { db } = await import("../../../src/db/connection.js");
  const { channels } = await import("../../../src/db/schema/streaming.schema.js");
  const { inArray } = await import("drizzle-orm");

  await db.delete(channels).where(inArray(channels.id, BROADCAST_IDS));
  await db.delete(channels).where(inArray(channels.id, PLAYOUT_IDS));
};

const seedFixtures = async (): Promise<void> => {
  const { db } = await import("../../../src/db/connection.js");
  const { channels } = await import("../../../src/db/schema/streaming.schema.js");

  await db.insert(channels).values([
    {
      id: ACTIVE_FALLBACK_PLAYOUT_ID,
      name: "Guard Test Protected Fallback",
      ownership: "platform",
      role: "playout",
      srsStreamName: ACTIVE_FALLBACK_PLAYOUT_ID,
      isActive: true,
    },
    {
      id: UNREFERENCED_PLAYOUT_ID,
      name: "Guard Test Unreferenced Playout",
      ownership: "platform",
      role: "playout",
      srsStreamName: UNREFERENCED_PLAYOUT_ID,
      isActive: true,
    },
    {
      id: INACTIVE_REF_PLAYOUT_ID,
      name: "Guard Test Inactive Broadcast Fallback",
      ownership: "platform",
      role: "playout",
      srsStreamName: INACTIVE_REF_PLAYOUT_ID,
      isActive: true,
    },
    {
      id: ACTIVE_BROADCAST_ID,
      name: "Guard Test Active Broadcast",
      ownership: "platform",
      role: "broadcast",
      srsStreamName: ACTIVE_BROADCAST_ID,
      defaultPlayoutChannelId: ACTIVE_FALLBACK_PLAYOUT_ID,
      isActive: true,
    },
    {
      id: INACTIVE_BROADCAST_ID,
      name: "Guard Test Inactive Broadcast",
      ownership: "platform",
      role: "broadcast",
      srsStreamName: INACTIVE_BROADCAST_ID,
      defaultPlayoutChannelId: INACTIVE_REF_PLAYOUT_ID,
      isActive: false,
    },
  ]);
};

const readChannelIsActive = async (channelId: string): Promise<boolean | undefined> => {
  const { db } = await import("../../../src/db/connection.js");
  const { channels } = await import("../../../src/db/schema/streaming.schema.js");
  const { eq } = await import("drizzle-orm");

  const [row] = await db
    .select({ isActive: channels.isActive })
    .from(channels)
    .where(eq(channels.id, channelId));

  return row?.isActive;
};

// ── Tests ──

describe("deactivatePlayoutChannel guard & core protection (real DB)", () => {
  beforeEach(async () => {
    mockRegenerateAndRestart.mockResolvedValue(ok(undefined));
    mockWaitForHealth.mockResolvedValue(true);
    await cleanupFixtures();
    await seedFixtures();
  });

  afterEach(async () => {
    await cleanupFixtures();
    vi.resetModules();
  });

  afterAll(async () => {
    await cleanupFixtures();
  });

  it("returns 409 Conflict, keeps the row active, and marks isCoreProtected for an active broadcast fallback", async () => {
    const { ConflictError } = await import("@snc/shared");
    const {
      deactivatePlayoutChannel,
      getActiveChannels,
      listActivePlayoutChannels,
    } = await import("../../../src/services/channels.js");

    const activeChannels = await getActiveChannels();
    const activeBroadcast = activeChannels.find((ch) => ch.id === ACTIVE_BROADCAST_ID);
    const protectedChannel = activeChannels.find((ch) => ch.id === ACTIVE_FALLBACK_PLAYOUT_ID);
    const unreferencedChannel = activeChannels.find((ch) => ch.id === UNREFERENCED_PLAYOUT_ID);
    const inactiveRefChannel = activeChannels.find((ch) => ch.id === INACTIVE_REF_PLAYOUT_ID);

    expect(activeBroadcast?.defaultPlayoutChannelId).toBe(ACTIVE_FALLBACK_PLAYOUT_ID);
    expect(protectedChannel?.isCoreProtected).toBe(true);
    expect(unreferencedChannel?.isCoreProtected).toBe(false);
    expect(inactiveRefChannel?.isCoreProtected).toBe(false);

    const playoutChannels = await listActivePlayoutChannels();
    expect(
      playoutChannels.find((ch) => ch.id === ACTIVE_FALLBACK_PLAYOUT_ID)?.isCoreProtected,
    ).toBe(true);
    expect(
      playoutChannels.find((ch) => ch.id === UNREFERENCED_PLAYOUT_ID)?.isCoreProtected,
    ).toBe(false);
    expect(
      playoutChannels.find((ch) => ch.id === INACTIVE_REF_PLAYOUT_ID)?.isCoreProtected,
    ).toBe(false);

    const result = await deactivatePlayoutChannel(ACTIVE_FALLBACK_PLAYOUT_ID);

    expect(result.ok).toBe(false);
    if (result.ok) return;

    expect(result.error).toBeInstanceOf(ConflictError);
    expect(result.error.statusCode).toBe(409);
    expect(result.error.code).toBe("CONFLICT");
    expect(result.error.message).toContain("Guard Test Protected Fallback");
    expect(result.error.message).toContain("Guard Test Active Broadcast");
    expect(mockRegenerateAndRestart).not.toHaveBeenCalled();
    expect(mockWaitForHealth).not.toHaveBeenCalled();

    expect(await readChannelIsActive(ACTIVE_FALLBACK_PLAYOUT_ID)).toBe(true);
  });

  it("deactivates an unreferenced active playout channel even when an active broadcast exists", async () => {
    const { deactivatePlayoutChannel } = await import(
      "../../../src/services/channels.js"
    );

    const result = await deactivatePlayoutChannel(UNREFERENCED_PLAYOUT_ID);

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.value).toEqual({ engineRestarting: true, engineReady: true });
    expect(mockRegenerateAndRestart).toHaveBeenCalledTimes(1);
    expect(mockWaitForHealth).toHaveBeenCalledTimes(1);

    expect(await readChannelIsActive(UNREFERENCED_PLAYOUT_ID)).toBe(false);
    expect(await readChannelIsActive(ACTIVE_FALLBACK_PLAYOUT_ID)).toBe(true);
  });

  it("deactivates a playout channel referenced only by an inactive broadcast channel", async () => {
    const { deactivatePlayoutChannel } = await import(
      "../../../src/services/channels.js"
    );

    const result = await deactivatePlayoutChannel(INACTIVE_REF_PLAYOUT_ID);

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.value).toEqual({ engineRestarting: true, engineReady: true });
    expect(mockRegenerateAndRestart).toHaveBeenCalledTimes(1);
    expect(mockWaitForHealth).toHaveBeenCalledTimes(1);

    expect(await readChannelIsActive(INACTIVE_REF_PLAYOUT_ID)).toBe(false);
  });

  it("returns 404 NotFoundError when given a broadcast channel id instead of a playout channel", async () => {
    const { NotFoundError } = await import("@snc/shared");
    const { deactivatePlayoutChannel } = await import(
      "../../../src/services/channels.js"
    );

    const result = await deactivatePlayoutChannel(ACTIVE_BROADCAST_ID);

    expect(result.ok).toBe(false);
    if (result.ok) return;

    expect(result.error).toBeInstanceOf(NotFoundError);
    expect(result.error.statusCode).toBe(404);
    expect(result.error.code).toBe("NOT_FOUND");
    expect(mockRegenerateAndRestart).not.toHaveBeenCalled();
    expect(mockWaitForHealth).not.toHaveBeenCalled();
    expect(await readChannelIsActive(ACTIVE_BROADCAST_ID)).toBe(true);
  });
});
