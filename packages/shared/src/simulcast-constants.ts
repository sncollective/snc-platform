// ── Public Constants ──

/**
 * Supported simulcast targets and their RTMP ingest prefixes.
 *
 * A `null` `rtmpPrefix` (e.g. `custom`) means no built-in endpoint — the user
 * supplies the full RTMP URL.
 */
export const SIMULCAST_PLATFORMS = {
  twitch: { label: "Twitch", rtmpPrefix: "rtmp://live.twitch.tv/app" },
  youtube: { label: "YouTube", rtmpPrefix: "rtmp://a.rtmp.youtube.com/live2" },
  custom: { label: "Custom", rtmpPrefix: null },
} as const satisfies Record<string, { label: string; rtmpPrefix: string | null }>;

export type SimulcastPlatform = keyof typeof SIMULCAST_PLATFORMS;

export const SIMULCAST_PLATFORM_KEYS = Object.keys(SIMULCAST_PLATFORMS) as [
  SimulcastPlatform,
  ...SimulcastPlatform[],
];

/** Narrows an arbitrary value, such as a persisted `platform` column, to a registered platform. */
export const isSimulcastPlatform = (value: unknown): value is SimulcastPlatform =>
  (SIMULCAST_PLATFORM_KEYS as readonly unknown[]).includes(value);

/** Maximum simulcast destinations a single creator can configure. */
export const MAX_CREATOR_SIMULCAST_DESTINATIONS = 5;

/**
 * Search parameter the streaming-connect callbacks put on the creator's streaming page when the
 * destination was not auto-created. Its value is the `SimulcastPlatform` that was connected.
 * The API redirect and the page's search validation both read this name, so they cannot drift.
 */
export const DESTINATION_NOT_CREATED_SEARCH_PARAM = "destinationNotCreated" as const;
