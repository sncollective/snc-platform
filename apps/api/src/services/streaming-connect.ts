import { randomBytes } from "node:crypto";

import { AppError, ok, err } from "@snc/shared";
import type { Result } from "@snc/shared";

import { config } from "../config.js";
import { createOAuthPkcePair, createOAuthStateStore } from "../lib/oauth-state-store.js";
import { rootLogger } from "../logging/logger.js";

const logger = rootLogger.child({ service: "streaming-connect" });

// ── Types ──

export interface ConnectStartResult {
  authorizationUrl: string;
  state: string;
}

export interface StreamingCredentials {
  platform: ConnectPlatform;
  rtmpUrl: string;
  streamKey: string;
}

/** A streaming platform with an OAuth connect flow. */
type ConnectPlatform = "twitch" | "youtube";

// ── CSRF State Store ──

interface StateEntry {
  userId: string;
  creatorId: string;
  platform: ConnectPlatform;
  codeVerifier: string;
}

const stateStore = createOAuthStateStore<StateEntry>();

// ── Private Helpers ──

/** Build the OAuth redirect URI for a given streaming platform. */
const buildRedirectUri = (platform: ConnectPlatform): string =>
  `${config.BETTER_AUTH_URL}/api/streaming/connect/${platform}/callback`;

/**
 * Resolve the CSRF state a callback echoes to the user and creator that started
 * the connect flow, and consume it so the same callback cannot be replayed.
 *
 * An unknown state is refused and leaves the store untouched. An expired state,
 * or one issued for another platform, is refused and discarded. The error code
 * carries the handling platform's name (`TWITCH_INVALID_STATE`,
 * `YOUTUBE_STATE_EXPIRED`, …): the callback routes match on it to redirect to
 * login instead of raising the error.
 */
const consumeConnectState = (state: string, platform: ConnectPlatform): Result<StateEntry> => {
  const stateError = (suffix: string, message: string): AppError =>
    new AppError(`${platform.toUpperCase()}_${suffix}`, message, 400);

  const consumed = stateStore.consume(state);
  if (consumed.status === "invalid") {
    return err(stateError("INVALID_STATE", "Invalid or expired OAuth state"));
  }
  if (consumed.status === "expired") {
    return err(stateError("STATE_EXPIRED", "OAuth state has expired"));
  }

  const entry = consumed.value;
  if (entry.platform !== platform) {
    return err(stateError("WRONG_PLATFORM", "State was issued for a different platform"));
  }
  return ok(entry);
};

// ── Twitch ──

/**
 * Generate a Twitch OAuth authorization URL for streaming connect.
 * Returns the URL and a CSRF state token stored in memory.
 */
export function startTwitchConnect(
  userId: string,
  creatorId: string,
): Result<ConnectStartResult> {
  if (!config.TWITCH_CLIENT_ID) {
    return err(new AppError("TWITCH_NOT_CONFIGURED", "Twitch is not configured", 503));
  }

  const state = randomBytes(32).toString("hex");
  const { codeVerifier, codeChallenge } = createOAuthPkcePair();
  stateStore.set(state, {
    userId,
    creatorId,
    platform: "twitch",
    codeVerifier,
  });

  const params = new URLSearchParams({
    client_id: config.TWITCH_CLIENT_ID,
    redirect_uri: buildRedirectUri("twitch"),
    response_type: "code",
    scope: "channel:read:stream_key user:read:email",
    state,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
  });

  const authorizationUrl = `https://id.twitch.tv/oauth2/authorize?${params.toString()}`;
  return ok({ authorizationUrl, state });
}

/**
 * Handle the Twitch OAuth callback: validate state, exchange code for token,
 * fetch user info and stream key. Returns RTMP URL and stream key.
 */
