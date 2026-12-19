import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { inArray } from "drizzle-orm";

import { db } from "../../src/db/connection.js";
import { config } from "../../src/config.js";
import { content } from "../../src/db/schema/content.schema.js";
import { creatorProfiles } from "../../src/db/schema/creator.schema.js";
import { channelContent } from "../../src/db/schema/playout-queue.schema.js";
import { playoutItems } from "../../src/db/schema/playout.schema.js";
import { channels } from "../../src/db/schema/streaming.schema.js";
import { resolvePoolNextUri } from "../../src/services/editorial-control.js";
import { formatAnnotatedLiquidsoapUri } from "../../src/services/liquidsoap-client.js";

const PREFIX = "test-platform-pool-next";
const CHANNEL_ID = `${PREFIX}-channel`;
const CREATOR_ID = `${PREFIX}-creator`;
const PLAYED_CONTENT_ID = `${PREFIX}-content-played`;
const NEVER_PLAYED_CONTENT_ID = `${PREFIX}-content-never-played`;
const PENDING_CONTENT_ID = `${PREFIX}-content-pending`;
const AUDIO_CONTENT_ID = `${PREFIX}-content-audio`;
const READY_CONTENT_ID = `${PREFIX}-content-ready`;
const PENDING_PLAYOUT_ITEM_ID = `${PREFIX}-item-pending`;
const READY_PLAYOUT_ITEM_ID = `${PREFIX}-item-ready`;

const CONTENT_IDS = [
  PLAYED_CONTENT_ID,
  NEVER_PLAYED_CONTENT_ID,
  PENDING_CONTENT_ID,
  AUDIO_CONTENT_ID,
  READY_CONTENT_ID,
];
const PLAYOUT_ITEM_IDS = [PENDING_PLAYOUT_ITEM_ID, READY_PLAYOUT_ITEM_ID];
const BUCKET = config.S3_BUCKET ?? "snc-storage";

const cleanupFixtures = async (): Promise<void> => {
  await db.delete(channelContent).where(inArray(channelContent.channelId, [CHANNEL_ID]));
  await db.delete(content).where(inArray(content.id, CONTENT_IDS));
  await db.delete(playoutItems).where(inArray(playoutItems.id, PLAYOUT_ITEM_IDS));
  await db.delete(channels).where(inArray(channels.id, [CHANNEL_ID]));
  await db.delete(creatorProfiles).where(inArray(creatorProfiles.id, [CREATOR_ID]));
};

const seedChannel = async (): Promise<void> => {
  await db.insert(creatorProfiles).values({
    id: CREATOR_ID,
    displayName: "Platform Pool Test Creator",
  });
  await db.insert(channels).values({
    id: CHANNEL_ID,
    name: "Platform Pool Test Channel",
    ownership: "platform",
    role: "playout",
    srsStreamName: CHANNEL_ID,
    isActive: true,
  });
};

