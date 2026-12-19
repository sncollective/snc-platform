import { createHash, timingSafeEqual } from "node:crypto";

import { and, eq, isNull, ne } from "drizzle-orm";
import { z } from "zod";

import { CHANNEL_ROLES } from "@snc/shared";
import type { ChannelRole } from "@snc/shared";

import { config } from "../config.js";
import { db } from "../db/connection.js";
import { creatorProfiles } from "../db/schema/creator.schema.js";
import { channels, streamSessions } from "../db/schema/streaming.schema.js";
import { rootLogger } from "../logging/logger.js";
import { reconcileActiveCarriedSessions } from "./broadcast-carry.js";
import { dispatchNotification } from "./notification-dispatch.js";
import { getActiveSimulcastUrls } from "./simulcast.js";
import { lookupCreatorByKeyHash } from "./stream-keys.js";
import {
  ensureLiveChannelWithChat,
  extractStreamKey,
  teardownLiveChannel,
} from "./stream-lifecycle.js";
import { closeSession, openSession } from "./stream-sessions.js";

// ── Callback Schemas ──

export const SrsOnPublishSchema = z.object({
  action: z.literal("on_publish"),
  client_id: z.string(),
  ip: z.string(),
  vhost: z.string(),
  app: z.string(),
  stream: z.string(),
  param: z.string().optional().default(""),
});

export const SrsOnUnpublishSchema = z.object({
  action: z.literal("on_unpublish"),
  client_id: z.string(),
  ip: z.string(),
  vhost: z.string(),
  app: z.string(),
  stream: z.string(),
  param: z.string().optional().default(""),
});

export const SrsOnForwardSchema = z.object({
  action: z.literal("on_forward"),
  server_id: z.string(),
  client_id: z.string(),
  ip: z.string(),
  vhost: z.string(),
  app: z.string(),
  tcUrl: z.string(),
  stream: z.string(),
  param: z.string().optional().default(""),
});

type SrsOnPublish = z.infer<typeof SrsOnPublishSchema>;
type SrsOnUnpublish = z.infer<typeof SrsOnUnpublishSchema>;
type SrsOnForward = z.infer<typeof SrsOnForwardSchema>;

type SrsCallbackResponse =
  | { readonly status: 200; readonly body: { readonly code: 0; readonly data?: { readonly urls: string[] } } }
  | { readonly status: 403; readonly body: { readonly code: 1 } };

const SAFE_SRS_CALLBACK_PAYLOAD_FIELDS = [
  "action",
  "client_id",
  "ip",
  "vhost",
  "app",
  "stream",
  "stream_id",
] as const;

/** Keep audit metadata from SRS callbacks while dropping `param`, which carries RTMP stream keys. */
const redactSrsCallbackPayload = (payload: Record<string, unknown>): Record<string, unknown> => {
  const safePayload: Record<string, unknown> = {};
  for (const field of SAFE_SRS_CALLBACK_PAYLOAD_FIELDS) {
    if (payload[field] !== undefined) {
      safePayload[field] = payload[field];
    }
  }
  return safePayload;
};

/** Resolve the role of an active channel publishing under an SRS stream name. */
const lookupActiveChannelRole = async (streamName: string): Promise<ChannelRole | null> => {
  const [channel] = await db
    .select({ role: channels.role })
    .from(channels)
    .where(
      and(
        eq(channels.srsStreamName, streamName),
        eq(channels.isActive, true),
      ),
    );

  if (!channel) return null;
  return CHANNEL_ROLES.find((role) => role === channel.role) ?? null;
};

/** Validate an SRS publish callback, open creator sessions, and fan out go-live side effects. */
export const handleSrsOnPublish = async (
  body: SrsOnPublish,
): Promise<SrsCallbackResponse> => {
  const rawKey = extractStreamKey(body.param);

  // Playout key: Liquidsoap authenticates with a dedicated key.
  // No session or channel creation — playout channels are pre-seeded.
  const playoutKey = config.PLAYOUT_STREAM_KEY;
  if (playoutKey && rawKey) {
    const a = Buffer.from(playoutKey, "utf-8");
    const b = Buffer.from(rawKey, "utf-8");
    if (a.length === b.length && timingSafeEqual(a, b)) {
      rootLogger.info(
        { event: "stream_key_accepted", ip: body.ip, stream: body.stream, source: "playout" },
        "Playout stream key accepted",
      );
      return { status: 200, body: { code: 0 } };
    }
  }

  // Per-creator key validation
  if (!rawKey) {
    rootLogger.warn(
      {
        event: "stream_key_rejected",
        ip: body.ip,
        stream: body.stream,
        reason: "missing_key",
      },
      "Stream key rejected",
    );
    return { status: 403, body: { code: 1 } };
  }

  const keyHash = createHash("sha256").update(rawKey).digest("hex");
  const lookup = await lookupCreatorByKeyHash(keyHash);

  if (!lookup) {
    rootLogger.warn(
      {
        event: "stream_key_rejected",
        ip: body.ip,
        stream: body.stream,
        reason: "invalid_key",
      },
      "Stream key rejected",
    );
    return { status: 403, body: { code: 1 } };
  }

  rootLogger.info(
    { event: "stream_key_accepted", ip: body.ip, stream: body.stream, source: "creator", creatorId: lookup.creatorId, keyId: lookup.keyId },
    "Creator stream key accepted",
  );

  const session = await openSession({
    creatorId: lookup.creatorId,
    streamKeyId: lookup.keyId,
    srsClientId: body.client_id,
    srsStreamName: body.stream,
    callbackPayload: redactSrsCallbackPayload(body),
  });

  // Create live channel + channel chat room (best-effort — don't block SRS callback)
  if (session.ok) {
    const liveChannel = await ensureLiveChannelWithChat(
      lookup.creatorId,
      session.value.sessionId,
      body.stream,
    );

    // Fetch creator profile for notification payload
    const [profile] = await db
      .select({ displayName: creatorProfiles.displayName, handle: creatorProfiles.handle })
      .from(creatorProfiles)
      .where(eq(creatorProfiles.id, lookup.creatorId));

    // Fire-and-forget go-live notification
    void dispatchNotification({
      eventType: "go_live",
      creatorId: lookup.creatorId,
      payload: {
        creatorName: profile?.displayName ?? "A creator",
        creatorId: lookup.creatorId,
        liveUrl: `${config.BETTER_AUTH_URL}/live${liveChannel ? `?channel=${encodeURIComponent(liveChannel.channelId)}` : ""}`,
      },
    }).catch((error: unknown) => {
      rootLogger.error(
        { err: error, creatorId: lookup.creatorId },
        "Failed to dispatch go-live notification",
      );
    });
  }

  return { status: 200, body: { code: 0 } };
};

