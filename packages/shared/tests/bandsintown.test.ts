import { describe, expect, it } from "vitest";

import {
  BANDSINTOWN_MANUAL_SYNC_COOLDOWN_MS,
  BANDSINTOWN_MAX_EVENTS_PER_CREATOR,
  BANDSINTOWN_SYNC_STATUSES,
  BANDSINTOWN_SYNC_TTL_MS,
  BandsintownConfigResponseSchema,
  BandsintownPublicShowsResponseSchema,
  BandsintownShowSchema,
  PressLiveDateSchema,
  PressPagePayloadSchema,
  UpsertBandsintownConfigSchema,
  extractLocalDateParts,
  formatBandsintownCity,
  formatBandsintownDateLabel,
  getUpcomingCutoffDate,
  isValidLocalDatetime,
} from "../src/index.js";
import { DEFAULT_PRESS_CONTENT } from "../src/press.js";

const SHOW = {
  id: "show-1",
  title: "Live at the Mishawaka",
  description: "",
  localDatetime: "2026-08-15T22:00:00",
  startsAt: "2026-08-15T22:00:00.000Z",
  venueName: "The Mishawaka",
  venueCity: "Bellvue",
  venueRegion: "CO",
  venueCountry: "United States",
  venueType: "Venue",
  eventUrl: "https://www.bandsintown.com/e/139838659",
  ticketUrl: null,
  lineup: ["Animal Future"],
};

describe("Bandsintown constants", () => {
  it("fixes the sync statuses, cooldown, TTL and cap", () => {
    expect(BANDSINTOWN_SYNC_STATUSES).toStrictEqual(["ok", "error", "pending"]);
    expect(BANDSINTOWN_MANUAL_SYNC_COOLDOWN_MS).toBe(60_000);
    expect(BANDSINTOWN_SYNC_TTL_MS).toBe(60 * 60 * 1000);
    expect(BANDSINTOWN_MAX_EVENTS_PER_CREATOR).toBe(200);
  });
});

describe("isValidLocalDatetime", () => {
  it("accepts a strict venue-local stamp", () => {
    expect(isValidLocalDatetime("2026-08-15T22:00:00")).toBe(true);
    expect(isValidLocalDatetime("2024-02-29T00:00:00")).toBe(true);
    expect(isValidLocalDatetime("2026-12-31T23:59:59")).toBe(true);
  });

  it("rejects impossible calendar dates through the round trip", () => {
    expect(isValidLocalDatetime("2026-02-30T20:00:00")).toBe(false);
    expect(isValidLocalDatetime("2026-02-29T20:00:00")).toBe(false);
    expect(isValidLocalDatetime("2026-04-31T20:00:00")).toBe(false);
    expect(isValidLocalDatetime("2026-13-01T20:00:00")).toBe(false);
    expect(isValidLocalDatetime("2026-00-10T20:00:00")).toBe(false);
    expect(isValidLocalDatetime("2026-08-00T20:00:00")).toBe(false);
    expect(isValidLocalDatetime("2026-08-15T24:00:00")).toBe(false);
    expect(isValidLocalDatetime("2026-08-15T20:60:00")).toBe(false);
    expect(isValidLocalDatetime("2026-08-15T20:00:60")).toBe(false);
  });

  it("rejects any other shape, offset, or type", () => {
    for (const value of [
      "2026-08-15",
      "2026-08-15T20:00",
      "2026-08-15 20:00:00",
      "2026-08-15T20:00:00Z",
      "2026-08-15T20:00:00+02:00",
      "2026-8-15T20:00:00",
      "2026-08-15t20:00:00",
      " 2026-08-15T20:00:00",
      "",
    ]) {
      expect(isValidLocalDatetime(value), value).toBe(false);
    }
  });
});

