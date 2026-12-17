import { z } from "zod";

import { ValidationError } from "./errors.js";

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

/** Hours subtracted from now (UTC) when deciding which venue-local dates still count as upcoming. */
const UPCOMING_WINDOW_HOURS = 12;

/** English month abbreviations, fixed so server and every browser render the same label. */
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

const LOCAL_DATETIME_PREFIX_RE = /^(\d{4})-(\d{2})-(\d{2})T/;

// ── Date & Location Helpers ──

/**
 * True when `raw` is a strict venue-local `YYYY-MM-DDTHH:MM:SS` stamp that names a real
 * calendar instant. The value is read as UTC only to round-trip the calendar fields, so the
 * check never depends on the process timezone and rejects impossible dates such as
 * `2026-02-30T20:00:00` or `2026-06-15T24:00:00`.
 */
export const isValidLocalDatetime = (raw: string): boolean => {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})$/.exec(raw);
  if (match === null) return false;
  const instant = new Date(`${raw}Z`);
  if (Number.isNaN(instant.getTime())) return false;
  // Number(undefined) is NaN, and every comparison with NaN is false, so a missing
  // capture group can never pass as a calendar field.
  return instant.getUTCFullYear() === Number(match[1])
    && instant.getUTCMonth() === Number(match[2]) - 1
    && instant.getUTCDate() === Number(match[3])
    && instant.getUTCHours() === Number(match[4])
    && instant.getUTCMinutes() === Number(match[5])
    && instant.getUTCSeconds() === Number(match[6]);
};

/**
 * The earliest venue-local date (`YYYY-MM-DD`) that still counts as upcoming: the UTC calendar
 * date of `now - 12h`, i.e. UTC-12, the westernmost timezone on Earth. No show anywhere
 * disappears before it plays; shows in eastern timezones stay listed for up to ~26h after
 * their local midnight, which is the accepted trade-off for live-dates listings.
 */
export const getUpcomingCutoffDate = (now: Date = new Date()): string => {
  const shifted = new Date(now.getTime() - UPCOMING_WINDOW_HOURS * 60 * 60 * 1000);
  const pad = (value: number): string => String(value).padStart(2, "0");
  return `${String(shifted.getUTCFullYear()).padStart(4, "0")}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}`;
};

/**
 * Calendar fields of a venue-local `YYYY-MM-DDTHH:MM:SS` stamp, read from the string itself so
 * the date a visitor sees is the date on the ticket, whatever the browser timezone.
 *
 * @throws ValidationError when `localDatetime` is not a validated local stamp.
 */
export const extractLocalDateParts = (localDatetime: string): {
  readonly year: number;
  readonly monthIndex: number;
  readonly monthShort: string;
  readonly day: number;
} => {
  const match = LOCAL_DATETIME_PREFIX_RE.exec(localDatetime);
  const monthIndex = match === null ? -1 : Number(match[2]) - 1;
  const monthShort = MONTHS_SHORT[monthIndex];
  if (match === null || monthShort === undefined) {
    throw new ValidationError("Expected a venue-local YYYY-MM-DDTHH:MM:SS datetime");
  }
  return { year: Number(match[1]), monthIndex, monthShort, day: Number(match[3]) };
};

/**
 * `May 14, 2026`-style label for a venue-local stamp, with no timezone conversion.
 *
 * @throws ValidationError when `localDatetime` is not a validated local stamp.
 */
export const formatBandsintownDateLabel = (localDatetime: string): string => {
  const { monthShort, day, year } = extractLocalDateParts(localDatetime);
  return `${monthShort} ${day}, ${year}`;
};

/** Join the non-empty parts of a venue location with commas, e.g. `Fort Collins, CO, United States`. */
export const formatBandsintownCity = (
  city: string | null | undefined,
  region: string | null | undefined,
  country: string | null | undefined,
): string => [city, region, country]
  .map((part) => part?.trim() ?? "")
  .filter((part) => part.length > 0)
  .join(", ");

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
