import { z } from "zod";

import { isValidLocalDatetime } from "./bandsintown-display.js";

// ── Public Constants ──

/** Closed set of sync states a creator's Bandsintown connection can be in. Mirrored by a DB `CHECK`. */
export const BANDSINTOWN_SYNC_STATUSES = ["ok", "error", "pending"] as const;
export type BandsintownSyncStatus = (typeof BANDSINTOWN_SYNC_STATUSES)[number];
export const BandsintownSyncStatusSchema = z.enum(BANDSINTOWN_SYNC_STATUSES);

/** Minimum time between two manual syncs of one creator, enforced by an atomic SQL claim. */
export const BANDSINTOWN_MANUAL_SYNC_COOLDOWN_MS = 60_000;
/** Age at which a successful sync is considered stale and the background refresh picks the creator up again. */
export const BANDSINTOWN_SYNC_TTL_MS = 60 * 60 * 1000;
/** Maximum number of upcoming shows cached per creator. */
export const BANDSINTOWN_MAX_EVENTS_PER_CREATOR = 200;

// ── Date & Location Helpers ──
// Pure helpers live in their own zero-dependency module so root-loaded client code can read them
// without pulling this file's zod schemas into its chunk. Re-exported here so callers of this
// entry keep the same names.
export {
  extractLocalDateParts,
  formatBandsintownCity,
  formatBandsintownDateLabel,
  getUpcomingCutoffDate,
  isValidLocalDatetime,
} from "./bandsintown-display.js";

// ── Public Schemas ──

/** An absolute `http:`/`https:` URL. Other schemes (`javascript:`, `data:`) never pass, unlike a bare `z.url()`. */
export const SafeHttpUrlSchema = z.string().url().regex(/^https?:\/\//i, "Expected an http(s) URL");

/** An `https:` URL on a Bandsintown host: the only kind an artist or event page may be. */
export const BandsintownHttpsUrlSchema = z.string().url().regex(/^https:\/\/(?:www\.|m\.)?bandsintown\.com\//i, "Expected an https Bandsintown URL");

/** One cached upcoming show as the public and manage surfaces read it. Dates are venue-local. */
export const BandsintownShowSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  /** Venue-local `YYYY-MM-DDTHH:MM:SS`; the only value display code may format. */
  localDatetime: z.string().refine(isValidLocalDatetime, "Expected a venue-local YYYY-MM-DDTHH:MM:SS datetime"),
  /** `localDatetime` read as if it were UTC: a chronological sort key only, never a display value. */
  startsAt: z.iso.datetime(),
  venueName: z.string(),
  venueCity: z.string(),
  venueRegion: z.string(),
  venueCountry: z.string(),
  venueType: z.string(),
  /** `https:` Bandsintown event page, or null when upstream supplied none. */
  eventUrl: BandsintownHttpsUrlSchema.nullable(),
  /** Primary ticket offer on an `http:`/`https:` host, or null. */
  ticketUrl: SafeHttpUrlSchema.nullable(),
  lineup: z.array(z.string()),
});
export type BandsintownShow = z.infer<typeof BandsintownShowSchema>;

/** Public per-creator shows payload. `shows` is empty when the creator is not connected. */
export const BandsintownPublicShowsResponseSchema = z.object({
  shows: z.array(BandsintownShowSchema),
  artistUrl: BandsintownHttpsUrlSchema.nullable(),
  lastSyncedAt: z.iso.datetime().nullable(),
});
export type BandsintownPublicShowsResponse = z.infer<typeof BandsintownPublicShowsResponseSchema>;

/**
 * Sanitized manage view of a creator's connection. It never carries the API key, encrypted or
 * not: `apiKeyConfigured` and `platformFallbackAvailable` say which credential a sync will use.
 */
export const BandsintownConfigResponseSchema = z.object({
  connected: z.boolean(),
  artistIdentifier: z.string().nullable(),
  artistDisplayName: z.string().nullable(),
  artistUrl: BandsintownHttpsUrlSchema.nullable(),
  apiKeyConfigured: z.boolean(),
  platformFallbackAvailable: z.boolean(),
  lastSyncedAt: z.iso.datetime().nullable(),
  lastSyncStatus: BandsintownSyncStatusSchema,
  /** Fixed, sanitized summary of the last failed sync; null after a success or before the first attempt. */
  lastSyncError: z.string().nullable(),
  upcomingCount: z.number().int().nonnegative(),
});
export type BandsintownConfigResponse = z.infer<typeof BandsintownConfigResponseSchema>;

/**
 * Body of a config save. `apiKey` is omitted to keep the stored key, `null` to clear it and
 * fall back to the platform `BANDSINTOWN_APP_ID`, and a string to replace it.
 */
export const UpsertBandsintownConfigSchema = z.object({
  /** A Bandsintown artist URL, an `id_<numeric>` key, or the artist name. */
  artistIdentifier: z.string().trim().min(1).max(300),
  apiKey: z.string().trim().min(1).max(512).nullable().optional(),
});
export type UpsertBandsintownConfig = z.infer<typeof UpsertBandsintownConfigSchema>;

/** One row of a press page's live-dates list. */
export const PressLiveDateSchema = z.object({
  id: z.string(),
  dateTime: z.string(),
  dateLabel: z.string(),
  venue: z.string(),
  city: z.string(),
  /** `ticketUrl` or the Bandsintown event page; null means the row renders without a link. */
  ticketUrl: SafeHttpUrlSchema.nullable(),
  ctaLabel: z.string().optional(),
});
export type PressLiveDate = z.infer<typeof PressLiveDateSchema>;
