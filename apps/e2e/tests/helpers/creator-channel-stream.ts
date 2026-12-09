import { expect } from "@playwright/test";
import type { APIRequestContext } from "@playwright/test";

import {
  fetchChannelHlsUrl,
  fetchCreatorQueueStatus,
  fetchHlsManifestSnapshot,
  queueCreatorContent,
} from "./playback-probes.js";
import { seedMayaProgramming } from "./test-control.js";
import type { MayaProgrammingState } from "./test-control.js";

// ── Types ──

/** A creator channel that is streaming its seeded content. */
export type CreatorChannelStream = {
  /** What the test-control seed created: channel, creator and content ids. */
  seed: MayaProgrammingState;
  /** The channel's publicly listed HLS URL; its media playlist already has a segment. */
  hlsUrl: string;
};

// ── Constants ──

/** Time for Liquidsoap to start playing the queued content on a loaded machine. */
const NOW_PLAYING_TIMEOUT_MS = 90_000;
const HLS_URL_TIMEOUT_MS = 30_000;
const FIRST_SEGMENT_TIMEOUT_MS = 90_000;
const SETUP_POLL_INTERVALS_MS = [1_000, 2_000, 5_000];

// ── Public API ──

/**
 * Bring Maya's creator channel to a streaming state for a playback proof, so each
 * spec states its own proof once instead of repeating the setup.
 *
 * Seeds her programming pool with the channel active and the playback engine synced,
 * queues the seeded content, then waits by rendezvous (never a fixed sleep) until
 * Liquidsoap has promoted that content to `nowPlaying`, streaming status lists the
 * channel's HLS URL, and the channel's manifest publishes at least one media segment.
 *
 * `request` is the unauthenticated request, which reads the public streaming status;
 * `authenticatedRequest` carries the stakeholder session the creator-scoped queue
 * route requires.
 *
 * @throws When the seed, the queue insert or any polled precondition fails inside
 *   its timeout.
 */
export const startCreatorChannelStream = async (
  request: APIRequestContext,
  authenticatedRequest: APIRequestContext,
): Promise<CreatorChannelStream> => {
  const seed = await seedMayaProgramming(request, {
    pool: true,
    queue: false,
    channelActive: true,
    syncPlaybackEngine: true,
  });

  const queued = await queueCreatorContent(authenticatedRequest, seed.channelId, seed.contentId);
  expect(queued.contentId).toBe(seed.contentId);

  // The queued content is promoted to nowPlaying through the real track-event path.
  await expect
    .poll(
      async () => {
        const status = await fetchCreatorQueueStatus(authenticatedRequest, seed.channelId);
        return status.nowPlaying?.contentId ?? null;
      },
      {
        message: "Liquidsoap track-event should promote the seeded content to creator nowPlaying",
        timeout: NOW_PLAYING_TIMEOUT_MS,
        intervals: SETUP_POLL_INTERVALS_MS,
      },
    )
    .toBe(seed.contentId);

  let hlsUrl: string | null = null;
  await expect
    .poll(
      async () => {
        hlsUrl = await fetchChannelHlsUrl(request, seed.channelId);
        return hlsUrl;
      },
      {
        message: "Streaming status should expose Maya's creator-channel HLS URL",
        timeout: HLS_URL_TIMEOUT_MS,
        intervals: SETUP_POLL_INTERVALS_MS,
      },
    )
    .not.toBeNull();
  if (hlsUrl === null) throw new Error("Streaming status did not expose a creator-channel HLS URL");
  const streamUrl: string = hlsUrl;

  await expect
    .poll(
      async () => (await fetchHlsManifestSnapshot(request, streamUrl)).segmentUris.length,
      {
        message: "Creator-channel HLS manifest should publish at least one media segment",
        timeout: FIRST_SEGMENT_TIMEOUT_MS,
        intervals: SETUP_POLL_INTERVALS_MS,
      },
    )
    .toBeGreaterThan(0);

  return { seed, hlsUrl: streamUrl };
};
