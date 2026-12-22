import { formatDistanceToNow, parseISO } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";

// ── Constants ──

/**
 * The timezone dates are read in until the browser's own is known: during server rendering and the
 * first client render, so the two agree. The collective is in Colorado.
 */
export const DEFAULT_TIMEZONE = "America/Denver";

// ── Public API ──

/**
 * Converts an ISO 8601 date string into a human-readable relative time string.
 *
 * Rules (evaluated in order):
 *   < 60 seconds  → "just now"
 *   < 30 days     → natural language relative ("5 minutes ago", "3 days ago")
 *   >= 30 days    → formatted date (e.g. "Feb 26, 2026"), read in UTC
 *
 * The absolute branch is read in UTC so a UTC server and a US browser render the same day; callers
 * that render it into server HTML still suppress hydration warnings for the relative branch.
 */
export function formatRelativeDate(isoDateString: string): string {
  const date = parseISO(isoDateString);
  const diffMs = Date.now() - date.getTime();

  if (diffMs < 0 || diffMs < 60_000) {
    return "just now";
  }

  // Under 30 days: use relative ("5 minutes ago", "3 days ago")
  const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
  if (diffMs < THIRTY_DAYS_MS) {
    return formatDistanceToNow(date, { addSuffix: true });
  }

  // 30+ days: absolute date
  return formatInTimeZone(date, "UTC", "MMM d, yyyy");
}

/** Format an ISO date string as "Mon d, yyyy" in UTC (safe for date-only strings). */
export function formatDate(isoDateString: string): string {
  // Date-only strings (YYYY-MM-DD) need UTC to avoid timezone shift
  return formatInTimeZone(parseISO(isoDateString), "UTC", "MMM d, yyyy");
}

/**
 * Format an ISO date string as "Mon d, yyyy, h:mm AM/PM" in the given timezone (the platform
 * default, a Colorado wall-clock time, unless a caller names one). A fixed timezone keeps server
 * and browser markup identical; the locale is pinned for the same reason.
 */
export function formatDateTime(isoDateString: string, timeZone: string = DEFAULT_TIMEZONE): string {
  return formatInTimeZone(parseISO(isoDateString), timeZone, "MMM d, yyyy, h:mm a");
}

/** Format a duration in seconds as "m:ss". */
export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return "0:00";
  }
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

/** Format a price in cents as a dollar string (e.g., "$12.99"). */
export function formatPrice(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

/** Format a billing interval as "/ month" or "/ year". */
export function formatInterval(interval: "month" | "year"): string {
  return `/ ${interval}`;
}

/** Format a billing interval as "mo" or "yr". */
export function formatIntervalShort(interval: "month" | "year"): string {
  return interval === "month" ? "mo" : "yr";
}

/** Truncate text to the first N words, dropping trailing words without ellipsis. */
export function truncateToWords(text: string, maxWords: number): string {
  const words = text.split(/\s+/);
  if (words.length <= maxWords) {
    return text;
  }
  return words.slice(0, maxWords).join(" ");
}

/**
 * Split a written work's body into its paragraphs: one per block separated from
 * the next by a blank line (two or more line breaks), with blocks that hold only
 * whitespace dropped. A single line break stays inside a paragraph. A body that
 * is missing yields no paragraphs.
 */
export function splitBodyParagraphs(body: string | null): string[] {
  if (!body) return [];
  return body.split(/\n\n+/).filter((paragraph) => paragraph.trim().length > 0);
}

/** Extract up to two uppercase initials from a display name. */
export function getInitials(name: string): string {
  return name
    .split(" ")
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

/**
 * Formats a CO2 kilogram value for summary/card display.
 * Auto-scales between g (< 1 kg) and kg (>= 1 kg).
 *
 * For chart axis labels that always display in kg with variable precision,
 * see `formatCo2AxisLabel` in `chart-math.ts`.
 */
export function formatCo2(kg: number): string {
  if (kg === 0) return "0 g";
  if (Math.abs(kg) < 1) return `${(kg * 1000).toFixed(1)} g`;
  return `${kg.toFixed(1)} kg`;
}

// ── Timezone Helpers ──

/** Resolve the user's IANA timezone, falling back to Denver. */
export function getUserTimezone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return tz || DEFAULT_TIMEZONE;
  } catch {
    return DEFAULT_TIMEZONE;
  }
}

/**
 * Extract a YYYY-MM-DD date key from an ISO string. Read in the given timezone, else the browser's:
 * a caller that renders on the server passes one so the key matches the hydrated markup.
 */
export function toLocalDateKey(isoString: string, timeZone: string = getUserTimezone()): string {
  return formatInTimeZone(parseISO(isoString), timeZone, "yyyy-MM-dd");
}

/** Format a YYYY-MM-DD date key as a long date, read at noon that day in the given timezone. */
export function formatLocalDate(dateKey: string, timeZone: string = getUserTimezone()): string {
  return formatInTimeZone(parseISO(dateKey + "T12:00:00"), timeZone, "MMM d, yyyy");
}
