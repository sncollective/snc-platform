import { describe, it, expect, vi, afterEach } from "vitest";

import { makeTestConfig } from "../helpers/test-constants.js";

// ── Mock Helpers ──

const mockFetch = vi.fn();

const mockFetchResponse = (body: unknown, status = 200) =>
  Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  });

const makeNowPlayingResponse = () => ({
  uri: "s3://snc-storage/playout/item-1/1080p.mp4",
  title: "Test Film",
  selected: "queue",
  elapsed: 30.0,
  remaining: 60.0,
});

// ── Setup Factories ──

/**
 * Import the module under test with mocked config and fetch.
 *
 * @param withApiUrl - whether to set LIQUIDSOAP_API_URL (default true)
 * @param withSecret - whether to set PLAYOUT_CALLBACK_SECRET (default true)
 */
const setupModule = async (withApiUrl = true, withSecret = true) => {
  vi.stubGlobal("fetch", mockFetch);
  vi.doMock("../../src/config.js", () => ({
    config: makeTestConfig({
      LIQUIDSOAP_API_URL: withApiUrl ? "http://localhost:8888" : undefined,
      PLAYOUT_CALLBACK_SECRET: withSecret
        ? "test-playout-callback-secret-minimum-32-chars"
        : undefined,
    }),
  }));
  vi.doMock("../../src/logging/logger.js", () => ({
    rootLogger: {
      child: vi.fn().mockReturnValue({
        debug: vi.fn(),
        info: vi.fn(),
        error: vi.fn(),
        warn: vi.fn(),
      }),
    },
  }));
  return await import("../../src/services/liquidsoap-client.js");
};

