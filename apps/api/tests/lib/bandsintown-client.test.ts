import { afterEach, describe, expect, it, vi } from "vitest";
import type { Mock } from "vitest";
import { Transform } from "node:stream";

import { ValidationError } from "@snc/shared";
import { BANDSINTOWN_MAX_EVENTS_PER_CREATOR } from "@snc/shared";

import {
  BANDSINTOWN_CLIENT_ERROR_MESSAGES,
  BANDSINTOWN_API_ORIGIN,
  BandsintownClientError,
  createBandsintownClient,
  isAllowedBandsintownUrl,
  isAllowedHttpUrl,
  parseBandsintownArtist,
  parseBandsintownArtistInput,
  sanitizeBandsintownEvents,
} from "../../src/lib/bandsintown-client.js";
import { createRootLogger } from "../../src/logging/logger.js";

// ── Fixtures ──

const APP_ID = "app_id_value";
const SECRET = "secret-test-key";

const validEvent = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: "139838659",
  url: "https://www.bandsintown.com/e/139838659",
  datetime: "2026-08-15T20:00:00",
  title: "Animal Future — Live",
  description: "All ages.",
  venue: { name: "The Mishawaka", type: "Venue", city: "Bellvue", region: "CO", country: "United States" },
  offers: [{ type: "Tickets", url: "https://www.example.com/buy/139838659", status: "available" }],
  lineup: ["Animal Future"],
  ...overrides,
});

const artist = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: 15532000,
  name: "Animal Future",
  url: "https://www.bandsintown.com/a/15532000-animal-future",
  ...overrides,
});

const jsonResponse = (body: unknown, init: ResponseInit = { status: 200 }): Response =>
  new Response(JSON.stringify(body), {
    ...init,
    headers: { "Content-Type": "application/json", ...(init.headers ?? {}) },
  });

const emptyResponse = (status: number): Response => new Response(null, { status });

// ── Setup ──

const mockFetch = vi.fn<typeof fetch>();

afterEach(() => {
  vi.unstubAllGlobals();
});

const stubFetch = (): Mock<typeof fetch> => {
  mockFetch.mockReset();
  vi.stubGlobal("fetch", mockFetch);
  return mockFetch;
};

const lastRequestUrl = (): URL => {
  const call = mockFetch.mock.calls.at(-1);
  if (call === undefined) throw new Error("fetch was not called");
  return new URL(String(call[0]));
};

const lastRequestInit = (): RequestInit | undefined => mockFetch.mock.calls.at(-1)?.[1];

// ── Tests ──

