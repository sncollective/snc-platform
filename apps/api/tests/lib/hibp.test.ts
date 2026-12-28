import { createHash } from "node:crypto";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { checkPasswordCompromised } from "../../src/lib/hibp.js";

const TEST_PASSWORD = "low-entropy-unit-test-password";
const OTHER_PASSWORD = "another-low-entropy-test-password";

const digestFor = (password: string): string =>
  createHash("sha1").update(password, "utf8").digest("hex").toUpperCase();

const mockFetch = vi.fn<typeof fetch>();
const mockWarn = vi.fn();
const logger = { warn: mockWarn };

const check = (password = TEST_PASSWORD) =>
  checkPasswordCompromised(password, { fetchFn: mockFetch, logger });

beforeEach(() => {
  vi.clearAllMocks();
});

describe("checkPasswordCompromised", () => {
  it("matches a positive exact suffix and sends only the five-character prefix", async () => {
    const digest = digestFor(TEST_PASSWORD);
    mockFetch.mockResolvedValue(new Response(`${digest.slice(5)}:17\r\n`));

    await expect(check()).resolves.toEqual({ status: "compromised", count: 17 });

    expect(mockFetch).toHaveBeenCalledExactlyOnceWith(
      `https://api.pwnedpasswords.com/range/${digest.slice(0, 5)}`,
      expect.objectContaining({
        headers: {
          "Add-Padding": "true",
          "User-Agent": "snc-platform-api/1.0 (https://s-nc.org)",
        },
        redirect: "error",
        signal: expect.any(AbortSignal),
      }),
    );
    const [url] = mockFetch.mock.calls[0]!;
    expect(url).not.toContain(digest);
    expect(url).not.toContain(digest.slice(5));
    expect(mockWarn).not.toHaveBeenCalled();
  });

  it("does not treat HIBP's padded zero-count entry for the exact suffix as breached", async () => {
    const digest = digestFor(TEST_PASSWORD);
    const otherSuffix = digestFor(OTHER_PASSWORD).slice(5);
    mockFetch.mockResolvedValue(
      new Response(`${digest.slice(5)}:0\r\n${otherSuffix}:9\r\n`),
    );

    await expect(check()).resolves.toEqual({ status: "clean" });
  });

  it("returns clean when the range contains no matching suffix", async () => {
    const otherSuffix = digestFor(OTHER_PASSWORD).slice(5);
    mockFetch.mockResolvedValue(new Response(`${otherSuffix}:25\r\n`));

    await expect(check()).resolves.toEqual({ status: "clean" });
  });

  it("fails open with a fixed warning on timeout", async () => {
    mockFetch.mockRejectedValue(new DOMException("timed out", "TimeoutError"));

    await expect(check()).resolves.toEqual({ status: "unavailable", reason: "timeout" });
    expect(mockWarn).toHaveBeenCalledExactlyOnceWith(
      { event: "hibp_check_unavailable", reason: "timeout" },
      "HIBP password check unavailable; allowing password flow to continue",
    );
  });

  it("fails open on a network error without logging the password, hash, prefix, or suffix", async () => {
    const digest = digestFor(TEST_PASSWORD);
    mockFetch.mockRejectedValue(
      new TypeError(`fetch failed for ${TEST_PASSWORD} ${digest}`),
    );

    await expect(check()).resolves.toEqual({ status: "unavailable", reason: "network_error" });

    expect(mockWarn).toHaveBeenCalledExactlyOnceWith(
      { event: "hibp_check_unavailable", reason: "network_error" },
      "HIBP password check unavailable; allowing password flow to continue",
    );
    const logs = JSON.stringify(mockWarn.mock.calls);
    expect(logs).not.toContain(TEST_PASSWORD);
    expect(logs).not.toContain(digest);
    expect(logs).not.toContain(digest.slice(0, 5));
    expect(logs).not.toContain(digest.slice(5));
  });

  it("fails open with a credential-free warning on a 5xx response", async () => {
    mockFetch.mockResolvedValue(new Response("upstream unavailable", { status: 503 }));

    await expect(check()).resolves.toEqual({ status: "unavailable", reason: "http_503" });
    expect(mockWarn).toHaveBeenCalledExactlyOnceWith(
      { event: "hibp_check_unavailable", reason: "http_503" },
      "HIBP password check unavailable; allowing password flow to continue",
    );
  });
});
