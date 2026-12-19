import { test, expect } from "@playwright/test";

import { startCreatorChannelStream } from "./helpers/creator-channel-stream.js";
import { acquireMayaChannelLock } from "./helpers/maya-channel-lock.js";
import { resetMayaProgramming } from "./helpers/test-control.js";
import { captureVisualTriageArtifact } from "./helpers/visual-triage.js";
import { PLAYOUT_SPECS_SKIPPED, PLAYOUT_SKIP_REASON } from "./helpers/playout-stack.js";

// Requires the full playout stack (Liquidsoap + SRS), not provisioned in CI test-e2e.
test.skip(PLAYOUT_SPECS_SKIPPED, PLAYOUT_SKIP_REASON);

/**
 * Native media-element snapshot read via `page.evaluate`. The hard CI gate is
 * the native `<video>` element only — Vidstack internal state is intentionally
 * avoided so the proof reflects real browser decode, not player intent.
 */
type VideoState = {
  exists: boolean;
  readyState: number;
  currentTime: number;
  paused: boolean;
  ended: boolean;
  errorCode: number | null;
};

const readVideoState = (page: import("@playwright/test").Page) =>
  page.evaluate<VideoState>(() => {
    const video =
      document.querySelector("[data-media-player] video") ??
      document.querySelector("video");
    if (!video) {
      return { exists: false, readyState: 0, currentTime: 0, paused: true, ended: false, errorCode: null };
    }
    const el = video as HTMLVideoElement;
    return {
      exists: true,
      readyState: el.readyState,
      currentTime: el.currentTime,
      paused: el.paused,
      ended: el.ended,
      errorCode: el.error ? el.error.code : null,
    };
  });

const DECODE_TIMEOUT_MS = 30_000;
const PROGRESS_TIMEOUT_MS = 15_000;
const BROWSER_POLL_INTERVALS_MS = [250, 500, 1_000];

test.describe("Creator-channel browser playback proof (L3 hard gate)", () => {
  test.use({ storageState: "auth/stakeholder.json" });

  let releaseMayaLock: (() => Promise<void>) | null = null;

  test.beforeEach(async ({}, testInfo) => {
    if (testInfo.project.name !== "chromium" && testInfo.project.name !== "chromium-playout") return;
    releaseMayaLock = await acquireMayaChannelLock("creator-channel-browser-playback");
  });

  test.afterEach(async ({ page, request }, testInfo) => {
    if (testInfo.project.name !== "chromium" && testInfo.project.name !== "chromium-playout") return;
    try {
      // L4 visual-triage capture: when the browser-decode gate fails, retain a
      // focused player/video artifact so a vision-capable agent can inspect what
      // the user would have seen. Advisory triage only — never a CI gate; L3's
      // readyState + currentTime assertions remain the hard gate.
      if (testInfo.status !== testInfo.expectedStatus) {
        try {
          await captureVisualTriageArtifact(page, testInfo);
        } catch {
          // capture miss must never mask the real failure
        }
      }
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

  test("drives the Vidstack <video> element to decode and advance currentTime", async ({
    page,
    request,
  }, testInfo) => {
    test.setTimeout(300_000);
    test.skip(
      testInfo.project.name !== "chromium" && testInfo.project.name !== "chromium-playout",
      "Browser decode proof needs a single chromium session to avoid cross-project DB races.",
    );

    // ── Stream preconditions: the creator channel must be genuinely streaming ──
    const { seed } = await startCreatorChannelStream(request, page.context().request);

    // ── Browser decode proof ──
    await page.goto(`/live?channel=${seed.channelId}`);

    // The native <video> element rendered by Vidstack must exist before decode can be claimed.
    await expect
      .poll(
        async () => (await readVideoState(page)).exists,
        {
          message: "Vidstack should mount a native <video> element for the creator channel",
          timeout: DECODE_TIMEOUT_MS,
          intervals: BROWSER_POLL_INTERVALS_MS,
        },
      )
      .toBe(true);

    // Decode proof: the browser has a decodable frame (HAVE_CURRENT_DATA = 2).
    await expect
      .poll(
        async () => (await readVideoState(page)).readyState,
        {
          message: "Native <video> readyState should reach HAVE_CURRENT_DATA (2)",
          timeout: DECODE_TIMEOUT_MS,
          intervals: BROWSER_POLL_INTERVALS_MS,
        },
      )
      .toBeGreaterThanOrEqual(2);

    // Progress proof: currentTime advances over a bounded window after decode is reached.
    const baselineCurrentTime = (await readVideoState(page)).currentTime;

    await expect
      .poll(
        async () => (await readVideoState(page)).currentTime,
        {
          message: "Native <video> currentTime should advance after decode (playback is progressing)",
          timeout: PROGRESS_TIMEOUT_MS,
          intervals: [500, 1_000, 2_000],
        },
      )
      .toBeGreaterThan(baselineCurrentTime);
  });
});
