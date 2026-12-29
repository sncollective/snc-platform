import { describe, it, expect, vi, afterEach } from "vitest";

afterEach(() => {
  vi.resetModules();
});

describe("GET /health", () => {
  it("returns 200 with { status: \"ok\" }", async () => {
    const { app } = await import("../../src/app.js");
    const res = await app.request("/health");

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toStrictEqual({ status: "ok" });
  });

  it("returns JSON content-type header", async () => {
    const { app } = await import("../../src/app.js");
    const res = await app.request("/health");

    expect(res.headers.get("content-type")).toContain("application/json");
  });
});

describe.each(["/health/ready", "/api/health/ready"])("GET %s", (path) => {
  it("returns live PostgreSQL readiness with caching disabled", async () => {
    const { app } = await import("../../src/app.js");
    const res = await app.request(path);

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/json");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toStrictEqual({ status: "ok", checks: { database: "ok" } });
  });
});
