import { AppError, ok, err } from "@snc/shared";
import type {
  Result,
  NowPlaying,
  ChannelLiveState,
  ChannelQueueStatus,
  ChannelRole,
  PlayoutQueueEntry,
} from "@snc/shared";

import { config } from "../config.js";
import { orchestrator } from "../routes/playout-channels.init.js";
import { wrapExternalError } from "./external-error.js";
import { getActiveChannels, selectDefaultChannel } from "./channels.js";
import type { ChannelInfo } from "./channels.js";
import { getChannelNowPlaying } from "./liquidsoap.js";
import type { LiquidsoapNowPlaying } from "./liquidsoap-client.js";
import { getAiringSource } from "./playout-live-state.js";
import { resolveContentUris } from "./playout/prefetch.js";

// ── Public Types ──

/** Aggregated channel list with viewer counts and now-playing state for each channel. */
export type ChannelListResult = {
  channels: Array<
    ChannelInfo & {
      viewerCount: number;
      nowPlaying: NowPlaying | null;
      liveState: ChannelLiveState;
    }
  >;
  defaultChannelId: string | null;
};

// ── Module-Level Configuration ──

const SRS_API_URL: string | null = config.SRS_API_URL ?? null;
const STATUS_PROBE_CACHE_TTL_MS = 2_000;
const LAST_KNOWN_GRACE_MS = 30_000;

// ── Private Helpers ──

const wrapSrsError = wrapExternalError("SRS_ERROR");

const ensureConfigured = (): Result<void, AppError> => {
  if (SRS_API_URL === null) {
    return err(
      new AppError(
        "STREAMING_NOT_CONFIGURED",
        "SRS streaming is not configured",
        503,
      ),
    );
  }
  return ok(undefined);
};

// ── SRS API Types ──

type SrsStreamsResponse = {
  code: number;
  streams: Array<{
    name: string;
    publish: { active: boolean };
    clients: number;
  }>;
};

type ProbeSnapshot = {
  readonly streams: ReadonlyMap<string, number>;
  readonly harbor: ReadonlyMap<string, LiquidsoapNowPlaying | null>;
};

let probeCache: {
  readonly expiresAt: number;
  readonly promise: Promise<ProbeSnapshot>;
} | null = null;

let lastKnownSrs: {
  readonly observedAt: number;
  readonly streams: ReadonlyMap<string, number>;
} | null = null;

const fetchSrsStreams = async (): Promise<Map<string, number> | null> => {
  try {
    const response = await fetch(`${SRS_API_URL!}/api/v1/streams/`, {
      signal: AbortSignal.timeout(2_000),
    });
    if (!response.ok) return null;

    const data = (await response.json()) as SrsStreamsResponse;
    const streams = new Map<string, number>();
    for (const stream of data.streams) {
      if (stream.publish.active) streams.set(stream.name, stream.clients);
    }
    return streams;
  } catch {
    return null;
  }
};

const probeChannels = async (
  activeChannels: readonly ChannelInfo[],
): Promise<ProbeSnapshot> => {
  const harborChannels = activeChannels.filter(
    (channel) => channel.role === "broadcast" || channel.role === "playout",
  );
  const [streams, harborEntries] = await Promise.all([
    fetchSrsStreams(),
    Promise.all(
      harborChannels.map(async (channel) => [
        channel.id,
        await getChannelNowPlaying(channel.id),
      ] as const),
    ),
  ]);

  const observedAt = Date.now();
  if (streams !== null) {
    lastKnownSrs = { observedAt, streams };
  }
  const recentSrs = lastKnownSrs !== null &&
    observedAt - lastKnownSrs.observedAt <= LAST_KNOWN_GRACE_MS
    ? lastKnownSrs.streams
    : null;

  return {
    streams: streams ?? recentSrs ?? new Map<string, number>(),
    harbor: new Map(harborEntries),
  };
};

const getProbeSnapshot = (
  activeChannels: readonly ChannelInfo[],
): Promise<ProbeSnapshot> => {
  const now = Date.now();
  if (probeCache !== null && probeCache.expiresAt > now) {
    return probeCache.promise;
  }

  const promise = probeChannels(activeChannels);
  probeCache = { expiresAt: now + STATUS_PROBE_CACHE_TTL_MS, promise };
  return promise;
};

// ── Harbor source classification ──

type HarborMode = "live" | "blank" | "media" | "unknown";

type HarborResolution = {
  readonly mode: HarborMode;
  readonly carriedChannelId: string | null;
};

const unknownHarbor = (): HarborResolution => ({
  mode: "unknown",
  carriedChannelId: null,
});

