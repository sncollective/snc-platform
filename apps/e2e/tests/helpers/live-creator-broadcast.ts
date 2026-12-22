import { randomBytes } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import { request as httpRequest } from "node:http";

import { expect } from "@playwright/test";
import type { APIRequestContext } from "@playwright/test";

import { USERS } from "../../fixtures/test-users.js";

// ── Types ──

/** A creator broadcast that is on air, held open until `stop` is called. */
export type LiveCreatorBroadcast = {
  /** The `live-ingest` channel the publish brought on air; `/live?channel=<id>` opens its chat. */
  readonly channelId: string;
  /** End the publish, wait for the unpublish to settle, and revoke the key it used. */
  stop(): Promise<void>;
};

type StreamKeyCreated = { id: string; rawKey: string };

type StreamingStatus = {
  channels: ReadonlyArray<{
    id: string;
    role: string;
    liveState: string;
    creator: { handle: string | null } | null;
  }>;
};

type FfmpegProcess = {
  readonly child: ChildProcess;
  /** True once the process has ended, by itself or by signal. */
  hasExited(): boolean;
  /** What ffmpeg wrote to stderr: at this log level, only errors. */
  diagnostics(): string;
};

// ── Constants ──

/**
 * The `/live` chat panel opens only while a creator is on air (`live-creator`), a state only a
 * real RTMP publish produces: scheduled playout keeps the chat closed. Where the media stack is
 * up (the local dev stack; never the CI job) this publishes a synthetic test pattern under a
 * temporary stream key, so a journey can send messages through the real panel.
 */
const SRS_RTMP_BASE_URL = "rtmp://localhost:1935/live";

/** The key rides the publish URL's query string; `on_publish` reads it from there. */
const STREAM_NAME = "e2e-founder-chat";

const KEY_NAME = "e2e-founder-chat";

const GO_LIVE_TIMEOUT_MS = 30_000;
const OFF_AIR_TIMEOUT_MS = 30_000;
const POLL_INTERVALS_MS = [500, 1_000, 2_000];
const EXIT_GRACE_MS = 5_000;
const UPGRADE_PROBE_TIMEOUT_MS = 5_000;

// ── Private Helpers ──

/**
 * True when ffmpeg is on PATH. The broadcast needs its libx264 + RTMP output, which the
 * recorder bundled with Playwright does not provide.
 */
const hasFfmpeg = (): boolean =>
  spawnSync("ffmpeg", ["-version"], { stdio: "ignore" }).status === 0;

/**
 * True when `webUrl` forwards a `/api/chat/ws` upgrade to the API, probed with a bare
 * handshake (the chat socket accepts anonymous connections and only refuses to send). This
 * checks the transport the page depends on, never the chat itself, so a chat regression can
 * still only fail, never skip.
 */
const chatSocketForwarded = (webUrl: string): Promise<boolean> =>
  new Promise((resolve) => {
    const probe = httpRequest(new URL("/api/chat/ws", webUrl), {
      headers: {
        Connection: "Upgrade",
        Upgrade: "websocket",
        "Sec-WebSocket-Version": "13",
        "Sec-WebSocket-Key": randomBytes(16).toString("base64"),
      },
      timeout: UPGRADE_PROBE_TIMEOUT_MS,
    });
    probe.on("upgrade", () => {
      probe.destroy();
      resolve(true);
    });
    probe.on("response", (response) => {
      response.resume();
      resolve(false);
    });
    probe.on("timeout", () => {
      probe.destroy();
      resolve(false);
    });
    probe.on("error", () => resolve(false));
    probe.end();
  });

/** The creator profile the demo seed gives the stakeholder, resolved by handle. */
const resolveCreatorId = async (creator: APIRequestContext): Promise<string> => {
  const response = await creator.get("/api/me/creators");
  if (!response.ok()) {
    throw new Error(`Listing the creator's profiles failed with ${response.status()}`);
  }
  const body = (await response.json()) as {
    creators: ReadonlyArray<{ id: string; handle: string | null }>;
  };
  const profile = body.creators.find((entry) => entry.handle === USERS.maya.handle);
  if (profile === undefined) {
    throw new Error(`The demo seed has no creator profile with handle ${USERS.maya.handle}`);
  }
  return profile.id;
};

/** The on-air `live-ingest` channel of Maya's profile, or null while she is off air. */
const findOnAirChannel = async (request: APIRequestContext): Promise<string | null> => {
  const response = await request.get("/api/streaming/status");
  if (!response.ok()) return null;
  const body = (await response.json()) as StreamingStatus;
  const channel = body.channels.find(
    (entry) =>
      entry.role === "live-ingest" &&
      entry.creator?.handle === USERS.maya.handle &&
      entry.liveState === "live-creator",
  );
  return channel?.id ?? null;
};

