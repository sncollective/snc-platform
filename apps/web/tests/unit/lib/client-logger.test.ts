import { describe, it, expect, vi } from "vitest";

import { logClientError, logClientWarn } from "../../../src/lib/client-logger.js";

describe("logClientError", () => {
  it("logs structured error to console.error", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});

    logClientError({
      source: "error-boundary",
      location: "TestComponent",
      error: "Something broke",
      url: "http://localhost/test",
    });

    expect(spy).toHaveBeenCalledWith(
      "[client-error]",
      expect.stringContaining('"source":"error-boundary"'),
    );
    spy.mockRestore();
  });
});

describe("logClientWarn", () => {
  it("logs the message with its structured context to console.warn", () => {
    const spy = vi.spyOn(console, "warn").mockImplementation(() => {});

    logClientWarn({ error: "Request failed", endpoint: "/api/events/upcoming" }, "Failed to load upcoming events");

    expect(spy).toHaveBeenCalledWith(
      "[warn] Failed to load upcoming events",
      '{"error":"Request failed","endpoint":"/api/events/upcoming"}',
    );
    spy.mockRestore();
  });
});