describe("parseBandsintownArtistInput", () => {
  it("canonicalizes a Bandsintown artist URL to its numeric key and canonical page", () => {
    expect(parseBandsintownArtistInput("https://www.bandsintown.com/a/15532000-animal-future")).toEqual({
      segment: "id_15532000",
      canonicalArtistUrl: "https://www.bandsintown.com/a/15532000",
    });
    expect(parseBandsintownArtistInput("  https://m.bandsintown.com/a/15532000-animal-future?came_from=1  ")).toEqual({
      segment: "id_15532000",
      canonicalArtistUrl: "https://www.bandsintown.com/a/15532000",
    });
    expect(parseBandsintownArtistInput("https://bandsintown.com/a/15532000/")).toEqual({
      segment: "id_15532000",
      canonicalArtistUrl: "https://www.bandsintown.com/a/15532000",
    });
  });

  it("accepts a literal id_<numeric>", () => {
    expect(parseBandsintownArtistInput("id_15532000")).toEqual({
      segment: "id_15532000",
      canonicalArtistUrl: "https://www.bandsintown.com/a/15532000",
    });
  });

  it("treats a plain name as the lookup segment with no canonical page", () => {
    expect(parseBandsintownArtistInput("  Animal Future  ")).toEqual({
      segment: "Animal Future",
      canonicalArtistUrl: null,
    });
  });

  it("rejects empty input, control characters, and over-long names", () => {
    expect(() => parseBandsintownArtistInput("   ")).toThrow(ValidationError);
    expect(() => parseBandsintownArtistInput("Animal\u0000Future")).toThrow(ValidationError);
    expect(() => parseBandsintownArtistInput("Animal\nFuture")).toThrow(ValidationError);
    expect(() => parseBandsintownArtistInput("x".repeat(201))).toThrow("at most 200 characters");
  });

  it("rejects URLs on hosts other than Bandsintown", () => {
    for (const input of [
      "https://evil.example/a/15532000-animal-future",
      "https://bandsintown.com.evil.example/a/15532000",
      "https://notbandsintown.com/a/15532000",
      "http://127.0.0.1:8080/a/15532000",
    ]) {
      expect(() => parseBandsintownArtistInput(input), input).toThrow(ValidationError);
    }
  });

  it("rejects a Bandsintown URL that is not an artist page and path-like names", () => {
    expect(() => parseBandsintownArtistInput("https://www.bandsintown.com/e/139838659")).toThrow(ValidationError);
    expect(() => parseBandsintownArtistInput("https://www.bandsintown.com/a/animal-future")).toThrow(ValidationError);
    expect(() => parseBandsintownArtistInput("https://www.bandsintown.com/")).toThrow(ValidationError);
    expect(() => parseBandsintownArtistInput("../artists/15532000")).toThrow(ValidationError);
    expect(() => parseBandsintownArtistInput("AC/DC")).toThrow(ValidationError);
    expect(() => parseBandsintownArtistInput("..")).toThrow(ValidationError);
    expect(() => parseBandsintownArtistInput("https://www.bandsintown.com:8443/a/15532000-x")).not.toThrow();
  });
});

describe("URL allowlists", () => {
  it("allows artist and event URLs only on https Bandsintown hosts", () => {
    expect(isAllowedBandsintownUrl("https://www.bandsintown.com/a/15532000")).toBe(true);
    expect(isAllowedBandsintownUrl("https://bandsintown.com/e/1")).toBe(true);
    expect(isAllowedBandsintownUrl("https://m.bandsintown.com/e/1")).toBe(true);
    expect(isAllowedBandsintownUrl("http://www.bandsintown.com/a/15532000")).toBe(false);
    expect(isAllowedBandsintownUrl("https://bandsintown.com.evil.example/a/1")).toBe(false);
    expect(isAllowedBandsintownUrl("https://evil.example/a/1")).toBe(false);
    expect(isAllowedBandsintownUrl("https://user:pass@www.bandsintown.com/a/1")).toBe(false);
    expect(isAllowedBandsintownUrl("javascript:alert(1)")).toBe(false);
    expect(isAllowedBandsintownUrl(null)).toBe(false);
    expect(isAllowedBandsintownUrl(42)).toBe(false);
  });

  it("allows ticket URLs on http and https only", () => {
    expect(isAllowedHttpUrl("https://www.example.com/buy/1")).toBe(true);
    expect(isAllowedHttpUrl("http://www.example.com/buy/1")).toBe(true);
    expect(isAllowedHttpUrl("javascript:alert(1)")).toBe(false);
    expect(isAllowedHttpUrl("data:text/html,<script>alert(1)</script>")).toBe(false);
    expect(isAllowedHttpUrl("ftp://example.com/ticket")).toBe(false);
    expect(isAllowedHttpUrl("")).toBe(false);
  });
});