afterEach(() => {
  vi.resetModules();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

describe("formatAnnotatedLiquidsoapUri", () => {
  it("omits null and empty titles for backward-compatible queue pushes", async () => {
    const { formatAnnotatedLiquidsoapUri } = await setupModule();
    const uri = "s3://bucket/media.mp4";

    expect(formatAnnotatedLiquidsoapUri(uri)).toBe(`annotate:s3_uri="${uri}":${uri}`);
    expect(formatAnnotatedLiquidsoapUri(uri, null)).toBe(`annotate:s3_uri="${uri}":${uri}`);
    expect(formatAnnotatedLiquidsoapUri(uri, "")).toBe(`annotate:s3_uri="${uri}":${uri}`);
  });

  it("leaves commas unescaped inside quoted annotation values", async () => {
    const { formatAnnotatedLiquidsoapUri } = await setupModule();
    const uri = "s3://bucket/media.mp4";

    expect(formatAnnotatedLiquidsoapUri(uri, "Hello, World")).toBe(
      `annotate:s3_uri="${uri}",title="Hello, World":${uri}`,
    );
  });

  it("escapes quotes, backslashes, and control characters in titles", async () => {
    const { formatAnnotatedLiquidsoapUri } = await setupModule();
    const uri = "s3://bucket/media.mp4";
    const title = 'A \\ "quoted"\nnext\rreturn\t\u0001\u007f\u2028end';

    expect(formatAnnotatedLiquidsoapUri(uri, title)).toBe(
      `annotate:s3_uri="${uri}",title="A \\\\ \\"quoted\\"\\nnext\\rreturn\\t\\x01\\x7f end":${uri}`,
    );
  });
});

// ── createLiquidsoapClient ──

describe("createLiquidsoapClient", () => {
  describe("pushTrack", () => {
    it("returns err when LIQUIDSOAP_API_URL is not configured", async () => {
      const { createLiquidsoapClient } = await setupModule(false);
      const client = createLiquidsoapClient();
      const result = await client.pushTrack("channel-1", "s3://snc-storage/playout/item-1/1080p.mp4");
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe("LIQUIDSOAP_NOT_CONFIGURED");
        expect(result.error.statusCode).toBe(503);
      }
    });

    it("POSTs to /channels/{channelId}/queue with bearer authentication", async () => {
      const { createLiquidsoapClient } = await setupModule();
      const client = createLiquidsoapClient();
      mockFetch.mockReturnValue(mockFetchResponse("queued", 200));

      await client.pushTrack("channel-1", "s3://snc-storage/playout/item-1/1080p.mp4");

      expect(mockFetch).toHaveBeenCalledWith(
        "http://localhost:8888/channels/channel-1/queue",
        expect.objectContaining({
          method: "POST",
          headers: expect.objectContaining({
            Authorization: "Bearer test-playout-callback-secret-minimum-32-chars",
          }),
        }),
      );
    });

    it("returns err when PLAYOUT_CALLBACK_SECRET is not configured", async () => {
      const { createLiquidsoapClient } = await setupModule(true, false);
      const client = createLiquidsoapClient();
      const result = await client.pushTrack("channel-1", "s3://snc-storage/playout/item-1/1080p.mp4");

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe("LIQUIDSOAP_SECRET_NOT_CONFIGURED");
        expect(result.error.statusCode).toBe(503);
      }
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it("wraps URI with annotate:s3_uri= before POSTing", async () => {
      const { createLiquidsoapClient } = await setupModule();
      const client = createLiquidsoapClient();
      const uri = "s3://snc-storage/playout/item-1/1080p.mp4";
      mockFetch.mockReturnValue(mockFetchResponse("queued", 200));

      await client.pushTrack("channel-1", uri);

      expect(mockFetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          body: `annotate:s3_uri="${uri}":${uri}`,
          headers: {
            Authorization: "Bearer test-playout-callback-secret-minimum-32-chars",
            "Content-Type": "text/plain",
          },
        }),
      );
    });

    it("annotates the resolved database title when supplied", async () => {
      const { createLiquidsoapClient } = await setupModule();
      const client = createLiquidsoapClient();
      const uri = "s3://snc-storage/playout/item-1/1080p.mp4";
      mockFetch.mockReturnValue(mockFetchResponse("queued", 200));

      await client.pushTrack("channel-1", uri, "Test Film");

      expect(mockFetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          body: `annotate:s3_uri="${uri}",title="Test Film":${uri}`,
        }),
      );
    });

    it("returns ok on success", async () => {
      const { createLiquidsoapClient } = await setupModule();
      const client = createLiquidsoapClient();
      mockFetch.mockReturnValue(mockFetchResponse("queued", 200));

      const result = await client.pushTrack("channel-1", "s3://snc-storage/playout/item-1/1080p.mp4");
      expect(result.ok).toBe(true);
    });

    it("returns err on non-2xx response", async () => {
      const { createLiquidsoapClient } = await setupModule();
      const client = createLiquidsoapClient();
      mockFetch.mockReturnValue(mockFetchResponse({}, 500));

      const result = await client.pushTrack("channel-1", "s3://snc-storage/playout/item-1/1080p.mp4");
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe("LIQUIDSOAP_ERROR");
        expect(result.error.statusCode).toBe(502);
      }
    });

    it("returns err when Liquidsoap is unreachable", async () => {
      const { createLiquidsoapClient } = await setupModule();
      const client = createLiquidsoapClient();
      mockFetch.mockRejectedValue(new Error("connection refused"));

      const result = await client.pushTrack("channel-1", "s3://snc-storage/playout/item-1/1080p.mp4");
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe("LIQUIDSOAP_ERROR");
      }
    });

    it("returns err on timeout (AbortError)", async () => {
      const { createLiquidsoapClient } = await setupModule();
      const client = createLiquidsoapClient();
      const abortError = new Error("The operation was aborted");
      abortError.name = "AbortError";
      mockFetch.mockRejectedValue(abortError);

      const result = await client.pushTrack("channel-1", "s3://snc-storage/playout/item-1/1080p.mp4");
      expect(result.ok).toBe(false);
    });
  });

  describe("skipTrack", () => {
    it("returns err when LIQUIDSOAP_API_URL is not configured", async () => {
      const { createLiquidsoapClient } = await setupModule(false);
      const client = createLiquidsoapClient();
      const result = await client.skipTrack("channel-1");
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe("LIQUIDSOAP_NOT_CONFIGURED");
      }
    });

    it("POSTs to /channels/{channelId}/skip with bearer authentication", async () => {
      const { createLiquidsoapClient } = await setupModule();
      const client = createLiquidsoapClient();
      mockFetch.mockReturnValue(mockFetchResponse("skipped", 200));

      await client.skipTrack("channel-1");

      expect(mockFetch).toHaveBeenCalledWith(
        "http://localhost:8888/channels/channel-1/skip",
        expect.objectContaining({
          method: "POST",
          headers: expect.objectContaining({
            Authorization: "Bearer test-playout-callback-secret-minimum-32-chars",
          }),
        }),
      );
    });

    it("returns err when PLAYOUT_CALLBACK_SECRET is not configured", async () => {
      const { createLiquidsoapClient } = await setupModule(true, false);
      const client = createLiquidsoapClient();
      const result = await client.skipTrack("channel-1");

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe("LIQUIDSOAP_SECRET_NOT_CONFIGURED");
        expect(result.error.statusCode).toBe(503);
      }
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it("returns ok on success", async () => {
      const { createLiquidsoapClient } = await setupModule();
      const client = createLiquidsoapClient();
      mockFetch.mockReturnValue(mockFetchResponse("skipped", 200));

      const result = await client.skipTrack("channel-1");
      expect(result.ok).toBe(true);
    });

    it("returns err on non-2xx response", async () => {
      const { createLiquidsoapClient } = await setupModule();
      const client = createLiquidsoapClient();
      mockFetch.mockReturnValue(mockFetchResponse({}, 500));

      const result = await client.skipTrack("channel-1");
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe("LIQUIDSOAP_ERROR");
      }
    });

    it("returns err when Liquidsoap is unreachable", async () => {
      const { createLiquidsoapClient } = await setupModule();
      const client = createLiquidsoapClient();
      mockFetch.mockRejectedValue(new Error("connection refused"));

      const result = await client.skipTrack("channel-1");
      expect(result.ok).toBe(false);
    });
  });

  describe("getNowPlaying", () => {
    it("returns null when LIQUIDSOAP_API_URL is not configured", async () => {
      const { createLiquidsoapClient } = await setupModule(false);
      const client = createLiquidsoapClient();
      const result = await client.getNowPlaying("channel-1");
      expect(result).toBeNull();
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it("GETs /channels/{channelId}/now-playing", async () => {
      const { createLiquidsoapClient } = await setupModule();
      const client = createLiquidsoapClient();
      mockFetch.mockReturnValue(mockFetchResponse(makeNowPlayingResponse()));

      await client.getNowPlaying("channel-1");

      expect(mockFetch).toHaveBeenCalledWith(
        "http://localhost:8888/channels/channel-1/now-playing",
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
      );
    });

    it("returns parsed now-playing data including selected field", async () => {
      const { createLiquidsoapClient } = await setupModule();
      const client = createLiquidsoapClient();
      mockFetch.mockReturnValue(mockFetchResponse(makeNowPlayingResponse()));

      const result = await client.getNowPlaying("channel-1");

      expect(result).not.toBeNull();
      expect(result?.uri).toBe("s3://snc-storage/playout/item-1/1080p.mp4");
      expect(result?.title).toBe("Test Film");
      expect(result?.selected).toBe("queue");
      expect(result?.elapsed).toBe(30.0);
      expect(result?.remaining).toBe(60.0);
    });

    it("returns null on non-2xx response", async () => {
      const { createLiquidsoapClient } = await setupModule();
      const client = createLiquidsoapClient();
      mockFetch.mockReturnValue(mockFetchResponse({}, 500));

      const result = await client.getNowPlaying("channel-1");
      expect(result).toBeNull();
    });

    it("returns null when Liquidsoap is unreachable", async () => {
      const { createLiquidsoapClient } = await setupModule();
      const client = createLiquidsoapClient();
      mockFetch.mockRejectedValue(new Error("connection refused"));

      const result = await client.getNowPlaying("channel-1");
      expect(result).toBeNull();
    });

    it("returns null on timeout", async () => {
      const { createLiquidsoapClient } = await setupModule();
      const client = createLiquidsoapClient();
      const abortError = new Error("The operation was aborted");
      abortError.name = "AbortError";
      mockFetch.mockRejectedValue(abortError);

      const result = await client.getNowPlaying("channel-1");
      expect(result).toBeNull();
    });
  });

  // ── Editorial control verbs (secret-guarded) ──
  // setMode and setManualTier removed (B1 downgrade 2026-06-17): those are no longer live
  // verbs; they apply via regenerate-and-restart in the control service. The client only
  // exposes armQueue as the one live editorial verb.

  describe("armQueue", () => {
    it("returns err when PLAYOUT_CALLBACK_SECRET is not configured", async () => {
      const { createLiquidsoapClient } = await setupModule(true, false);
      const client = createLiquidsoapClient();
      const result = await client.armQueue("channel-1", true);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe("LIQUIDSOAP_SECRET_NOT_CONFIGURED");
        expect(result.error.statusCode).toBe(503);
      }
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it("returns err when LIQUIDSOAP_API_URL is not configured", async () => {
      const { createLiquidsoapClient } = await setupModule(false, true);
      const client = createLiquidsoapClient();
      const result = await client.armQueue("channel-1", true);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe("LIQUIDSOAP_NOT_CONFIGURED");
      }
    });

    it("POSTs 'true' to /channels/{channelId}/arm with bearer authentication when armed=true", async () => {
      const { createLiquidsoapClient } = await setupModule();
      const client = createLiquidsoapClient();
      mockFetch.mockReturnValue(mockFetchResponse("ok", 200));

      await client.armQueue("channel-1", true);

      expect(mockFetch).toHaveBeenCalledWith(
        "http://localhost:8888/channels/channel-1/arm",
        expect.objectContaining({
          method: "POST",
          body: "true",
          headers: expect.objectContaining({
            Authorization: "Bearer test-playout-callback-secret-minimum-32-chars",
          }),
        }),
      );
    });

    it("POSTs 'false' to /channels/{channelId}/arm when armed=false", async () => {
      const { createLiquidsoapClient } = await setupModule();
      const client = createLiquidsoapClient();
      mockFetch.mockReturnValue(mockFetchResponse("ok", 200));

      await client.armQueue("channel-1", false);

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining("/channels/channel-1/arm"),
        expect.objectContaining({ body: "false" }),
      );
    });

    it("returns ok on success", async () => {
      const { createLiquidsoapClient } = await setupModule();
      const client = createLiquidsoapClient();
      mockFetch.mockReturnValue(mockFetchResponse("ok", 200));

      const result = await client.armQueue("channel-1", true);
      expect(result.ok).toBe(true);
    });

    it("returns err on non-2xx response", async () => {
      const { createLiquidsoapClient } = await setupModule();
      const client = createLiquidsoapClient();
      mockFetch.mockReturnValue(mockFetchResponse({}, 401));

      const result = await client.armQueue("channel-1", true);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe("LIQUIDSOAP_ERROR");
      }
    });

    it("returns err when Liquidsoap is unreachable", async () => {
      const { createLiquidsoapClient } = await setupModule();
      const client = createLiquidsoapClient();
      mockFetch.mockRejectedValue(new Error("connection refused"));

      const result = await client.armQueue("channel-1", true);
      expect(result.ok).toBe(false);
    });

    it("returns err on timeout", async () => {
      const { createLiquidsoapClient } = await setupModule();
      const client = createLiquidsoapClient();
      const abortError = new Error("The operation was aborted");
      abortError.name = "AbortError";
      mockFetch.mockRejectedValue(abortError);

      const result = await client.armQueue("channel-1", true);
      expect(result.ok).toBe(false);
    });
  });

});
// setManualTier removed (B1 downgrade 2026-06-17): no longer a live client verb.