describe("getUpcomingCutoffDate", () => {
  it("is the UTC calendar date twelve hours before now", () => {
    expect(getUpcomingCutoffDate(new Date("2026-06-15T10:00:00Z"))).toBe("2026-06-14");
    expect(getUpcomingCutoffDate(new Date("2026-06-15T23:30:00Z"))).toBe("2026-06-15");
    expect(getUpcomingCutoffDate(new Date("2026-01-01T05:00:00Z"))).toBe("2025-12-31");
    expect(getUpcomingCutoffDate(new Date("2024-02-29T12:00:00Z"))).toBe("2024-02-29");
    expect(getUpcomingCutoffDate(new Date("2024-03-01T11:59:59Z"))).toBe("2024-02-29");
    expect(getUpcomingCutoffDate(new Date("2026-03-01T11:59:59Z"))).toBe("2026-02-28");
  });

  it("keeps a show that just played in UTC-12 and drops one from the previous date", () => {
    // 2026-06-14T20:00:00 at UTC-12 is 2026-06-15T08:00:00Z: two hours before now.
    const now = new Date("2026-06-15T10:00:00Z");
    const cutoff = getUpcomingCutoffDate(now);

    expect("2026-06-14T20:00:00".slice(0, 10) >= cutoff).toBe(true);
    expect("2026-06-13T23:00:00".slice(0, 10) >= cutoff).toBe(false);
  });

  it("over-retains a show from UTC+14 until the westernmost date clears, never dropping it early", () => {
    // 2026-06-14T23:00:00 at UTC+14 is 2026-06-14T09:00:00Z, 25 hours before now: still listed.
    const cutoff = getUpcomingCutoffDate(new Date("2026-06-15T10:00:00Z"));
    expect("2026-06-14T23:00:00".slice(0, 10) >= cutoff).toBe(true);

    // The same show drops only once UTC-12 has also left 2026-06-14.
    const nextDay = getUpcomingCutoffDate(new Date("2026-06-15T13:00:00Z"));
    expect(nextDay).toBe("2026-06-15");
    expect("2026-06-14T23:00:00".slice(0, 10) >= nextDay).toBe(false);
  });

  it("defaults to the current time", () => {
    const expected = new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString().slice(0, 10);
    expect(getUpcomingCutoffDate()).toBe(expected);
  });
});

describe("local date presentation", () => {
  it("extracts calendar parts from the string without timezone conversion", () => {
    expect(extractLocalDateParts("2026-08-15T22:00:00")).toEqual({
      year: 2026,
      monthIndex: 7,
      monthShort: "Aug",
      day: 15,
    });
    expect(extractLocalDateParts("2026-01-01T00:00:00")).toEqual({
      year: 2026,
      monthIndex: 0,
      monthShort: "Jan",
      day: 1,
    });
  });

  it("formats the venue-local date label with no UTC day shift", () => {
    expect(formatBandsintownDateLabel("2026-08-15T22:00:00")).toBe("Aug 15, 2026");
    expect(formatBandsintownDateLabel("2026-05-14T02:30:00")).toBe("May 14, 2026");
    expect(formatBandsintownDateLabel("2026-12-31T23:59:59")).toBe("Dec 31, 2026");
  });

  it("refuses a malformed local stamp instead of guessing a date", () => {
    expect(() => extractLocalDateParts("2026-08-15")).toThrow("venue-local");
    expect(() => formatBandsintownDateLabel("")).toThrow("venue-local");
    expect(() => extractLocalDateParts("2026-13-01T20:00:00")).toThrow("venue-local");
  });

  it("joins the non-empty location parts and drops the empty ones", () => {
    expect(formatBandsintownCity("Fort Collins", "CO", "United States")).toBe("Fort Collins, CO, United States");
    expect(formatBandsintownCity("London", "", "United Kingdom")).toBe("London, United Kingdom");
    expect(formatBandsintownCity("  ", null, undefined)).toBe("");
    expect(formatBandsintownCity("", "", "")).toBe("");
  });
});

