import { describe, it, expect, vi } from "vitest";
import type { Context } from "hono";

import { DESTINATION_NOT_CREATED_SEARCH_PARAM } from "@snc/shared";

import { setupRouteTest } from "../helpers/route-test-factory.js";

// ── Mock Services ──

const mockStartTwitchConnect = vi.fn();
const mockHandleTwitchCallback = vi.fn();
const mockStartYouTubeConnect = vi.fn();
const mockHandleYouTubeCallback = vi.fn();
const mockCreateCreatorSimulcastDestination = vi.fn();
const mockRequireCreatorPermission = vi.fn();

// ── Mock Request Logger ──

/** Stands in for the request logger hono-pino installs on every request. */
const mockRequestLogger = {
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
};

type RequestLoggerEnv = { Variables: { logger: typeof mockRequestLogger } };

/**
 * Everything the request logged at every level, as text, for asserting what never reaches a log
 * line.
 */
const loggedText = (): string =>
  JSON.stringify(Object.values(mockRequestLogger).map((level) => level.mock.calls));

const STREAMING_PAGE = "http://localhost:3080/creators/creator-1/manage/streaming";

// ── Test Context ──

const ctx = setupRouteTest({
  mockAuth: true,
  mockRole: false,
  mocks: () => {
    vi.doMock("../../src/services/streaming-connect.js", () => ({
      startTwitchConnect: mockStartTwitchConnect,
      handleTwitchCallback: mockHandleTwitchCallback,
      startYouTubeConnect: mockStartYouTubeConnect,
      handleYouTubeCallback: mockHandleYouTubeCallback,
      cleanExpiredStates: vi.fn(),
    }));

    vi.doMock("../../src/services/simulcast.js", () => ({
      createCreatorSimulcastDestination: mockCreateCreatorSimulcastDestination,
    }));

    vi.doMock("../../src/services/creator-team.js", () => ({
      requireCreatorPermission: mockRequireCreatorPermission,
    }));
  },
  mountRoute: async (app) => {
    app.use("*", async (c: Context<RequestLoggerEnv>, next) => {
      c.set("logger", mockRequestLogger);
      await next();
    });
    const { streamingConnectRoutes } = await import(
      "../../src/routes/streaming-connect.routes.js"
    );
    app.route("/api/streaming/connect", streamingConnectRoutes);
  },
  beforeEach: () => {
    mockRequireCreatorPermission.mockResolvedValue(undefined);

    mockStartTwitchConnect.mockReturnValue({
      ok: true,
      value: {
        authorizationUrl: "https://id.twitch.tv/oauth2/authorize?state=abc",
        state: "abc",
      },
    });

    mockHandleTwitchCallback.mockResolvedValue({
      ok: true,
      value: {
        credentials: {
          platform: "twitch",
          rtmpUrl: "rtmp://live.twitch.tv/app",
          streamKey: "live_test_key",
        },
        userId: "user-1",
        creatorId: "creator-1",
      },
    });

    mockStartYouTubeConnect.mockReturnValue({
      ok: true,
      value: {
        authorizationUrl: "https://accounts.google.com/o/oauth2/v2/auth?state=xyz",
        state: "xyz",
      },
    });

    mockHandleYouTubeCallback.mockResolvedValue({
      ok: true,
      value: {
        credentials: {
          platform: "youtube",
          rtmpUrl: "rtmp://a.rtmp.youtube.com/live2",
          streamKey: "yt-stream-key",
        },
        userId: "user-1",
        creatorId: "creator-1",
      },
    });

    mockCreateCreatorSimulcastDestination.mockResolvedValue({ ok: true, value: {} });
  },
});

// ── Tests ──