/** Close an SRS stream session and tear down the live channel side effects. */
export const handleSrsOnUnpublish = async (
  body: SrsOnUnpublish,
): Promise<SrsCallbackResponse> => {
  await closeSession({
    srsClientId: body.client_id,
    callbackPayload: redactSrsCallbackPayload(body),
  });

  // Deactivate live channel and close channel chat room (best-effort)
  await teardownLiveChannel(body.client_id);

  return { status: 200, body: { code: 0 } };
};

/** Resolve SRS forward destinations for creator publishes, playout publishes, or unknown streams. */
export const handleSrsOnForward = async (
  body: SrsOnForward,
): Promise<SrsCallbackResponse> => {
  // Session lookup discriminates creator publishes from Liquidsoap-originated playout publishes.
  // Creator publishes carry a validated-stream-key session row written by on_publish;
  // Liquidsoap publishes do not. Classifying by srsClientId avoids collisions with
  // live-takeover channel rows that share a stream name with the creator's publish.
  const [session] = await db
    .select({ id: streamSessions.id, creatorId: streamSessions.creatorId })
    .from(streamSessions)
    .where(
      and(
        eq(streamSessions.srsClientId, body.client_id),
        isNull(streamSessions.endedAt),
      ),
    );

  if (session) {
    const creatorUrls = await getActiveSimulcastUrls(session.creatorId);
    await reconcileActiveCarriedSessions();

    let carriedOnBroadcast = false;
    await db.transaction(async (tx) => {
      const [broadcast] = await tx
        .select({ featuredLiveCreatorId: channels.featuredLiveCreatorId })
        .from(channels)
        .where(and(eq(channels.role, "broadcast"), eq(channels.isActive, true)))
        .limit(1)
        .for("update");

      if (
        !broadcast ||
        broadcast.featuredLiveCreatorId !== session.creatorId ||
        !config.LIQUIDSOAP_RTMP_URL
      ) {
        return;
      }

      const [otherCarry] = await tx
        .select({ id: streamSessions.id })
        .from(streamSessions)
        .where(
          and(
            isNull(streamSessions.endedAt),
            eq(streamSessions.carriedOnBroadcast, true),
            ne(streamSessions.id, session.id),
          ),
        )
        .limit(1);
      if (otherCarry) return;

      await tx
        .update(streamSessions)
        .set({ carriedOnBroadcast: true })
        .where(eq(streamSessions.id, session.id));
      carriedOnBroadcast = true;
    });

    const urls = [
      ...(carriedOnBroadcast && config.LIQUIDSOAP_RTMP_URL
        ? [config.LIQUIDSOAP_RTMP_URL]
        : []),
      ...creatorUrls,
    ];
    rootLogger.info(
      { event: "on_forward_creator", clientId: body.client_id, stream: body.stream, creatorId: session.creatorId, carriedOnBroadcast, urlCount: urls.length },
      "on_forward creator branch",
    );
    return { status: 200, body: { code: 0, data: { urls } } };
  }

  // No session — Liquidsoap publishes an internal channel. Only the broadcast
  // channel fans out to platform destinations; background playout and creator
  // live-ingest channels must not duplicate those third-party pushes.
  const role = await lookupActiveChannelRole(body.stream);
  if (role === "broadcast") {
    const urls = await getActiveSimulcastUrls();
    rootLogger.info(
      { event: "on_forward_broadcast", clientId: body.client_id, stream: body.stream, urlCount: urls.length },
      "on_forward broadcast branch",
    );
    return { status: 200, body: { code: 0, data: { urls } } };
  }

  if (role !== null) {
    rootLogger.debug(
      { event: "on_forward_internal_no_simulcast", clientId: body.client_id, stream: body.stream, role },
      "on_forward internal channel has no platform simulcast",
    );
    return { status: 200, body: { code: 0, data: { urls: [] } } };
  }

  // Unknown publish — no session and no active channel match. SRS still serves native HLS.
  rootLogger.warn(
    { event: "on_forward_unknown", clientId: body.client_id, stream: body.stream },
    "on_forward received for publish with no session and no active channel match",
  );
  return { status: 200, body: { code: 0, data: { urls: [] } } };
};
