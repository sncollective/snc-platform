import { test, expect } from "@playwright/test";

import { startCreatorChannelStream } from "./helpers/creator-channel-stream.js";
import { acquireMayaChannelLock } from "./helpers/maya-channel-lock.js";
import { fetchCreatorQueueStatus, fetchHlsManifestSnapshot } from "./helpers/playback-probes.js";
import { resetMayaProgramming } from "./helpers/test-control.js";
import { PLAYOUT_SPECS_SKIPPED, PLAYOUT_SKIP_REASON } from "./helpers/playout-stack.js";

// Requires the full playout stack (Liquidsoap + SRS), not provisioned in CI test-e2e.
test.skip(PLAYOUT_SPECS_SKIPPED, PLAYOUT_SKIP_REASON);

const STUDIO_TOUR_TITLE = "Studio Tour 2026";
const PLAYBACK_PROOF_TIMEOUT_MS = 90_000;
const POLL_INTERVALS_MS = [1_000, 2_000, 5_000];

test.describe("Creator-channel queued playback machine proof", () => {
  test.use({ storageState: "auth/stakeholder.json" });

  let releaseMayaLock: (() => Promise<void>) | null = null;

  test.beforeEach(async ({}, testInfo) => {
    if (testInfo.project.name !== "chromium" && testInfo.project.name !== "chromium-playout") return;
    releaseMayaLock = await acquireMayaChannelLock("creator-channel-playback");
  });

  test.afterEach(async ({ request }, testInfo) => {
    if (testInfo.project.name !== "chromium" && testInfo.project.name !== "chromium-playout") return;
    try {
      await resetMayaProgramming(request, {
        channelActive: false,
        syncPlaybackEngine: true,
      });
    } finally {
      if (releaseMayaLock) {
        await releaseMayaLock();
        releaseMayaLock = null;
      }
    }
  });

  test("promotes Maya's queued content to nowPlaying and grows the channel HLS manifest", async ({
    page,
    request,
  }, testInfo) => {
    test.setTimeout(300_000);
    test.skip(
      testInfo.project.name !== "chromium" && testInfo.project.name !== "chromium-playout",
      "Creator playback proof mutates Maya's shared queue; chromium-only avoids cross-project DB races.",
    );

    const { seed, hlsUrl } = await startCreatorChannelStream(request, page.context().request);

    const queueStatus = await fetchCreatorQueueStatus(page.context().request, seed.channelId);
    expect(queueStatus.nowPlaying?.title).toBe(STUDIO_TOUR_TITLE);

    // The stream is live; pin the segments published so far, then prove more follow.
    let baselineSegments: string[] = [];
    await expect
      .poll(
        async () => {
          const snapshot = await fetchHlsManifestSnapshot(request, hlsUrl);
          baselineSegments = snapshot.segmentUris;
          return snapshot.segmentUris.length;
        },
        {
          message: "Creator-channel HLS manifest should publish at least one media segment",
          timeout: PLAYBACK_PROOF_TIMEOUT_MS,
          intervals: POLL_INTERVALS_MS,
        },
      )
      .toBeGreaterThan(0);

    const baselineSegmentSet = new Set(baselineSegments);
    await expect
      .poll(
        async () => {
          const snapshot = await fetchHlsManifestSnapshot(request, hlsUrl);
          return snapshot.segmentUris.filter((uri) => !baselineSegmentSet.has(uri)).length;
        },
        {
          message: "Creator-channel HLS manifest should expose new media segments over time",
          timeout: PLAYBACK_PROOF_TIMEOUT_MS,
          intervals: POLL_INTERVALS_MS,
        },
      )
      .toBeGreaterThan(0);
  });
});