describe("POST /api/streaming/connect/twitch/start", () => {
  it("returns authorization URL for a member who holds manageStreaming", async () => {
    const roles = ["stakeholder", "admin"];
    ctx.auth.roles = roles;

    const res = await ctx.app.request("/api/streaming/connect/twitch/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ creatorId: "creator-1" }),
    });

    expect(res.status).toBe(200);
    const body = await res.json() as { authorizationUrl: string };
    expect(body.authorizationUrl).toContain("twitch.tv");
    expect(mockStartTwitchConnect).toHaveBeenCalledWith("user_test123", "creator-1");
    expect(mockRequireCreatorPermission).toHaveBeenCalledWith(
      "user_test123",
      "creator-1",
      "manageStreaming",
      roles,
    );
    // The roles requireAuth hydrated are handed over as they are, not looked up again.
    expect(mockRequireCreatorPermission.mock.calls[0]?.[3]).toBe(roles);
  });

  it("returns 401 when not authenticated", async () => {
    ctx.auth.user = null;
    ctx.auth.session = null;

    const res = await ctx.app.request("/api/streaming/connect/twitch/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ creatorId: "creator-1" }),
    });

    expect(res.status).toBe(401);
  });

  it("returns 403 and starts no OAuth flow when the caller lacks manageStreaming permission", async () => {
    const { ForbiddenError } = await import("@snc/shared");
    mockRequireCreatorPermission.mockRejectedValue(new ForbiddenError("Insufficient permissions"));

    const res = await ctx.app.request("/api/streaming/connect/twitch/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ creatorId: "creator-1" }),
    });

    expect(res.status).toBe(403);
    expect(mockRequireCreatorPermission).toHaveBeenCalledWith(
      "user_test123",
      "creator-1",
      "manageStreaming",
      [],
    );
    expect(mockStartTwitchConnect).not.toHaveBeenCalled();
  });

  it("returns 400 when creatorId is missing", async () => {
    const res = await ctx.app.request("/api/streaming/connect/twitch/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });

    expect(res.status).toBe(400);
  });

  it("propagates service error when Twitch is not configured", async () => {
    const { AppError } = await import("@snc/shared");
    mockStartTwitchConnect.mockReturnValue({
      ok: false,
      error: new AppError("TWITCH_NOT_CONFIGURED", "Twitch is not configured", 503),
    });

    const res = await ctx.app.request("/api/streaming/connect/twitch/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ creatorId: "creator-1" }),
    });

    expect(res.status).toBe(503);
  });
});

describe("GET /api/streaming/connect/twitch/callback", () => {
  it("creates simulcast destination and redirects on success", async () => {
    const res = await ctx.app.request(
      "/api/streaming/connect/twitch/callback?code=auth-code&state=valid-state",
    );

    expect(res.status).toBe(302);
    expect(mockHandleTwitchCallback).toHaveBeenCalledWith("auth-code", "valid-state");
    expect(mockCreateCreatorSimulcastDestination).toHaveBeenCalledWith(
      "user-1", // from the handleTwitchCallback mock result
      "creator-1",
      {
        platform: "twitch",
        label: "Twitch",
        rtmpUrl: "rtmp://live.twitch.tv/app",
        streamKey: "live_test_key",
      },
    );

    const location = res.headers.get("location");
    expect(location).toBe(STREAMING_PAGE);
    expect(location).not.toContain("live_test_key");
    expect(mockRequestLogger.warn).not.toHaveBeenCalled();
    expect(mockRequestLogger.error).not.toHaveBeenCalled();
    expect(loggedText()).not.toContain("live_test_key");
  });

  it("lands with the not-created flag and logs ids only when the destination is refused", async () => {
    const { ValidationError } = await import("@snc/shared");
    mockCreateCreatorSimulcastDestination.mockResolvedValue({
      ok: false,
      error: new ValidationError("Maximum of 5 simulcast destinations per creator"),
    });

    const res = await ctx.app.request(
      "/api/streaming/connect/twitch/callback?code=auth-code&state=valid-state",
    );

    // The connect itself still succeeds: the same 302, plus the flag the landing page reads.
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(
      `${STREAMING_PAGE}?${DESTINATION_NOT_CREATED_SEARCH_PARAM}=twitch`,
    );
    expect(mockRequestLogger.warn).toHaveBeenCalledWith(
      { userId: "user-1", creatorId: "creator-1", platform: "twitch", reason: "VALIDATION_ERROR" },
      expect.any(String),
    );
    expect(mockRequestLogger.error).not.toHaveBeenCalled();
    expect(loggedText()).not.toContain("live_test_key");
    expect(loggedText()).not.toContain("rtmp://live.twitch.tv/app");
  });

  it("redirects to login when state is invalid", async () => {
    const { AppError } = await import("@snc/shared");
    mockHandleTwitchCallback.mockResolvedValue({
      ok: false,
      error: new AppError("TWITCH_INVALID_STATE", "Invalid state", 400),
    });

    const res = await ctx.app.request(
      "/api/streaming/connect/twitch/callback?code=bad-code&state=bad-state",
    );

    expect(res.status).toBe(302);
    const location = res.headers.get("location");
    expect(location).toContain("/login?error=TWITCH_INVALID_STATE");
  });

  it("redirects to login when state is expired", async () => {
    const { AppError } = await import("@snc/shared");
    mockHandleTwitchCallback.mockResolvedValue({
      ok: false,
      error: new AppError("TWITCH_STATE_EXPIRED", "State expired", 400),
    });

    const res = await ctx.app.request(
      "/api/streaming/connect/twitch/callback?code=code&state=expired",
    );

    expect(res.status).toBe(302);
    const location = res.headers.get("location");
    expect(location).toContain("/login?error=TWITCH_STATE_EXPIRED");
  });

  it("returns 400 when code is missing", async () => {
    const res = await ctx.app.request(
      "/api/streaming/connect/twitch/callback?state=valid-state",
    );

    expect(res.status).toBe(400);
  });

  it("returns 400 when state is missing", async () => {
    const res = await ctx.app.request(
      "/api/streaming/connect/twitch/callback?code=auth-code",
    );

    expect(res.status).toBe(400);
  });

  it("lands with the not-created flag and logs the error class when creation throws", async () => {
    // A driver error echoes its statement parameters, so its message carries the stream key.
    mockCreateCreatorSimulcastDestination.mockRejectedValue(
      new Error("Failed query: insert into simulcast_destinations params: live_test_key"),
    );

    const res = await ctx.app.request(
      "/api/streaming/connect/twitch/callback?code=auth-code&state=valid-state",
    );

    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(
      `${STREAMING_PAGE}?${DESTINATION_NOT_CREATED_SEARCH_PARAM}=twitch`,
    );
    expect(mockRequestLogger.error).toHaveBeenCalledWith(
      { userId: "user-1", creatorId: "creator-1", platform: "twitch", reason: "Error" },
      expect.any(String),
    );
    expect(loggedText()).not.toContain("live_test_key");
  });
});