/** Publish a synthetic audio/video test pattern to SRS under the given key. */
const startFfmpeg = (rawKey: string): FfmpegProcess => {
  const child = spawn(
    "ffmpeg",
    [
      "-hide_banner",
      "-loglevel",
      "error",
      "-re",
      "-f",
      "lavfi",
      "-i",
      "testsrc=size=640x360:rate=25",
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=440:sample_rate=44100",
      "-c:v",
      "libx264",
      "-preset",
      "ultrafast",
      "-tune",
      "zerolatency",
      "-pix_fmt",
      "yuv420p",
      "-g",
      "50",
      "-c:a",
      "aac",
      "-b:a",
      "96k",
      "-f",
      "flv",
      `${SRS_RTMP_BASE_URL}/${STREAM_NAME}?key=${encodeURIComponent(rawKey)}`,
    ],
    { stdio: ["ignore", "ignore", "pipe"] },
  );
  let stderr = "";
  child.stderr?.on("data", (chunk: Buffer) => {
    stderr += chunk.toString();
  });
  child.on("error", (error) => {
    stderr += String(error);
  });
  return {
    child,
    hasExited: () => child.exitCode !== null || child.signalCode !== null,
    diagnostics: () => stderr.trim(),
  };
};

/** End the publish and resolve once the process is gone; SRS then fires `on_unpublish`. */
const stopFfmpeg = async (ffmpeg: FfmpegProcess): Promise<void> => {
  if (ffmpeg.hasExited()) return;
  const exited = new Promise<void>((resolve) => ffmpeg.child.once("exit", () => resolve()));
  ffmpeg.child.kill("SIGKILL");
  await Promise.race([exited, new Promise<void>((resolve) => setTimeout(resolve, EXIT_GRACE_MS))]);
};

const revokeKey = async (
  creator: APIRequestContext,
  creatorId: string,
  keyId: string,
): Promise<void> => {
  const response = await creator.delete(`/api/streaming/keys/${creatorId}/${keyId}`);
  if (!response.ok()) {
    throw new Error(`Revoking the stream key failed with ${response.status()}`);
  }
};

// ── Public API ──

/**
 * Why the `/live` chat journey cannot run against `webUrl` here, or null when it can. The
 * chat panel needs a creator broadcast, which needs ffmpeg for the test publish, and a chat
 * socket: a web server reaches the API's `/api/chat/ws` only through a proxy that carries
 * WebSocket upgrades (the Vite dev server where `VITE_API_URL` is configured, or a reverse
 * proxy such as the staging Caddy).
 */
export const liveChatUnavailableReason = async (webUrl: string): Promise<string | null> => {
  if (!hasFfmpeg()) {
    return "ffmpeg is not installed; the live-chat journey publishes a test RTMP stream";
  }
  if (!(await chatSocketForwarded(webUrl))) {
    return `${webUrl} does not forward /api/chat/ws upgrades to the API, so the /live chat panel cannot connect`;
  }
  return null;
};

/**
 * Bring Maya's creator channel on air with a synthetic RTMP publish, so `/live` opens its real
 * chat panel.
 *
 * `creator` is Maya's signed-in API context (she owns the profile, so she can mint a stream
 * key); `request` is any context that can read the public streaming status of the API under
 * test. Resolves once that status lists her `live-ingest` channel as `live-creator`; the
 * publish then runs until `stop()`, which ends it, waits for the unpublish to settle and
 * revokes the key. A failure before go-live cleans up the same way and rethrows.
 *
 * @throws When the key cannot be minted, ffmpeg exits before the channel is on air, or the
 *   status does not report her on air inside the timeout.
 */
export const startLiveCreatorBroadcast = async (
  creator: APIRequestContext,
  request: APIRequestContext,
): Promise<LiveCreatorBroadcast> => {
  const creatorId = await resolveCreatorId(creator);
  const created = await creator.post(`/api/streaming/keys/${creatorId}`, {
    data: { name: KEY_NAME },
  });
  if (created.status() !== 201) {
    throw new Error(
      `Minting the stream key failed with ${created.status()}: ${await created.text()}`,
    );
  }
  const key = (await created.json()) as StreamKeyCreated;
  const ffmpeg = startFfmpeg(key.rawKey);

  const stop = async (): Promise<void> => {
    await stopFfmpeg(ffmpeg);
    await expect
      .poll(() => findOnAirChannel(request), {
        message: "The creator channel should go off air once the publish ends",
        timeout: OFF_AIR_TIMEOUT_MS,
        intervals: POLL_INTERVALS_MS,
      })
      .toBeNull();
    await revokeKey(creator, creatorId, key.id);
  };

  try {
    await expect
      .poll(
        async () => {
          if (ffmpeg.hasExited()) {
            throw new Error(
              `ffmpeg exited before the channel went on air: ${ffmpeg.diagnostics()}`,
            );
          }
          return findOnAirChannel(request);
        },
        {
          message: "Streaming status should list Maya's channel as live-creator",
          timeout: GO_LIVE_TIMEOUT_MS,
          intervals: POLL_INTERVALS_MS,
        },
      )
      .not.toBeNull();

    const channelId = await findOnAirChannel(request);
    if (channelId === null) {
      throw new Error("The channel went off air before the broadcast was returned");
    }
    return { channelId, stop };
  } catch (error) {
    await stop().catch(() => {});
    throw error;
  }
};
