import { describe, expect, it, vi, beforeEach } from "vitest";

import {
  BandsintownCooldownError,
  disconnectBandsintown,
  fetchBandsintownConfig,
  saveBandsintownConfig,
  syncBandsintown,
} from "../../../src/lib/bandsintown.js";
import { ApiServerError } from "../../../src/lib/errors.js";

const CONFIG = {
  connected: true,
  artistIdentifier: "id_15532000",
  artistDisplayName: "Animal Future",
  artistUrl: "https://www.bandsintown.com/a/15532000-animal-future",
  apiKeyConfigured: true,
  platformFallbackAvailable: false,
  lastSyncedAt: "2096-08-01T12:00:00.000Z",
  lastSyncStatus: "ok" as const,
  lastSyncError: null,
  upcomingCount: 2,
};

const jsonResponse = (body: unknown, init: ResponseInit = {}): Response =>
  new Response(JSON.stringify(body), { status: 200, ...init, headers: { "Content-Type": "application/json" } });

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn());
});

describe("Bandsintown API client", () => {
  it("reads and saves the connection and disconnects through the creator-scoped endpoints", async () => {
    const mockFetch = vi.mocked(globalThis.fetch);
    mockFetch.mockResolvedValueOnce(jsonResponse(CONFIG));
    expect(await fetchBandsintownConfig("creator/1")).toEqual(CONFIG);
    expect(mockFetch.mock.calls[0]?.[0]).toBe("/api/creators/creator%2F1/bandsintown");

    mockFetch.mockResolvedValueOnce(jsonResponse(CONFIG));
    await saveBandsintownConfig("creator-1", { artistIdentifier: "Animal Future", apiKey: null });
    const [url, init] = mockFetch.mock.calls[1] ?? [];
    expect(url).toBe("/api/creators/creator-1/bandsintown");
    expect(init).toMatchObject({ method: "PUT", body: JSON.stringify({ artistIdentifier: "Animal Future", apiKey: null }) });

    mockFetch.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await disconnectBandsintown("creator-1");
    expect(mockFetch.mock.calls[2]?.[1]).toMatchObject({ method: "DELETE" });
  });

  it("posts a manual sync with the session cookie and returns the refreshed connection", async () => {
    const mockFetch = vi.mocked(globalThis.fetch);
    mockFetch.mockResolvedValueOnce(jsonResponse({ ...CONFIG, upcomingCount: 3 }));

    const result = await syncBandsintown("creator-1");

    expect(mockFetch).toHaveBeenCalledWith("/api/creators/creator-1/bandsintown/sync", { method: "POST", credentials: "include" });
    expect(result.upcomingCount).toBe(3);
  });

  it("turns a 429 into a cooldown error carrying the Retry-After seconds", async () => {
    const mockFetch = vi.mocked(globalThis.fetch);
    mockFetch.mockResolvedValueOnce(jsonResponse(
      { error: { code: "RATE_LIMIT_EXCEEDED", message: "Bandsintown sync is cooling down; retry in 42 seconds", details: { retryAfterSeconds: 42 } } },
      { status: 429, headers: { "Retry-After": "42" } },
    ));

    const rejection = await syncBandsintown("creator-1").catch((error: unknown) => error);

    expect(rejection).toBeInstanceOf(BandsintownCooldownError);
    expect(rejection).toBeInstanceOf(ApiServerError);
    const cooldown = rejection as BandsintownCooldownError;
    expect(cooldown.retryAfterSeconds).toBe(42);
    expect(cooldown.statusCode).toBe(429);
    expect(cooldown.message).toBe("Bandsintown sync is cooling down; retry in 42 seconds");
  });

  it("falls back to the body's retryAfterSeconds when the header is absent", async () => {
    vi.mocked(globalThis.fetch).mockResolvedValueOnce(jsonResponse(
      { error: { code: "RATE_LIMIT_EXCEEDED", message: "Cooling down", details: { retryAfterSeconds: 7 } } },
      { status: 429 },
    ));

    const rejection = await syncBandsintown("creator-1").catch((error: unknown) => error);

    expect((rejection as BandsintownCooldownError).retryAfterSeconds).toBe(7);
  });

  it("surfaces other failures with their status, code and message", async () => {
    vi.mocked(globalThis.fetch).mockResolvedValueOnce(jsonResponse(
      { error: { code: "CONFLICT", message: "Bandsintown configuration changed while syncing — please retry" } },
      { status: 409 },
    ));

    const rejection = await syncBandsintown("creator-1").catch((error: unknown) => error);

    expect(rejection).toBeInstanceOf(ApiServerError);
    expect(rejection).not.toBeInstanceOf(BandsintownCooldownError);
    expect(rejection).toMatchObject({ statusCode: 409, code: "CONFLICT" });
  });
});