describe("POST /api/streaming/connect/youtube/start", () => {
  it("returns authorization URL for a member who holds manageStreaming", async () => {
    const roles = ["stakeholder"];
    ctx.auth.roles = roles;

    const res = await ctx.app.request("/api/streaming/connect/youtube/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ creatorId: "creator-1" }),
    });

    expect(res.status).toBe(200);
    const body = await res.json() as { authorizationUrl: string };
    expect(body.authorizationUrl).toContain("google.com");
    expect(mockStartYouTubeConnect).toHaveBeenCalledWith("user_test123", "creator-1");
    expect(mockRequireCreatorPermission).toHaveBeenCalledWith(
      "user_test123",
      "creator-1",
      "manageStreaming",
      roles,
    );
  });

  it("returns 401 when not authenticated", async () => {
    ctx.auth.user = null;
    ctx.auth.session = null;

    const res = await ctx.app.request("/api/streaming/connect/youtube/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ creatorId: "creator-1" }),
    });

    expect(res.status).toBe(401);
  });

  it("returns 403 and starts no OAuth flow when the caller lacks manageStreaming permission", async () => {
    const { ForbiddenError } = await import("@snc/shared");
    mockRequireCreatorPermission.mockRejectedValue(new ForbiddenError("Insufficient permissions"));

    const res = await ctx.app.request("/api/streaming/connect/youtube/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ creatorId: "creator-1" }),
    });

    expect(res.status).toBe(403);
    expect(mockRequireCreatorPermission).toHaveBeenCalledWith(
      "user_test123",
      "creator-1",
      "manageStreaming",
      [],
    );
    expect(mockStartYouTubeConnect).not.toHaveBeenCalled();
  });

  it("propagates service error when YouTube is not configured", async () => {
    const { AppError } = await import("@snc/shared");
    mockStartYouTubeConnect.mockReturnValue({
      ok: false,
      error: new AppError("YOUTUBE_NOT_CONFIGURED", "YouTube is not configured", 503),
    });

    const res = await ctx.app.request("/api/streaming/connect/youtube/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ creatorId: "creator-1" }),
    });

    expect(res.status).toBe(503);
  });
});

