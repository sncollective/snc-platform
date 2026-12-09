import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The resolution half of the simulcast address guard: a destination's host must be a
// public address or resolve only to public addresses. The resolver and the logger
// are replaced; the address classification is real.

// ── Mocks ──

const mockLookup = vi.fn();
const mockLogger = { info: vi.fn(), warn: vi.fn(), error: vi.fn(), child: vi.fn() };

// ── Fixtures ──

const PUBLIC = [
  { address: "93.184.216.34", family: 4 },
  { address: "2606:4700:4700::1111", family: 6 },
];

const REFUSAL_MESSAGE = "RTMP destination host must resolve to a public address";

const resolverError = (code: string): Error &
  { code: string } => Object.assign(new Error(`getaddrinfo ${code}`), { code });

// ── Setup ──

const setupModule = async () => {
  vi.doMock("node:dns/promises", () => ({ lookup: mockLookup }));
  vi.doMock("../../src/logging/logger.js", () => ({ rootLogger: { child: mockLogger.child } }));
  return await import("../../src/services/simulcast-host.js");
};

beforeEach(() => {
  mockLogger.child.mockReturnValue(mockLogger);
  mockLookup.mockResolvedValue(PUBLIC);
});

afterEach(() => {
  vi.resetModules();
  vi.useRealTimers();
});

// ── Tests ──

describe("assertRtmpHostResolvesPublicly", () => {
  it("passes a name whose addresses are all public", async () => {
    const { assertRtmpHostResolvesPublicly } = await setupModule();

    const result = await assertRtmpHostResolvesPublicly("rtmp://stream.example.com:1935/live");

    expect(result).toEqual({ ok: true, value: undefined });
    expect(mockLookup).toHaveBeenCalledWith("stream.example.com", { all: true });
    expect(mockLogger.warn).not.toHaveBeenCalled();
  });

  it("refuses a name with any non-public address, and says which in the log", async () => {
    mockLookup.mockResolvedValue([PUBLIC[0], { address: "10.0.0.5", family: 4 }]);
    const { assertRtmpHostResolvesPublicly } = await setupModule();

    const result = await assertRtmpHostResolvesPublicly("rtmp://10.0.0.5.nip.io/live");

    expect(result).toMatchObject({ ok: false, error: { code: "VALIDATION_ERROR" } });
    expect(mockLogger.warn).toHaveBeenCalledWith(
      {
        event: "simulcast_destination_refused",
        at: "save",
        host: "10.0.0.5.nip.io",
        reason: "non_public_address",
        addresses: ["93.184.216.34", "10.0.0.5"],
      },
      expect.any(String),
    );
  });

  it("refuses a name that resolves to loopback or to a unique-local address", async () => {
    const { assertRtmpHostResolvesPublicly } = await setupModule();

    mockLookup.mockResolvedValue([{ address: "127.0.0.1", family: 4 }]);
    const loopback = await assertRtmpHostResolvesPublicly("rtmp://127.0.0.1.nip.io/app");
    mockLookup.mockResolvedValue([{ address: "fd00::1", family: 6 }]);
    const uniqueLocal = await assertRtmpHostResolvesPublicly("rtmp://stream.example.com/app");

    expect(loopback).toMatchObject({ ok: false });
    expect(uniqueLocal).toMatchObject({ ok: false });
  });

  it("refuses a name that does not resolve", async () => {
    mockLookup.mockRejectedValue(resolverError("ENOTFOUND"));
    const { assertRtmpHostResolvesPublicly } = await setupModule();

    const result = await assertRtmpHostResolvesPublicly("rtmp://no-such-host.invalid/app");

    expect(result).toMatchObject({ ok: false, error: { code: "VALIDATION_ERROR" } });
    expect(mockLogger.warn).toHaveBeenCalledWith(
      expect.objectContaining({ reason: "unresolvable" }),
      expect.any(String),
    );
  });

  it("refuses a name when the resolver fails or answers with nothing", async () => {
    const { assertRtmpHostResolvesPublicly } = await setupModule();

    mockLookup.mockRejectedValue(resolverError("ESERVFAIL"));
    const failed = await assertRtmpHostResolvesPublicly("rtmp://stream.example.com/app");
    mockLookup.mockResolvedValue([]);
    const empty = await assertRtmpHostResolvesPublicly("rtmp://stream.example.com/app");

    expect(failed).toMatchObject({ ok: false });
    expect(empty).toMatchObject({ ok: false });
    expect(mockLogger.warn).toHaveBeenCalledWith(
      expect.objectContaining({ reason: "lookup_failed", code: "ESERVFAIL" }),
      expect.any(String),
    );
  });

  it("refuses a malformed URL without a lookup", async () => {
    const { assertRtmpHostResolvesPublicly } = await setupModule();

    const result = await assertRtmpHostResolvesPublicly("not a url");

    expect(result).toMatchObject({ ok: false });
    expect(mockLookup).not.toHaveBeenCalled();
  });

  it("classifies a literal address without a lookup", async () => {
    const { assertRtmpHostResolvesPublicly } = await setupModule();

    const publicV4 = await assertRtmpHostResolvesPublicly("rtmp://93.184.216.34:1935/live");
    const publicV6 = await assertRtmpHostResolvesPublicly("rtmp://[2606:4700:4700::1111]/live");
    const mappedLoopback = await assertRtmpHostResolvesPublicly("rtmp://[::ffff:7f00:1]/app");

    expect(publicV4).toEqual({ ok: true, value: undefined });
    expect(publicV6).toEqual({ ok: true, value: undefined });
    expect(mappedLoopback).toMatchObject({ ok: false });
    expect(mockLookup).not.toHaveBeenCalled();
  });

  it("answers every refusal with one 400 message, so the response is not an oracle", async () => {
    const { assertRtmpHostResolvesPublicly } = await setupModule();
    const url = "rtmp://stream.example.com/app";

    mockLookup.mockResolvedValue([{ address: "10.0.0.5", family: 4 }]);
    const nonPublic = await assertRtmpHostResolvesPublicly(url);
    mockLookup.mockRejectedValue(resolverError("ENOTFOUND"));
    const unresolvable = await assertRtmpHostResolvesPublicly(url);

    vi.useFakeTimers();
    mockLookup.mockReturnValue(new Promise(() => {}));
    const pending = assertRtmpHostResolvesPublicly(url);
    await vi.advanceTimersByTimeAsync(5_000);
    const timedOut = await pending;

    for (const result of [nonPublic, unresolvable, timedOut]) {
      expect(result).toEqual({ ok: false, error: expect.objectContaining({ statusCode: 400, message: REFUSAL_MESSAGE }) });
    }
    expect(mockLogger.warn).toHaveBeenLastCalledWith(
      expect.objectContaining({ reason: "lookup_timeout" }),
      expect.any(String),
    );
  });

  it("keeps waiting on the resolver until its deadline", async () => {
    const { assertRtmpHostResolvesPublicly } = await setupModule();
    vi.useFakeTimers();
    mockLookup.mockReturnValue(new Promise(() => {}));
    const stillPending = Symbol("still pending");

    const pending = assertRtmpHostResolvesPublicly("rtmp://stream.example.com/app");
    await vi.advanceTimersByTimeAsync(4_999);
    const beforeDeadline = await Promise.race([pending, Promise.resolve(stillPending)]);
    await vi.advanceTimersByTimeAsync(1);

    expect(beforeDeadline).toBe(stillPending);
    expect(await pending).toMatchObject({ ok: false });
  });
});
