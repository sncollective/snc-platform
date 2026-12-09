import { describe, expect, it, vi } from "vitest";

const { mockWarn } = vi.hoisted(() => ({ mockWarn: vi.fn() }));

vi.mock("../../src/config.js", () => ({
  config: {
    IMGPROXY_URL: "https://images.example.test",
    IMGPROXY_KEY: undefined,
    IMGPROXY_SALT: undefined,
    S3_BUCKET: "snc-media",
  },
}));

vi.mock("../../src/logging/logger.js", () => ({
  rootLogger: { warn: mockWarn },
}));

describe("imgproxy without signing values outside production", () => {
  it("marks generated URLs as unsafe and emits an explicit startup warning", async () => {
    const { buildImgproxyUrl } = await import("../../src/lib/imgproxy.js");
    const { logStartupWarnings } = await import("../../src/lib/startup-warnings.js");

    logStartupWarnings();

    expect(buildImgproxyUrl("content/example.jpg", 640)).toContain("/unsafe/");

    expect(mockWarn).toHaveBeenCalledWith(
      { event: "imgproxy_signing_disabled" },
      expect.stringContaining("unsigned"),
    );
  });
});