describe("platform pool next rotation (real DB)", () => {
  beforeEach(async () => {
    await cleanupFixtures();
    await seedChannel();
  });

  afterEach(async () => {
    await cleanupFixtures();
    vi.resetModules();
  });

  it("chooses a never-played ready item before an already-played ready item", async () => {
    await db.insert(content).values([
      {
        id: PLAYED_CONTENT_ID,
        creatorId: CREATOR_ID,
        type: "video",
        title: "Already played",
        mediaKey: "platform-pool/played.mp4",
        processingStatus: "ready",
      },
      {
        id: NEVER_PLAYED_CONTENT_ID,
        creatorId: CREATOR_ID,
        type: "video",
        title: "Never played",
        mediaKey: "platform-pool/never-played.mp4",
        processingStatus: "ready",
      },
    ]);
    await db.insert(channelContent).values([
      {
        id: `${PREFIX}-pool-played`,
        channelId: CHANNEL_ID,
        contentId: PLAYED_CONTENT_ID,
        lastPlayedAt: new Date("2026-01-01T00:00:00Z"),
      },
      {
        id: `${PREFIX}-pool-never-played`,
        channelId: CHANNEL_ID,
        contentId: NEVER_PLAYED_CONTENT_ID,
        lastPlayedAt: null,
      },
    ]);

    const uri = await resolvePoolNextUri(CHANNEL_ID, { allCreators: true });

    expect(uri).toBe(
      formatAnnotatedLiquidsoapUri(
        `s3://${BUCKET}/platform-pool/never-played.mp4`,
        "Never played",
      ),
    );
  });

  it("skips unready and non-video content even when it is least recently played", async () => {
    await db.insert(content).values([
      {
        id: PENDING_CONTENT_ID,
        creatorId: CREATOR_ID,
        type: "video",
        title: "Processing video",
        mediaKey: "platform-pool/pending.mp4",
        processingStatus: "processing",
      },
      {
        id: AUDIO_CONTENT_ID,
        creatorId: CREATOR_ID,
        type: "audio",
        title: "Ready audio",
        mediaKey: "platform-pool/audio.mp3",
        processingStatus: "ready",
      },
      {
        id: READY_CONTENT_ID,
        creatorId: CREATOR_ID,
        type: "video",
        title: "Ready video",
        mediaKey: "platform-pool/ready.mp4",
        processingStatus: "ready",
      },
    ]);
    await db.insert(channelContent).values([
      {
        id: `${PREFIX}-pool-pending`,
        channelId: CHANNEL_ID,
        contentId: PENDING_CONTENT_ID,
        lastPlayedAt: new Date("2026-01-01T00:00:00Z"),
      },
      {
        id: `${PREFIX}-pool-audio`,
        channelId: CHANNEL_ID,
        contentId: AUDIO_CONTENT_ID,
        lastPlayedAt: new Date("2026-01-02T00:00:00Z"),
      },
      {
        id: `${PREFIX}-pool-ready`,
        channelId: CHANNEL_ID,
        contentId: READY_CONTENT_ID,
        lastPlayedAt: new Date("2026-01-03T00:00:00Z"),
      },
    ]);

    const uri = await resolvePoolNextUri(CHANNEL_ID, { allCreators: true });

    expect(uri).toBe(
      formatAnnotatedLiquidsoapUri(
        `s3://${BUCKET}/platform-pool/ready.mp4`,
        "Ready video",
      ),
    );
  });

  it("skips an unready playout item even when its source key resolves", async () => {
    await db.insert(playoutItems).values([
      {
        id: PENDING_PLAYOUT_ITEM_ID,
        title: "Pending playout item",
        s3KeyPrefix: "platform-pool/",
        sourceKey: "platform-pool/pending-item.mp4",
        processingStatus: "pending",
        position: 1,
      },
      {
        id: READY_PLAYOUT_ITEM_ID,
        title: "Ready playout item",
        s3KeyPrefix: "platform-pool/",
        sourceKey: "platform-pool/ready-item.mp4",
        processingStatus: "ready",
        position: 2,
      },
    ]);
    await db.insert(channelContent).values([
      {
        id: `${PREFIX}-pool-pending-item`,
        channelId: CHANNEL_ID,
        playoutItemId: PENDING_PLAYOUT_ITEM_ID,
        lastPlayedAt: new Date("2026-01-01T00:00:00Z"),
      },
      {
        id: `${PREFIX}-pool-ready-item`,
        channelId: CHANNEL_ID,
        playoutItemId: READY_PLAYOUT_ITEM_ID,
        lastPlayedAt: new Date("2026-01-02T00:00:00Z"),
      },
    ]);

    const uri = await resolvePoolNextUri(CHANNEL_ID, { allCreators: true });

    expect(uri).toBe(
      formatAnnotatedLiquidsoapUri(
        `s3://${BUCKET}/platform-pool/ready-item.mp4`,
        "Ready playout item",
      ),
    );
  });
});
