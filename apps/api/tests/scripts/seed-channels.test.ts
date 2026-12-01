import { afterEach, describe, expect, it, vi } from "vitest";

const originalExitCode = process.exitCode;
const mockLogger = { info: vi.fn(), error: vi.fn() };

afterEach(() => {
  process.exitCode = originalExitCode;
  vi.resetModules();
  vi.resetAllMocks();
});

describe("seed-channels", () => {
  it("logs seeding failures and sets a failing exit code", async () => {
    const failure = new Error("database unavailable");
    vi.doMock("dotenv/config", () => ({}));
    vi.doMock("../../src/services/channels.js", () => ({
      ensurePlayout: vi.fn().mockRejectedValue(failure),
      ensureBroadcast: vi.fn(),
      SNC_TV_BROADCAST: { name: "S/NC TV", srsStreamName: "snc-tv" },
    }));
    vi.doMock("../../src/services/chat.js", () => ({ ensureChannelRoom: vi.fn() }));
    vi.doMock("../../src/services/editorial-config.js", () => ({
      ensureBroadcastEditorialConfig: vi.fn(),
    }));
    vi.doMock("../../src/logging/logger.js", () => ({ rootLogger: mockLogger }));

    await import("../../src/scripts/seed-channels.js");

    await vi.waitFor(() => {
      expect(mockLogger.error).toHaveBeenCalledWith(
        { err: failure },
        "Channel seeding failed",
      );
      expect(process.exitCode).toBe(1);
    });
  });
});