export async function handleTwitchCallback(
  code: string,
  state: string,
): Promise<Result<{ credentials: StreamingCredentials; userId: string; creatorId: string }>> {
  const stateResult = consumeConnectState(state, "twitch");
  if (!stateResult.ok) return stateResult;
  const { userId, creatorId, codeVerifier } = stateResult.value;

  if (!config.TWITCH_CLIENT_ID || !config.TWITCH_CLIENT_SECRET) {
    return err(new AppError("TWITCH_NOT_CONFIGURED", "Twitch is not configured", 503));
  }

  // Exchange code for token
  let tokenResponse: Response;
  try {
    tokenResponse = await fetch("https://id.twitch.tv/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: config.TWITCH_CLIENT_ID,
        client_secret: config.TWITCH_CLIENT_SECRET,
        code,
        code_verifier: codeVerifier,
        grant_type: "authorization_code",
        redirect_uri: buildRedirectUri("twitch"),
      }),
    });
  } catch (e) {
    logger.error({ error: e instanceof Error ? e.message : String(e) }, "Twitch token exchange fetch failed");
    return err(new AppError("TWITCH_UNREACHABLE", "Could not reach Twitch", 502));
  }

  if (!tokenResponse.ok) {
    logger.error({ status: tokenResponse.status }, "Twitch token exchange rejected");
    return err(new AppError("TWITCH_TOKEN_FAILED", "Failed to exchange authorization code", 502));
  }

  const tokenData = (await tokenResponse.json()) as { access_token: string };

  // Fetch user info to get broadcaster_id
  let userResponse: Response;
  try {
    userResponse = await fetch("https://api.twitch.tv/helix/users", {
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
        "Client-Id": config.TWITCH_CLIENT_ID,
      },
    });
  } catch (e) {
    logger.error({ error: e instanceof Error ? e.message : String(e) }, "Twitch user fetch failed");
    return err(new AppError("TWITCH_UNREACHABLE", "Could not reach Twitch", 502));
  }

  if (!userResponse.ok) {
    return err(new AppError("TWITCH_USER_FAILED", "Failed to fetch Twitch user info", 502));
  }

  const userData = (await userResponse.json()) as { data: Array<{ id: string }> };
  const broadcasterId = userData.data[0]?.id;

  if (!broadcasterId) {
    return err(new AppError("TWITCH_USER_FAILED", "No Twitch user found", 502));
  }

  // Fetch stream key
  let keyResponse: Response;
  try {
    keyResponse = await fetch(
      `https://api.twitch.tv/helix/streams/key?broadcaster_id=${broadcasterId}`,
      {
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
          "Client-Id": config.TWITCH_CLIENT_ID,
        },
      },
    );
  } catch (e) {
    logger.error({ error: e instanceof Error ? e.message : String(e) }, "Twitch stream key fetch failed");
    return err(new AppError("TWITCH_UNREACHABLE", "Could not reach Twitch", 502));
  }

  if (!keyResponse.ok) {
    return err(new AppError("TWITCH_KEY_FAILED", "Failed to fetch Twitch stream key", 502));
  }

  const keyData = (await keyResponse.json()) as { data: Array<{ stream_key: string }> };
  const streamKey = keyData.data[0]?.stream_key;

  if (!streamKey) {
    return err(new AppError("TWITCH_KEY_FAILED", "No stream key returned by Twitch", 502));
  }

  logger.info({ event: "twitch_connect_success", userId, creatorId }, "Twitch streaming connect completed");

  return ok({
    credentials: {
      platform: "twitch",
      rtmpUrl: "rtmp://live.twitch.tv/app",
      streamKey,
    },
    userId,
    creatorId,
  });
}

// ── YouTube ──

/**
 * Generate a YouTube OAuth authorization URL for streaming connect.
 * Returns the URL and a CSRF state token stored in memory.
 */
export function startYouTubeConnect(
  userId: string,
  creatorId: string,
): Result<ConnectStartResult> {
  if (!config.YOUTUBE_CLIENT_ID) {
    return err(new AppError("YOUTUBE_NOT_CONFIGURED", "YouTube is not configured", 503));
  }

  const state = randomBytes(32).toString("hex");
  const { codeVerifier, codeChallenge } = createOAuthPkcePair();
  stateStore.set(state, {
    userId,
    creatorId,
    platform: "youtube",
    codeVerifier,
  });

  const params = new URLSearchParams({
    client_id: config.YOUTUBE_CLIENT_ID,
    redirect_uri: buildRedirectUri("youtube"),
    response_type: "code",
    scope: "https://www.googleapis.com/auth/youtube.force-ssl",
    access_type: "offline",
    state,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
  });

  const authorizationUrl = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  return ok({ authorizationUrl, state });
}

