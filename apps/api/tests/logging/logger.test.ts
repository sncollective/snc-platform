import { describe, it, expect } from "vitest";
import { Transform } from "node:stream";

import { createRootLogger } from "../../src/logging/logger.js";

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

// ── Tests ──

describe("createRootLogger", () => {
  it("returns a logger with the configured level (warn)", () => {
    const logger = createRootLogger({ LOG_LEVEL: "warn" });
    expect(logger.level).toBe("warn");
  });

  it("returns a logger with the configured level (debug)", () => {
    const logger = createRootLogger({ LOG_LEVEL: "debug" });
    expect(logger.level).toBe("debug");
  });

  it("redacts authorization header", async () => {
    const { stream, lines } = captureOutput();
    const logger = createRootLogger({ LOG_LEVEL: "info" }, stream);

    logger.info({ req: { headers: { authorization: "Bearer secret" } } }, "test");

    await new Promise((resolve) => setImmediate(resolve));

    expect(lines.length).toBeGreaterThan(0);
    const parsed = JSON.parse(lines[0]!);
    expect(parsed.req.headers.authorization).toBe("[REDACTED]");
  });

  it("redacts cookie header", async () => {
    const { stream, lines } = captureOutput();
    const logger = createRootLogger({ LOG_LEVEL: "info" }, stream);

    logger.info({ req: { headers: { cookie: "session=abc123" } } }, "test");

    await new Promise((resolve) => setImmediate(resolve));

    expect(lines.length).toBeGreaterThan(0);
    const parsed = JSON.parse(lines[0]!);
    expect(parsed.req.headers.cookie).toBe("[REDACTED]");
  });

  it("redacts presigned response Location headers", async () => {
    const { stream, lines } = captureOutput();
    const logger = createRootLogger({ LOG_LEVEL: "info" }, stream);

    logger.info({ res: { headers: {
      location: "https://storage.s-nc.org/bucket/key?X-Amz-Signature=secret",
      "content-type": "video/mp4",
    } } }, "test");
    await new Promise((resolve) => setImmediate(resolve));

    const headers = JSON.parse(lines[0]!).res.headers;
    expect(headers.location).toBe("[REDACTED]");
    expect(headers["content-type"]).toBe("video/mp4");
    expect(JSON.stringify(headers)).not.toContain("X-Amz-Signature=secret");
  });

  it("redacts photo-worker authentication headers", async () => {
    const { stream, lines } = captureOutput();
    const logger = createRootLogger({ LOG_LEVEL: "info" }, stream);
    logger.info({ req: { headers: {
      "x-photo-worker-signature": "request-signature",
      "x-photo-worker-response-signature": "response-signature",
      "x-photo-worker-secret": "worker-secret",
    } } }, "test");
    await new Promise((resolve) => setImmediate(resolve));
    const headers = JSON.parse(lines[0]!).req.headers;
    expect(headers["x-photo-worker-signature"]).toBe("[REDACTED]");
    expect(headers["x-photo-worker-response-signature"]).toBe("[REDACTED]");
    expect(headers["x-photo-worker-secret"]).toBe("[REDACTED]");
  });

  it("redacts Bandsintown API keys and app_id wherever they are nested", async () => {
    const { stream, lines } = captureOutput();
    const logger = createRootLogger({ LOG_LEVEL: "info" }, stream);
    logger.info({
      apiKey: "per-artist-key",
      body: { apiKey: "per-artist-key", app_id: "platform-app-id", note: "kept" },
      req: { body: { apiKey: "per-artist-key" } },
      app_id: "platform-app-id",
      url: "https://rest.bandsintown.com/artists/id_1?app_id=platform-app-id",
    }, "test");
    await new Promise((resolve) => setImmediate(resolve));

    const logged = JSON.parse(lines[0]!);
    expect(logged.apiKey).toBe("[REDACTED]");
    expect(logged.body).toEqual({ apiKey: "[REDACTED]", app_id: "[REDACTED]", note: "kept" });
    expect(logged.req.body.apiKey).toBe("[REDACTED]");
    expect(logged.app_id).toBe("[REDACTED]");
    // A secret inside a free-text field is not a key: key-based redaction cannot see inside a
    // string, which is why the Bandsintown path never logs a URL. This pins that boundary.
    expect(logged.url).toBe("https://rest.bandsintown.com/artists/id_1?app_id=platform-app-id");
  });

  it("redacts email unsubscribe tokens wherever they are logged", async () => {
    const { stream, lines } = captureOutput();
    const logger = createRootLogger({ LOG_LEVEL: "info" }, stream);
    logger.info({
      unsubscribeToken: "top-level-token",
      job: { unsubscribeToken: "nested-token", jobId: "kept" },
      req: { body: { token: "json-body-token" }, query: { token: "query-token" } },
    }, "test");
    await new Promise((resolve) => setImmediate(resolve));

    const logged = JSON.parse(lines[0]!);
    expect(logged.unsubscribeToken).toBe("[REDACTED]");
    expect(logged.job).toEqual({ unsubscribeToken: "[REDACTED]", jobId: "kept" });
    expect(logged.req.body.token).toBe("[REDACTED]");
    expect(logged.req.query.token).toBe("[REDACTED]");
    expect(JSON.stringify(logged)).not.toMatch(/top-level-token|nested-token|json-body-token|query-token/);
  });

  it("redacts mailing-list confirmation tokens wherever they are logged", async () => {
    const { stream, lines } = captureOutput();
    const logger = createRootLogger({ LOG_LEVEL: "info" }, stream);
    logger.info({
      confirmToken: "top-level-confirm",
      tokens: { confirmToken: "nested-confirm", subscriberId: "kept" },
    }, "test");
    await new Promise((resolve) => setImmediate(resolve));

    const logged = JSON.parse(lines[0]!);
    expect(logged.confirmToken).toBe("[REDACTED]");
    expect(logged.tokens).toEqual({ confirmToken: "[REDACTED]", subscriberId: "kept" });
    expect(JSON.stringify(logged)).not.toMatch(/top-level-confirm|nested-confirm/);
  });

  it("redacts passwords, secrets and access/refresh tokens at top level and in nested objects", async () => {
    const { stream, lines } = captureOutput();
    const logger = createRootLogger({ LOG_LEVEL: "info" }, stream);
    logger.info({
      password: "top-password",
      secret: "top-secret",
      accessToken: "top-access",
      refreshToken: "top-refresh",
      req: { query: { secret: "query-secret", page: "2" } },
      auth: {
        password: "nested-password",
        secret: "nested-secret",
        accessToken: "nested-access",
        refreshToken: "nested-refresh",
        provider: "kept",
      },
    }, "test");
    await new Promise((resolve) => setImmediate(resolve));

    const logged = JSON.parse(lines[0]!);
    expect(logged.password).toBe("[REDACTED]");
    expect(logged.secret).toBe("[REDACTED]");
    expect(logged.accessToken).toBe("[REDACTED]");
    expect(logged.refreshToken).toBe("[REDACTED]");
    expect(logged.req.query).toEqual({ secret: "[REDACTED]", page: "2" });
    expect(logged.auth).toEqual({
      password: "[REDACTED]",
      secret: "[REDACTED]",
      accessToken: "[REDACTED]",
      refreshToken: "[REDACTED]",
      provider: "kept",
    });
    expect(JSON.stringify(logged)).not.toMatch(
      /top-password|top-secret|top-access|top-refresh|query-secret|nested-password|nested-secret|nested-access|nested-refresh/,
    );
  });

  it("redacts privacy-request subject emails at top level and one level deep", async () => {
    const { stream, lines } = captureOutput();
    const logger = createRootLogger({ LOG_LEVEL: "info" }, stream);
    logger.info({
      subjectEmail: "top@example.test",
      request: { subjectEmail: "nested@example.test", requestId: "kept" },
    }, "test");
    await new Promise((resolve) => setImmediate(resolve));

    const logged = JSON.parse(lines[0]!);
    expect(logged.subjectEmail).toBe("[REDACTED]");
    expect(logged.request).toEqual({ subjectEmail: "[REDACTED]", requestId: "kept" });
    expect(JSON.stringify(logged)).not.toMatch(/top@example\.test|nested@example\.test/);
  });

  it("redacts DMCA claimant email addresses at top level and in nested objects", async () => {
    const { stream, lines } = captureOutput();
    const logger = createRootLogger({ LOG_LEVEL: "info" }, stream);
    logger.info({
      claimantEmail: "claimant@example.test",
      notice: { claimantEmail: "nested-claimant@example.test", noticeId: "kept" },
    }, "test");
    await new Promise((resolve) => setImmediate(resolve));

    const logged = JSON.parse(lines[0]!);
    expect(logged.claimantEmail).toBe("[REDACTED]");
    expect(logged.notice).toEqual({ claimantEmail: "[REDACTED]", noticeId: "kept" });
    expect(JSON.stringify(logged)).not.toMatch(/claimant@example\.test|nested-claimant@example\.test/);
  });

  it("redacts TOTP URIs and backup-code collections at top level and one level deep", async () => {
    const { stream, lines } = captureOutput();
    const logger = createRootLogger({ LOG_LEVEL: "info" }, stream);
    logger.info({
      totpURI: "otpauth://totp/test?secret=not-for-logs",
      backupCodes: ["not-for-logs"],
      nested: { totpURI: "otpauth://totp/nested?secret=not-for-logs", backupCodes: ["not-for-logs"] },
    }, "test");
    await new Promise((resolve) => setImmediate(resolve));

    const logged = JSON.parse(lines[0]!);
    expect(logged.totpURI).toBe("[REDACTED]");
    expect(logged.backupCodes).toBe("[REDACTED]");
    expect(logged.nested).toEqual({ totpURI: "[REDACTED]", backupCodes: "[REDACTED]" });
    expect(JSON.stringify(logged)).not.toContain("not-for-logs");
  });

  it("does not redact a token under an unrelated key: redaction is by path, which is why routes log ids only", async () => {
    const { stream, lines } = captureOutput();
    const logger = createRootLogger({ LOG_LEVEL: "info" }, stream);
    logger.info({ token: "some-other-token", url: "/unsubscribe?token=inside-a-string" }, "test");
    await new Promise((resolve) => setImmediate(resolve));

    const logged = JSON.parse(lines[0]!);
    // Key-based redaction cannot see inside a string, and an arbitrary `token` key is not
    // covered: the unsubscribe route therefore never logs a token or a query string.
    expect(logged.token).toBe("some-other-token");
    expect(logged.url).toBe("/unsubscribe?token=inside-a-string");
  });

  it("info-level messages appear in output when level is info", async () => {
    const { stream, lines } = captureOutput();
    const logger = createRootLogger({ LOG_LEVEL: "info" }, stream);

    logger.info("hello from test");

    await new Promise((resolve) => setImmediate(resolve));

    expect(lines.length).toBeGreaterThan(0);
    const parsed = JSON.parse(lines[0]!);
    expect(parsed.msg).toBe("hello from test");
  });

  it("debug-level messages are suppressed when level is warn", async () => {
    const { stream, lines } = captureOutput();
    const logger = createRootLogger({ LOG_LEVEL: "warn" }, stream);

    logger.debug("this should not appear");

    await new Promise((resolve) => setImmediate(resolve));

    expect(lines).toHaveLength(0);
  });
});
