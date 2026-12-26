import { Transform } from "node:stream";

import { describe, expect, it } from "vitest";

import { createSsrLogger } from "../../../src/lib/logger.js";

const captureOutput = () => {
  const lines: string[] = [];
  const stream = new Transform({
    transform(chunk, _encoding, callback) {
      lines.push(chunk.toString().trim());
      callback();
    },
  });
  return { stream, lines };
};

describe("Web SSR logger redaction", () => {
  it("redacts passwords, secrets and access/refresh tokens at top level and in nested objects", async () => {
    const { stream, lines } = captureOutput();
    const logger = createSsrLogger(stream);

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
    }, "redaction probe");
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
});
