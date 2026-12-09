/**
 * Integration test: the content-pool search term matches literally.
 *
 * `searchAvailableContent` builds a LIKE pattern from the operator's term.
 * Proves against REAL PostgreSQL that `%`, `_` and `\` in the term match
 * themselves instead of acting as wildcards or escapes — a unit test with a
 * mocked `db` cannot show how the database reads the pattern. Plain terms are
 * covered alongside them so the escaping is shown not to break ordinary
 * substring search.
 *
 * The channel is platform-owned so both branches of the search run: ready
 * playout items and every creator's ready content.
 *
 * Requires: real dev DB (PostgreSQL) accessible via DATABASE_URL in .env.
 * Run with: bun run --filter @snc/api test:integration
 */

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

// ── Isolation note ──
// vi.resetModules() is NOT used before each test because the service under test
// is imported fresh per test; the integration harness uses process isolation
// (pool: "forks") so there is no cross-file singleton bleed.

afterEach(() => {
  vi.resetModules();
});

// ── Stable test IDs ──
// Prefixed so they can be deleted in cleanup even if a test fails partway.
const PREFIX = "test-pool-search";
const CREATOR_ID = `${PREFIX}-creator`;
const CHANNEL_ID = `${PREFIX}-channel`;
const CONTENT_PERCENT_ID = `${PREFIX}-content-percent`;
const CONTENT_UNDERSCORE_ID = `${PREFIX}-content-underscore`;
const CONTENT_BACKSLASH_ID = `${PREFIX}-content-backslash`;
const CONTENT_PLAIN_ID = `${PREFIX}-content-plain`;
const ITEM_PERCENT_ID = `${PREFIX}-item-percent`;
const ITEM_PLAIN_ID = `${PREFIX}-item-plain`;

const CONTENT_IDS = [
  CONTENT_PERCENT_ID,
  CONTENT_UNDERSCORE_ID,
  CONTENT_BACKSLASH_ID,
  CONTENT_PLAIN_ID,
];
const ITEM_IDS = [ITEM_PERCENT_ID, ITEM_PLAIN_ID];

// ── Cleanup helper ──
// Deletes in FK-safe order: channel_content → content → playout_items →
// channels → creator_profiles.
// Called both in beforeEach (clean slate) and afterEach (leave no traces).
const cleanupFixtures = async (): Promise<void> => {
  const { db } = await import("../../../src/db/connection.js");
  const { channelContent } = await import(
    "../../../src/db/schema/playout-queue.schema.js"
  );
  const { content } = await import("../../../src/db/schema/content.schema.js");
  const { playoutItems } = await import("../../../src/db/schema/playout.schema.js");
  const { channels } = await import("../../../src/db/schema/streaming.schema.js");
  const { creatorProfiles } = await import(
    "../../../src/db/schema/creator.schema.js"
  );
  const { inArray } = await import("drizzle-orm");

  await db
    .delete(channelContent)
    .where(inArray(channelContent.channelId, [CHANNEL_ID]));
  await db.delete(content).where(inArray(content.id, CONTENT_IDS));
  await db.delete(playoutItems).where(inArray(playoutItems.id, ITEM_IDS));
  await db.delete(channels).where(inArray(channels.id, [CHANNEL_ID]));
  await db
    .delete(creatorProfiles)
    .where(inArray(creatorProfiles.id, [CREATOR_ID]));
};

// ── Seed helper ──
const seedFixtures = async (): Promise<void> => {
  const { db } = await import("../../../src/db/connection.js");
  const { channels } = await import("../../../src/db/schema/streaming.schema.js");
  const { content } = await import("../../../src/db/schema/content.schema.js");
  const { creatorProfiles } = await import(
    "../../../src/db/schema/creator.schema.js"
  );
  const { playoutItems } = await import("../../../src/db/schema/playout.schema.js");

  await db
    .insert(creatorProfiles)
    .values({ id: CREATOR_ID, displayName: "Pool Search Test Creator" });

  // A platform-owned channel draws from playout items and every creator's
  // content, so one search exercises both branches of the query. Inactive, so
  // a concurrent config regeneration never renders this row.
  await db.insert(channels).values({
    id: CHANNEL_ID,
    name: "Pool Search Test Channel",
    ownership: "platform",
    role: "playout",
    srsStreamName: CHANNEL_ID,
    isActive: false,
  });

  // Ready videos: one title per LIKE metacharacter, and one with none.
  await db.insert(content).values([
    {
      id: CONTENT_PERCENT_ID,
      creatorId: CREATOR_ID,
      type: "video",
      title: "100% Real",
      processingStatus: "ready",
    },
    {
      id: CONTENT_UNDERSCORE_ID,
      creatorId: CREATOR_ID,
      type: "video",
      title: "under_score",
      processingStatus: "ready",
    },
    {
      id: CONTENT_BACKSLASH_ID,
      creatorId: CREATOR_ID,
      type: "video",
      title: "back\\slash",
      processingStatus: "ready",
    },
    {
      id: CONTENT_PLAIN_ID,
      creatorId: CREATOR_ID,
      type: "video",
      title: "plain title",
      processingStatus: "ready",
    },
  ]);

  await db.insert(playoutItems).values([
    {
      id: ITEM_PERCENT_ID,
      title: "50% Off",
      s3KeyPrefix: `${PREFIX}/`,
      processingStatus: "ready",
      position: 9001,
    },
    {
      id: ITEM_PLAIN_ID,
      title: "plain item",
      s3KeyPrefix: `${PREFIX}/`,
      processingStatus: "ready",
      position: 9002,
    },
  ]);
};

// ── Tests ──

describe("content-pool search (real DB)", () => {
  beforeEach(async () => {
    await cleanupFixtures();
    await seedFixtures();
  });

  afterEach(cleanupFixtures);

  it.each([
    // Unescaped, `%` becomes a wildcard that matches every title.
    { term: "%", matches: [CONTENT_PERCENT_ID, ITEM_PERCENT_ID] },
    { term: "100%", matches: [CONTENT_PERCENT_ID] },
    // Unescaped, `_` matches any single character, so every title qualifies.
    { term: "_", matches: [CONTENT_UNDERSCORE_ID] },
    // Unescaped, a lone `\` escapes the closing wildcard, leaving a pattern only
    // a title ending in `%` can satisfy.
    { term: "\\", matches: [CONTENT_BACKSLASH_ID] },
    // Ordinary substring search is unchanged by the escaping.
    { term: "plain", matches: [CONTENT_PLAIN_ID, ITEM_PLAIN_ID] },
  ])("reads $term in the search term literally", async ({ term, matches }) => {
    const { searchAvailableContent } = await import(
      "../../../src/services/playout/content-pool.js"
    );

    const result = await searchAvailableContent(CHANNEL_ID, term);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.map((candidate) => candidate.id).sort()).toEqual(
      [...matches].sort(),
    );
  });
});
