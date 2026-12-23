import { ValidationError } from "./errors.js";

// Pure presentation helpers for Bandsintown shows: venue-local dates and location labels. They
// carry no zod so root-loaded client code (a route loader's search of a show stamp, a card's
// label) can use them without pulling the schemas into its chunk. Re-exported from
// `./bandsintown.js` so callers of that entry keep the same names.

/** Hours subtracted from now (UTC) when deciding which venue-local dates still count as upcoming. */
const UPCOMING_WINDOW_HOURS = 12;

/** English month abbreviations, fixed so server and every browser render the same label. */
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

const LOCAL_DATETIME_PREFIX_RE = /^(\d{4})-(\d{2})-(\d{2})T/;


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