const lastKnownHarbor = new Map<
  string,
  HarborResolution & { readonly observedAt: number }
>();

const liquidsoapVariable = (channelId: string): string =>
  `ch_${channelId.replaceAll("-", "_")}`;

const classifyHarbor = (
  channel: ChannelInfo,
  channelsByVariable: ReadonlyMap<string, ChannelInfo>,
  harbor: ReadonlyMap<string, LiquidsoapNowPlaying | null>,
  visited: ReadonlySet<string>,
  now: number,
): HarborResolution => {
  if (visited.has(channel.id)) return unknownHarbor();
  const nextVisited = new Set(visited).add(channel.id);
  const selected = harbor.get(channel.id)?.selected;
  let resolution: HarborResolution;

  if (selected !== undefined && /_live(\.\d+)?$/.test(selected)) {
    resolution = { mode: "live", carriedChannelId: null };
  } else if (selected !== undefined && /(_blank|mksafe)(\.\d+)?$/.test(selected)) {
    resolution = { mode: "blank", carriedChannelId: null };
  } else {
    const carried = selected?.match(/^(ch_[A-Za-z0-9_]+)_source(\.\d+)?$/);
    if (carried?.[1] !== undefined) {
      const carriedChannel = channelsByVariable.get(carried[1]);
      if (carriedChannel === undefined) {
        resolution = unknownHarbor();
      } else {
        const carriedResolution = classifyHarbor(
          carriedChannel,
          channelsByVariable,
          harbor,
          nextVisited,
          now,
        );
        resolution = carriedResolution.mode === "unknown"
          ? unknownHarbor()
          : { ...carriedResolution, carriedChannelId: carriedChannel.id };
      }
    } else if (
      selected !== undefined &&
      (/(_queue_program|_pool)(\.\d+)?$/.test(selected) ||
        selected === `channel-${channel.id}`)
    ) {
      resolution = { mode: "media", carriedChannelId: null };
    } else {
      resolution = unknownHarbor();
    }
  }

  if (resolution.mode !== "unknown") {
    lastKnownHarbor.set(channel.id, { ...resolution, observedAt: now });
    return resolution;
  }

  const lastKnown = lastKnownHarbor.get(channel.id);
  if (lastKnown === undefined) return resolution;
  if (now - lastKnown.observedAt > LAST_KNOWN_GRACE_MS) {
    lastKnownHarbor.delete(channel.id);
    return resolution;
  }
  return {
    mode: lastKnown.mode,
    carriedChannelId: lastKnown.carriedChannelId,
  };
};

/** Derive the public three-state airing state from SRS and resolved Harbor signals. */
const deriveLiveState = (
  role: ChannelRole,
  hasActiveSrsSession: boolean,
  harborMode: HarborMode,
  queueNowPlaying: PlayoutQueueEntry | null,
): ChannelLiveState => {
  if (role === "live-ingest") {
    return hasActiveSrsSession ? "live-creator" : "offline";
  }

  if (role === "broadcast") {
    if (
      hasActiveSrsSession &&
      (harborMode === "live" || getAiringSource() === "live")
    ) {
      return "live-creator";
    }
    return hasActiveSrsSession && harborMode === "media"
      ? "scheduled-playout"
      : "offline";
  }

  if (hasActiveSrsSession && harborMode === "live") return "live-creator";
  if (hasActiveSrsSession && harborMode === "media") return "scheduled-playout";
  if (
    hasActiveSrsSession &&
    harborMode === "unknown" &&
    queueNowPlaying !== null
  ) {
    return "scheduled-playout";
  }
  return "offline";
};

// ── Now-playing resolution ──

const fromHarbor = (
  nowPlaying: LiquidsoapNowPlaying,
  itemId: string | null = null,
  duration: number | null = null,
): NowPlaying => ({
  itemId,
  title: nowPlaying.title === "" ? null : nowPlaying.title,
  year: null,
  director: null,
  duration,
  elapsed: nowPlaying.elapsed,
  remaining: nowPlaying.remaining,
});

const fromQueue = (
  entry: PlayoutQueueEntry,
  harborNowPlaying: LiquidsoapNowPlaying | null,
): NowPlaying => ({
  itemId: entry.playoutItemId,
  title: entry.title ?? (harborNowPlaying?.title || null),
  year: null,
  director: null,
  duration: entry.duration,
  elapsed: harborNowPlaying?.elapsed ?? -1,
  remaining: harborNowPlaying?.remaining ?? -1,
});

// ── Public API ──