describe("Bandsintown schemas", () => {
  it("validates a cached show and rejects a malformed local datetime or unsafe URL", () => {
    expect(BandsintownShowSchema.parse(SHOW)).toStrictEqual(SHOW);
    expect(BandsintownShowSchema.safeParse({ ...SHOW, localDatetime: "2026-02-30T20:00:00" }).success).toBe(false);
    expect(BandsintownShowSchema.safeParse({ ...SHOW, eventUrl: "javascript:alert(1)" }).success).toBe(false);
    expect(BandsintownShowSchema.safeParse({ ...SHOW, startsAt: "2026-08-15T22:00:00" }).success).toBe(false);
    expect(BandsintownShowSchema.safeParse({ ...SHOW, lineup: ["a", 1] }).success).toBe(false);
  });

  it("validates the public shows payload including the unconnected shape", () => {
    expect(BandsintownPublicShowsResponseSchema.parse({ shows: [], artistUrl: null, lastSyncedAt: null }))
      .toStrictEqual({ shows: [], artistUrl: null, lastSyncedAt: null });
    expect(BandsintownPublicShowsResponseSchema.parse({
      shows: [SHOW],
      artistUrl: "https://www.bandsintown.com/a/15532000-animal-future",
      lastSyncedAt: "2026-08-01T12:00:00.000Z",
    }).shows).toHaveLength(1);
    expect(BandsintownPublicShowsResponseSchema.safeParse({ shows: [], artistUrl: "http://evil.example", lastSyncedAt: null }).success).toBe(false);
  });

  it("validates the config response and closes the status union", () => {
    const disconnected = {
      connected: false,
      artistIdentifier: null,
      artistDisplayName: null,
      artistUrl: null,
      apiKeyConfigured: false,
      platformFallbackAvailable: false,
      lastSyncedAt: null,
      lastSyncStatus: "pending",
      lastSyncError: null,
      upcomingCount: 0,
    };
    expect(BandsintownConfigResponseSchema.parse(disconnected)).toStrictEqual(disconnected);
    expect(BandsintownConfigResponseSchema.parse({ ...disconnected, connected: true, lastSyncStatus: "error", lastSyncError: "Bandsintown is unavailable" }).connected).toBe(true);
    expect(BandsintownConfigResponseSchema.safeParse({ ...disconnected, lastSyncStatus: "failed" }).success).toBe(false);
    // The response shape has no field that could carry a key.
    expect(BandsintownConfigResponseSchema.safeParse({ ...disconnected, apiKey: "secret" }).success).toBe(true);
    expect("apiKey" in BandsintownConfigResponseSchema.parse({ ...disconnected, apiKey: "secret" })).toBe(false);
  });

  it("validates the upsert body, trimming and bounding the identifier and key", () => {
    expect(UpsertBandsintownConfigSchema.parse({ artistIdentifier: "  Animal Future  " })).toStrictEqual({ artistIdentifier: "Animal Future" });
    expect(UpsertBandsintownConfigSchema.parse({ artistIdentifier: "id_1", apiKey: null })).toStrictEqual({ artistIdentifier: "id_1", apiKey: null });
    expect(UpsertBandsintownConfigSchema.parse({ artistIdentifier: "id_1", apiKey: "  k  " })).toStrictEqual({ artistIdentifier: "id_1", apiKey: "k" });
    expect(UpsertBandsintownConfigSchema.safeParse({ artistIdentifier: "   " }).success).toBe(false);
    expect(UpsertBandsintownConfigSchema.safeParse({ artistIdentifier: "x".repeat(301) }).success).toBe(false);
    expect(UpsertBandsintownConfigSchema.safeParse({ artistIdentifier: "id_1", apiKey: "" }).success).toBe(false);
    expect(UpsertBandsintownConfigSchema.safeParse({ artistIdentifier: "id_1", apiKey: "k".repeat(513) }).success).toBe(false);
  });

  it("carries a nullable ticket URL and an optional CTA label on a press live date", () => {
    expect(PressLiveDateSchema.parse({ id: "1", dateTime: "2026-08-15T22:00:00", dateLabel: "Aug 15, 2026", venue: "V", city: "C", ticketUrl: null }).ticketUrl).toBeNull();
    expect(PressLiveDateSchema.safeParse({ id: "1", dateTime: "d", dateLabel: "l", venue: "V", city: "C", ticketUrl: "javascript:alert(1)" }).success).toBe(false);
  });

  it("adds live dates to the press payload without breaking payloads that lack them", () => {
    const legacy = {
      creator: { id: "c1", handle: "h", displayName: "Animal Future", location: null },
      content: DEFAULT_PRESS_CONTENT,
    };
    expect(PressPagePayloadSchema.parse(legacy)).toStrictEqual(legacy);
    expect(PressPagePayloadSchema.parse({
      ...legacy,
      liveDates: [{ id: "1", dateTime: "2026-08-15T22:00:00", dateLabel: "Aug 15, 2026", venue: "V", city: "C", ticketUrl: null, ctaLabel: "RSVP" }],
    }).liveDates).toHaveLength(1);
    expect(PressPagePayloadSchema.safeParse({ ...legacy, liveDates: [{ id: "1" }] }).success).toBe(false);
  });
});