describe("sanitizeBandsintownEvents", () => {
  it("reduces events to the sanitized shape, preferring the available Tickets offer", () => {
    const result = sanitizeBandsintownEvents([validEvent()]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toHaveLength(1);
    expect(result.value[0]).toMatchObject({
      externalId: "139838659",
      title: "Animal Future — Live",
      localDatetime: "2026-08-15T20:00:00",
      startsAt: new Date("2026-08-15T20:00:00.000Z"),
      venueName: "The Mishawaka",
      venueCity: "Bellvue",
      venueRegion: "CO",
      venueCountry: "United States",
      venueType: "Venue",
      eventUrl: "https://www.bandsintown.com/e/139838659",
      ticketUrl: "https://www.example.com/buy/139838659",
      offerStatus: "available",
      lineup: ["Animal Future"],
    });
  });

  it("falls back from the Tickets offer to any available offer, then the first offer", () => {
    const availableFallback = sanitizeBandsintownEvents([validEvent({
      offers: [
        { type: "More Info", url: "https://www.example.com/info", status: "unavailable" },
        { type: "RSVP", url: "https://www.example.com/rsvp", status: "available" },
      ],
    })]);
    const firstOnly = sanitizeBandsintownEvents([validEvent({
      offers: [{ type: "Presale", url: "https://www.example.com/presale", status: "unavailable" }],
    })]);
    const none = sanitizeBandsintownEvents([validEvent({ offers: [] })]);

    expect(availableFallback.ok && availableFallback.value[0]?.ticketUrl).toBe("https://www.example.com/rsvp");
    expect(firstOnly.ok && firstOnly.value[0]?.ticketUrl).toBe("https://www.example.com/presale");
    expect(firstOnly.ok && firstOnly.value[0]?.offerStatus).toBe("unavailable");
    expect(none.ok && none.value[0]?.ticketUrl).toBeNull();
  });

  it("strips unsafe ticket, event and artist URLs instead of storing them", () => {
    const result = sanitizeBandsintownEvents([validEvent({
      url: "http://www.bandsintown.com.evil.example/e/1",
      offers: [
        { type: "Tickets", url: "javascript:alert(1)", status: "available" },
        { type: "Tickets", url: "data:text/html,x", status: "available" },
        { type: "RSVP", url: "https://www.example.com/ok", status: "available" },
      ],
    })]);

    expect(result.ok && result.value[0]?.eventUrl).toBeNull();
    expect(result.ok && result.value[0]?.ticketUrl).toBe("https://www.example.com/ok");
    expect(parseBandsintownArtist(artist({ url: "https://evil.example/a/15532000" }))).toEqual({
      ok: true,
      value: { id: "15532000", name: "Animal Future", url: null },
    });
  });

  it("falls back to the venue name when the title is blank", () => {
    const result = sanitizeBandsintownEvents([validEvent({ title: "   " })]);
    expect(result.ok && result.value[0]?.title).toBe("The Mishawaka");
  });

  it("skips events missing an id, a venue name, or a valid local datetime", () => {
    const result = sanitizeBandsintownEvents([
      validEvent({ id: undefined }),
      validEvent({ venue: { name: "" } }),
      validEvent({ venue: "somewhere" }),
      validEvent({ datetime: "2026-02-30T20:00:00" }),
      validEvent({ datetime: "2026-08-15T20:00" }),
      validEvent({ datetime: "2026-08-15 20:00:00" }),
      "not-an-event",
      null,
      validEvent({ id: 139838660 }),
    ]);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.map((event) => event.externalId)).toEqual(["139838660"]);
  });

  it("treats a non-array payload and an all-malformed array as invalid responses", () => {
    expect(sanitizeBandsintownEvents({ events: [] })).toMatchObject({ ok: false, error: { code: "invalid_response" } });
    expect(sanitizeBandsintownEvents(null)).toMatchObject({ ok: false, error: { code: "invalid_response" } });
    expect(sanitizeBandsintownEvents([validEvent({ id: null }), validEvent({ datetime: "nope" })]))
      .toMatchObject({ ok: false, error: { code: "invalid_response" } });
  });

  it("treats an empty array as a valid empty result", () => {
    expect(sanitizeBandsintownEvents([])).toEqual({ ok: true, value: [] });
  });

  it("deduplicates by external id, keeping the first valid entry", () => {
    const result = sanitizeBandsintownEvents([
      validEvent({ id: "7", title: "First" }),
      validEvent({ id: "7", title: "Second" }),
      validEvent({ id: 7, title: "Third" }),
    ]);

    expect(result.ok && result.value.map((event) => event.title)).toEqual(["First"]);
  });

  it("sorts by local datetime then external id and caps at the per-creator maximum", () => {
    const many = Array.from({ length: BANDSINTOWN_MAX_EVENTS_PER_CREATOR + 25 }, (_, index) =>
      validEvent({
        id: String(1000 - index).padStart(4, "0"),
        datetime: `2026-${String((index % 12) + 1).padStart(2, "0")}-15T20:00:00`,
      }));
    many.push(validEvent({ id: "0000", datetime: "2026-01-15T20:00:00" }));

    const result = sanitizeBandsintownEvents(many);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toHaveLength(BANDSINTOWN_MAX_EVENTS_PER_CREATOR);
    expect(result.value[0]?.externalId).toBe("0000");
    const keys = result.value.map((event) => `${event.localDatetime}|${event.externalId}`);
    expect(keys).toEqual([...keys].sort());
  });

  it("truncates text and lineup fields to the column caps", () => {
    const result = sanitizeBandsintownEvents([validEvent({
      title: "T".repeat(500),
      description: "D".repeat(5000),
      venue: { name: "V".repeat(300), city: "C".repeat(300), region: "R".repeat(300), country: "U".repeat(300), type: "Y".repeat(300) },
      lineup: Array.from({ length: 50 }, (_, index) => `${index}${"L".repeat(200)}`),
      offers: [{ type: "Tickets", url: "https://www.example.com/b", status: "s".repeat(120) }],
    })]);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const event = result.value[0];
    expect(event?.title).toHaveLength(200);
    expect(event?.description).toHaveLength(2000);
    expect(event?.venueName).toHaveLength(200);
    expect(event?.venueCity).toHaveLength(100);
    expect(event?.venueRegion).toHaveLength(100);
    expect(event?.venueCountry).toHaveLength(100);
    expect(event?.venueType).toHaveLength(50);
    expect(event?.offerStatus).toHaveLength(50);
    expect(event?.lineup).toHaveLength(30);
    expect(event?.lineup.every((entry) => entry.length <= 100)).toBe(true);
  });
});

