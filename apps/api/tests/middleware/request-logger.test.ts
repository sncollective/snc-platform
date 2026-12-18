import { describe, it, expect, vi, afterEach } from "vitest";
import { Hono } from "hono";
import pino from "pino";
import { Transform } from "node:stream";

// ── Helpers ──

const captureOutput = () => {
  const lines: string[] = [];
  const stream = new Transform({
    transform(chunk, _enc, cb) {
      lines.push(chunk.toString().trim());
      cb();
    },
  });
  return { stream, lines };
};

const parseLines = (lines: string[]) =>
  lines
    .map((l) => {
      try {
        return JSON.parse(l) as Record<string, unknown>;
      } catch {
        return null;
      }
    })
    .filter((e): e is Record<string, unknown> => e !== null);

// ── Tests ──

describe("requestLogger middleware", () => {
  afterEach(() => {
    vi.resetModules();
  });

  const setupApp = async () => {
    const { stream, lines } = captureOutput();
    const mockRootLogger = pino({ level: "debug" }, stream);

    vi.doMock("../../src/logging/logger.js", () => ({
      rootLogger: mockRootLogger,
    }));

    const { requestIdMiddleware, requestLogger } = await import(
      "../../src/middleware/request-logger.js"
    );

    const app = new Hono();
    app.use("*", requestIdMiddleware);
    app.use("*", requestLogger);
    app.get("/test", (c) => {
      const logger = (c.var as { logger?: unknown }).logger;
      return c.json({ hasLogger: logger !== undefined });
    });
    app.get("/api/playout/channels/:channelId/pool/next", (c) =>
      c.req.header("x-test-unauthorized")
        ? c.json({ error: "unauthorized" }, 401)
        : c.text(""),
    );
    app.post("/api/playout/channels/:channelId/track-event", (c) => c.json({ ok: true }));
    app.post("/api/playout/broadcast/input-switch", (c) => c.json({ ok: true }));
    app.get("/throws", () => {
      throw new Error("test failure");
    });
    app.onError((_error, c) => c.json({ error: "failed" }, 500));

    return { app, lines };
  };

  it("provides c.var.logger to handlers", async () => {
    const { app } = await setupApp();

    const res = await app.request("/test");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.hasLogger).toBe(true);
  });

  it("uses x-request-id header as reqId when provided", async () => {
    const { app, lines } = await setupApp();

    await app.request("/test", {
      headers: { "x-request-id": "my-request-id-123" },
    });

    await new Promise((resolve) => setImmediate(resolve));

    const entries = parseLines(lines);
    const reqLog = entries.find((e) => e["reqId"] === "my-request-id-123");
    expect(reqLog).toBeDefined();
  });

  it("generates a UUID reqId when no x-request-id header is provided", async () => {
    const { app, lines } = await setupApp();

    await app.request("/test");

    await new Promise((resolve) => setImmediate(resolve));

    const entries = parseLines(lines);
    const uuidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
    const entryWithUuid = entries.find(
      (e) =>
        typeof e["reqId"] === "string" &&
        uuidPattern.test(e["reqId"] as string),
    );
    expect(entryWithUuid).toBeDefined();
  });

  it("logs structured response data including status code", async () => {
    const { app, lines } = await setupApp();

    await app.request("/test");

    await new Promise((resolve) => setImmediate(resolve));

    const entries = parseLines(lines);
    const resLog = entries.find((e) => e["statusCode"] !== undefined);
    expect(resLog).toBeDefined();
    expect(resLog!["statusCode"]).toBe(200);
  });

  it.each([
    ["GET", "/api/playout/channels/channel-1/pool/next"],
    ["POST", "/api/playout/channels/channel-1/track-event"],
    ["POST", "/api/playout/broadcast/input-switch"],
  ])("logs successful routine callback %s %s at debug", async (method, path) => {
    const { app, lines } = await setupApp();
    const response = await app.request(path, { method });
    await new Promise((resolve) => setImmediate(resolve));

    expect(response.status).toBe(200);
    const responseLog = parseLines(lines).find(
      (entry) => entry["path"] === path && entry["statusCode"] === 200,
    );
    expect(responseLog, JSON.stringify(parseLines(lines), null, 2)).toMatchObject({ level: 20 });
  });

  it("keeps non-2xx callback responses at info", async () => {
    const { app, lines } = await setupApp();

    await app.request("/api/playout/channels/channel-1/pool/next", {
      headers: { "x-test-unauthorized": "true" },
    });
    await new Promise((resolve) => setImmediate(resolve));

    const responseLog = parseLines(lines).find((entry) => entry["statusCode"] === 401);
    expect(responseLog).toMatchObject({ level: 30 });
  });

  it("keeps ordinary successful routes at info", async () => {
    const { app, lines } = await setupApp();

    await app.request("/test");
    await new Promise((resolve) => setImmediate(resolve));

    const responseLog = parseLines(lines).find((entry) => entry["statusCode"] === 200);
    expect(responseLog).toMatchObject({ level: 30 });
  });

  it("logs thrown request errors at error", async () => {
    const { app, lines } = await setupApp();

    await app.request("/throws");
    await new Promise((resolve) => setImmediate(resolve));

    const responseLog = parseLines(lines).find((entry) => entry["statusCode"] === 500);
    expect(responseLog).toMatchObject({ level: 50 });
  });
});