describe("GET /api/streaming/connect/youtube/callback", () => {
  it("creates simulcast destination and redirects on success", async () => {
    const res = await ctx.app.request(
      "/api/streaming/connect/youtube/callback?code=yt-code&state=valid-state",
    );

    expect(res.status).toBe(302);
    expect(mockHandleYouTubeCallback).toHaveBeenCalledWith("yt-code", "valid-state");
    expect(mockCreateCreatorSimulcastDestination).toHaveBeenCalledWith(
      "user-1",
      "creator-1",
      {
        platform: "youtube",
        label: "YouTube",
        rtmpUrl: "rtmp://a.rtmp.youtube.com/live2",
        streamKey: "yt-stream-key",
      },
    );

    const location = res.headers.get("location");
    expect(location).toBe(STREAMING_PAGE);
    expect(location).not.toContain("yt-stream-key");
    expect(mockRequestLogger.warn).not.toHaveBeenCalled();
    expect(mockRequestLogger.error).not.toHaveBeenCalled();
    expect(loggedText()).not.toContain("yt-stream-key");
  });

  it("lands with the not-created flag when permission fails", async () => {
    const { ForbiddenError } = await import("@snc/shared");
    mockCreateCreatorSimulcastDestination.mockResolvedValue({
      ok: false,
      error: new ForbiddenError(
        "Only creator owners or platform admins can manage simulcast destinations",
      ),
    });

    const res = await ctx.app.request(
      "/api/streaming/connect/youtube/callback?code=yt-code&state=valid-state",
    );

    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(
      `${STREAMING_PAGE}?${DESTINATION_NOT_CREATED_SEARCH_PARAM}=youtube`,
    );
    expect(mockRequestLogger.warn).toHaveBeenCalledWith(
      { userId: "user-1", creatorId: "creator-1", platform: "youtube", reason: "FORBIDDEN" },
      expect.any(String),
    );
  });

  it("redirects to login when state is invalid", async () => {
    const { AppError } = await import("@snc/shared");
    mockHandleYouTubeCallback.mockResolvedValue({
      ok: false,
      error: new AppError("YOUTUBE_INVALID_STATE", "Invalid state", 400),
    });

    const res = await ctx.app.request(
      "/api/streaming/connect/youtube/callback?code=bad-code&state=bad-state",
    );

    expect(res.status).toBe(302);
    const location = res.headers.get("location");
    expect(location).toContain("/login?error=YOUTUBE_INVALID_STATE");
  });

  it("returns 400 when code is missing", async () => {
    const res = await ctx.app.request(
      "/api/streaming/connect/youtube/callback?state=valid-state",
    );

    expect(res.status).toBe(400);
  });
});

// ── Rate limiting ──

const START_PATHS = {
  twitch: "/api/streaming/connect/twitch/start",
  youtube: "/api/streaming/connect/youtube/start",
} as const;

const CALLBACK_PATHS = {
  twitch: "/api/streaming/connect/twitch/callback?code=code&state=state",
  youtube: "/api/streaming/connect/youtube/callback?code=code&state=state",
} as const;

type Platform = keyof typeof START_PATHS;

const otherPlatform = (platform: Platform): Platform =>
  platform === "twitch" ? "youtube" : "twitch";

const startRequest = async (platform: Platform): Promise<Response> =>
  ctx.app.request(START_PATHS[platform], {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ creatorId: "creator-1" }),
  });

/** A limiter refusal keeps the shared error envelope and names a retry interval. */
const expectRateLimited = async (res: Response): Promise<void> => {
  expect(res.status).toBe(429);
  expect(res.headers.get("Retry-After")).toMatch(/^\d+$/);
  expect(await res.json()).toMatchObject({ error: { code: "RATE_LIMIT_EXCEEDED" } });
};

describe("streaming-connect rate limiting", () => {
  it.each(["twitch", "youtube"] as const)(
    "shares one start bucket: the eleventh %s start is refused",
    async (refused) => {
      const other = otherPlatform(refused);

      // Five starts per platform fill the ten-request bucket they both draw on.
      for (let i = 0; i < 5; i++) {
        expect((await startRequest(other)).status).toBe(200);
        expect((await startRequest(refused)).status).toBe(200);
      }

      await expectRateLimited(await startRequest(refused));
      // The other platform's next start draws on the same exhausted bucket: the
      // limiters are shared, not per platform.
      await expectRateLimited(await startRequest(other));

      expect(mockStartTwitchConnect).toHaveBeenCalledTimes(5);
      expect(mockStartYouTubeConnect).toHaveBeenCalledTimes(5);
    },
  );

  it("refuses a start before authentication once the bucket is exhausted", async () => {
    for (let i = 0; i < 10; i++) {
      expect((await startRequest("twitch")).status).toBe(200);
    }

    ctx.auth.user = null;
    ctx.auth.session = null;

    // 429 rather than 401: the limiter runs ahead of requireAuth.
    await expectRateLimited(await startRequest("youtube"));
    expect(mockStartYouTubeConnect).not.toHaveBeenCalled();
  });

  it("shares one callback bucket: the sixty-first callback is refused", async () => {
    // Thirty callbacks per platform fill the sixty-request bucket they both draw on.
    for (let i = 0; i < 30; i++) {
      expect((await ctx.app.request(CALLBACK_PATHS.twitch)).status).toBe(302);
      expect((await ctx.app.request(CALLBACK_PATHS.youtube)).status).toBe(302);
    }

    await expectRateLimited(await ctx.app.request(CALLBACK_PATHS.twitch));
    await expectRateLimited(await ctx.app.request(CALLBACK_PATHS.youtube));

    expect(mockHandleTwitchCallback).toHaveBeenCalledTimes(30);
    expect(mockHandleYouTubeCallback).toHaveBeenCalledTimes(30);
  });
});