describe("parseBandsintownArtist", () => {
  it("reads a numeric id and drops an off-host artist page", () => {
    expect(parseBandsintownArtist(artist({ id: "15532000" }))).toEqual({
      ok: true,
      value: { id: "15532000", name: "Animal Future", url: "https://www.bandsintown.com/a/15532000-animal-future" },
    });
    expect(parseBandsintownArtist(artist({ id: "not-numeric" }))).toEqual({
      ok: true,
      value: { id: null, name: "Animal Future", url: "https://www.bandsintown.com/a/15532000-animal-future" },
    });
  });

  it("refuses a payload with neither a numeric id nor a name", () => {
    expect(parseBandsintownArtist({ id: null, name: "" })).toMatchObject({ ok: false, error: { code: "invalid_response" } });
    expect(parseBandsintownArtist("nope")).toMatchObject({ ok: false, error: { code: "invalid_response" } });
  });
});

describe("createBandsintownClient", () => {
  it("pins the origin, URL-encodes the segment, sends app_id and date=upcoming, and refuses redirects", async () => {
    const fetchMock = stubFetch();
    fetchMock.mockResolvedValueOnce(jsonResponse(artist()));
    fetchMock.mockResolvedValueOnce(jsonResponse([validEvent()]));
    const client = createBandsintownClient();

    const artistResult = await client.getArtist("Animal Future/..", APP_ID);
    const eventsResult = await client.getUpcomingEvents("Animal Future/..", APP_ID);

    expect(artistResult.ok).toBe(true);
    expect(eventsResult.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const artistUrl = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(artistUrl.origin).toBe(BANDSINTOWN_API_ORIGIN);
    expect(artistUrl.pathname).toBe("/artists/Animal%20Future%2F..");
    expect(artistUrl.searchParams.get("app_id")).toBe(APP_ID);

    const eventsUrl = lastRequestUrl();
    expect(eventsUrl.origin).toBe(BANDSINTOWN_API_ORIGIN);
    expect(eventsUrl.pathname).toBe("/artists/Animal%20Future%2F../events");
    expect(eventsUrl.searchParams.get("app_id")).toBe(APP_ID);
    expect(eventsUrl.searchParams.get("date")).toBe("upcoming");

    const init = lastRequestInit();
    expect(init?.redirect).toBe("manual");
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("refuses a 3xx instead of following it", async () => {
    const fetchMock = stubFetch();
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 302, headers: { Location: "https://evil.example/" } }));
    const client = createBandsintownClient();

    const result = await client.getArtist("id_1", APP_ID);

    expect(result).toMatchObject({ ok: false, error: { code: "redirect_refused" } });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each<[
    number,
    keyof typeof BANDSINTOWN_CLIENT_ERROR_MESSAGES,
  ]>([
    [404, "artist_not_found"],
    [400, "invalid_credentials"],
    [401, "invalid_credentials"],
    [403, "invalid_credentials"],
    [429, "rate_limited"],
    [500, "upstream_error"],
    [503, "upstream_error"],
    [418, "upstream_error"],
  ])("maps HTTP %i to %s with the fixed message", async (status, code) => {
    stubFetch().mockResolvedValueOnce(emptyResponse(status));
    const client = createBandsintownClient();

    const result = await client.getArtist("id_1", APP_ID);

    expect(result).toEqual({
      ok: false,
      error: expect.objectContaining({ code, message: BANDSINTOWN_CLIENT_ERROR_MESSAGES[code], statusCode: 502 }),
    });
    if (!result.ok) {
      expect(result.error).toBeInstanceOf(BandsintownClientError);
      expect(result.error.name).toBe("BandsintownClientError");
    }
  });

  it("maps an aborted request to timeout and any other transport failure to upstream_error", async () => {
    const fetchMock = stubFetch();
    const timeout = new DOMException("The operation was aborted due to timeout", "TimeoutError");
    fetchMock.mockRejectedValueOnce(timeout);
    const client = createBandsintownClient();

    expect(await client.getArtist("id_1", APP_ID)).toMatchObject({ ok: false, error: { code: "timeout" } });

    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    expect(await client.getArtist("id_1", APP_ID)).toMatchObject({ ok: false, error: { code: "upstream_error" } });
  });

  it("refuses a body over the size limit and a body that is not JSON", async () => {
    const client = createBandsintownClient();

    const oversized = new Response(new Uint8Array(2 * 1024 * 1024 + 1), { status: 200 });
    stubFetch().mockResolvedValueOnce(oversized);
    expect(await client.getArtist("id_1", APP_ID)).toMatchObject({ ok: false, error: { code: "invalid_response" } });

    mockFetch.mockResolvedValueOnce(new Response("<html>", { status: 200 }));
    expect(await client.getArtist("id_1", APP_ID)).toMatchObject({ ok: false, error: { code: "invalid_response" } });
  });

  it("never surfaces the app_id from a failing request URL in errors or logs", async () => {
    // A real fetch rejection quotes the whole request URL, `app_id` included.
    stubFetch().mockRejectedValueOnce(new Error(`fetch failed for https://rest.bandsintown.com/artists/id_1?app_id=${SECRET}`));
    const client = createBandsintownClient();
    const lines: string[] = [];
    const logger = createRootLogger({ LOG_LEVEL: "info" }, new Transform({
      transform(chunk, _enc, cb) {
        lines.push(chunk.toString());
        cb();
      },
    }));

    const result = await client.getArtist("id_1", SECRET);

    if (result.ok) throw new Error("expected a failure");
    // The only shape the sync flow logs for a failure: ids and the closed code.
    logger.warn({ creatorId: "creator-1", code: result.error.code }, "Bandsintown sync failed");
    await new Promise((resolve) => setImmediate(resolve));

    expect(mockFetch.mock.calls[0]?.[0]?.toString()).toContain(`app_id=${SECRET}`);
    const text = [result.error.message, result.error.code, ...Object.values(BANDSINTOWN_CLIENT_ERROR_MESSAGES), lines.join("\n")].join("\n");
    expect(lines.length).toBeGreaterThan(0);
    expect(text).not.toContain(SECRET);
  });
});