/**
 * Fetch active channels enriched with coalesced SRS and Liquidsoap probes.
 * Transient probe failures reuse recent known state for up to 30 seconds. Public
 * now-playing metadata is resolved server-side, and offline channels always
 * return null so stale queue rows cannot appear beside the OFF AIR slate.
 */
export const getChannelList = async (): Promise<
  Result<ChannelListResult, AppError>
> => {
  const configured = ensureConfigured();
  if (!configured.ok) return err(configured.error);

  try {
    const activeChannels = await getActiveChannels();
    const playoutIds = activeChannels
      .filter((channel) => channel.role === "playout")
      .map((channel) => channel.id);

    const [probeResult, queueStatusResult] = await Promise.allSettled([
      getProbeSnapshot(activeChannels),
      playoutIds.length > 0
        ? orchestrator.getMultiChannelQueueStatus(playoutIds)
        : Promise.resolve(new Map<string, ChannelQueueStatus>()),
    ]);

    const probe = probeResult.status === "fulfilled"
      ? probeResult.value
      : { streams: new Map<string, number>(), harbor: new Map() };
    const queueMap = queueStatusResult.status === "fulfilled"
      ? queueStatusResult.value
      : new Map<string, ChannelQueueStatus>();

    const playoutQueueEntries = activeChannels.flatMap((channel) => {
      if (channel.role !== "playout") return [];
      const entry = queueMap.get(channel.id)?.nowPlaying;
      return entry ? [entry] : [];
    });
    const queueUris = await resolveContentUris(playoutQueueEntries);

    const channelsById = new Map(activeChannels.map((channel) => [channel.id, channel]));
    const channelsByVariable = new Map(
      activeChannels.map((channel) => [liquidsoapVariable(channel.id), channel]),
    );
    const now = Date.now();
    const resolutions = new Map(
      activeChannels.map((channel) => [
        channel.id,
        classifyHarbor(channel, channelsByVariable, probe.harbor, new Set(), now),
      ]),
    );

    const liveStates = new Map<string, ChannelLiveState>();
    for (const channel of activeChannels) {
      const resolution = resolutions.get(channel.id) ?? unknownHarbor();
      liveStates.set(
        channel.id,
        deriveLiveState(
          channel.role,
          probe.streams.has(channel.srsStreamName),
          resolution.mode,
          queueMap.get(channel.id)?.nowPlaying ?? null,
        ),
      );
    }

    const resolveNowPlaying = (
      channel: ChannelInfo,
      visited: ReadonlySet<string>,
    ): NowPlaying | null => {
      const liveState = liveStates.get(channel.id);
      if (liveState === "offline") return null;
      if (
        liveState === "live-creator" &&
        (channel.role === "broadcast" || channel.role === "live-ingest")
      ) {
        return null;
      }
      if (visited.has(channel.id)) return null;
      const nextVisited = new Set(visited).add(channel.id);
      const harborNowPlaying = probe.harbor.get(channel.id) ?? null;
      const resolution = resolutions.get(channel.id) ?? unknownHarbor();
      let nowPlaying: NowPlaying | null = null;

      if (channel.role === "playout") {
        const queueEntry = queueMap.get(channel.id)?.nowPlaying ?? null;
        const queueUri = queueEntry ? queueUris.get(queueEntry.id) ?? null : null;
        const queueMatchesHarbor = queueEntry !== null &&
          (harborNowPlaying === null ||
            resolution.mode === "unknown" ||
            (queueUri !== null && harborNowPlaying.uri === queueUri));
        if (queueEntry && queueMatchesHarbor) {
          nowPlaying = fromQueue(queueEntry, harborNowPlaying);
        } else if (harborNowPlaying) {
          nowPlaying = fromHarbor(harborNowPlaying);
        }
      } else if (channel.role === "broadcast" && harborNowPlaying) {
        nowPlaying = fromHarbor(harborNowPlaying);
      }

      if (
        channel.role === "broadcast" &&
        nowPlaying?.title == null &&
        resolution.carriedChannelId !== null
      ) {
        const carriedChannel = channelsById.get(resolution.carriedChannelId);
        if (carriedChannel) {
          nowPlaying = resolveNowPlaying(carriedChannel, nextVisited);
        }
      }
      return nowPlaying;
    };

    const enriched = activeChannels.map((channel) => ({
      ...channel,
      viewerCount: probe.streams.get(channel.srsStreamName) ?? 0,
      nowPlaying: resolveNowPlaying(channel, new Set()),
      liveState: liveStates.get(channel.id) ?? "offline",
    }));

    return ok({
      channels: enriched,
      defaultChannelId: selectDefaultChannel(enriched),
    });
  } catch (e) {
    return err(wrapSrsError(e));
  }
};