// ── createStubLiquidsoapClient ──

describe("createStubLiquidsoapClient", () => {
  it("pushTrack returns ok without calling fetch", async () => {
    const { createStubLiquidsoapClient } = await setupModule();
    const client = createStubLiquidsoapClient();

    const result = await client.pushTrack("channel-1", "s3://snc-storage/playout/item-1/1080p.mp4");
    expect(result.ok).toBe(true);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("skipTrack returns ok without calling fetch", async () => {
    const { createStubLiquidsoapClient } = await setupModule();
    const client = createStubLiquidsoapClient();

    const result = await client.skipTrack("channel-1");
    expect(result.ok).toBe(true);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("getNowPlaying returns null without calling fetch", async () => {
    const { createStubLiquidsoapClient } = await setupModule();
    const client = createStubLiquidsoapClient();

    const result = await client.getNowPlaying("channel-1");
    expect(result).toBeNull();
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("armQueue returns ok without calling fetch", async () => {
    const { createStubLiquidsoapClient } = await setupModule();
    const client = createStubLiquidsoapClient();

    const result = await client.armQueue("channel-1", true);
    expect(result.ok).toBe(true);
    expect(mockFetch).not.toHaveBeenCalled();
  });
});
// setMode and setManualTier stub tests removed (B1 downgrade 2026-06-17).