/**
 * Handle the YouTube OAuth callback: validate state, exchange code for token,
 * fetch live stream ingestion info. Returns RTMP URL and stream key.
 */
export async function handleYouTubeCallback(
  code: string,
  state: string,
): Promise<Result<{ credentials: StreamingCredentials; userId: string; creatorId: string }>> {
  const stateResult = consumeConnectState(state, "youtube");
  if (!stateResult.ok) return stateResult;
  const { userId, creatorId, codeVerifier } = stateResult.value;

  if (!config.YOUTUBE_CLIENT_ID || !config.YOUTUBE_CLIENT_SECRET) {
    return err(new AppError("YOUTUBE_NOT_CONFIGURED", "YouTube is not configured", 503));
  }

  // Exchange code for token
  let tokenResponse: Response;
  try {
    tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: config.YOUTUBE_CLIENT_ID,
        client_secret: config.YOUTUBE_CLIENT_SECRET,
        code,
        code_verifier: codeVerifier,
        grant_type: "authorization_code",
        redirect_uri: buildRedirectUri("youtube"),
      }),
    });
  } catch (e) {
    logger.error({ error: e instanceof Error ? e.message : String(e) }, "YouTube token exchange fetch failed");
    return err(new AppError("YOUTUBE_UNREACHABLE", "Could not reach YouTube", 502));
  }

  if (!tokenResponse.ok) {
    logger.error({ status: tokenResponse.status }, "YouTube token exchange rejected");
    return err(new AppError("YOUTUBE_TOKEN_FAILED", "Failed to exchange authorization code", 502));
  }

  const tokenData = (await tokenResponse.json()) as { access_token: string };

  // Fetch live stream ingestion info
  let streamsResponse: Response;
  try {
    const streamsUrl = new URL("https://www.googleapis.com/youtube/v3/liveStreams");
    streamsUrl.searchParams.set("part", "cdn");
    streamsUrl.searchParams.set("mine", "true");

    streamsResponse = await fetch(streamsUrl.toString(), {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
  } catch (e) {
    logger.error({ error: e instanceof Error ? e.message : String(e) }, "YouTube live streams fetch failed");
    return err(new AppError("YOUTUBE_UNREACHABLE", "Could not reach YouTube", 502));
  }

  if (!streamsResponse.ok) {
    return err(new AppError("YOUTUBE_STREAMS_FAILED", "Failed to fetch YouTube live streams", 502));
  }

  const streamsData = (await streamsResponse.json()) as {
    items?: Array<{
      cdn?: {
        ingestionInfo?: {
          ingestionAddress?: string;
          streamName?: string;
        };
      };
    }>;
  };

  const firstStream = streamsData.items?.[0];
  const ingestionInfo = firstStream?.cdn?.ingestionInfo;

  if (!ingestionInfo?.ingestionAddress || !ingestionInfo?.streamName) {
    return err(new AppError("YOUTUBE_NO_STREAMS", "No YouTube live streams found for this account", 404));
  }

  logger.info({ event: "youtube_connect_success", userId, creatorId }, "YouTube streaming connect completed");

  return ok({
    credentials: {
      platform: "youtube",
      rtmpUrl: ingestionInfo.ingestionAddress,
      streamKey: ingestionInfo.streamName,
    },
    userId,
    creatorId,
  });
}

// ── Maintenance ──

/**
 * Remove every expired streaming-connect state with a full store scan. This is an explicit
 * maintenance hook; insertion also prunes and callbacks independently enforce their own expiry.
 */
export function cleanExpiredStates(): void {
  stateStore.prune();
}

/**
 * Clear every streaming-connect state for deterministic test or process isolation. This is not
 * a scheduled production cleanup mechanism; outstanding callbacks become invalid immediately.
 */
export function clearStreamingConnectStates(): void {
  stateStore.clear();
}
