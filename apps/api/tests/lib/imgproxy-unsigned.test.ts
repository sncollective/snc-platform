import { beforeEach, describe, expect, it, vi } from "vitest";

const KEY = "11".repeat(32);
const SALT = "22".repeat(32);

/** Mutable config: imgproxy.ts reads it when it loads, so each case sets it first. */
const { mockWarn, imgproxyConfig } = vi.hoisted(() => ({
  mockWarn: vi.fn(),
  imgproxyConfig: {
    IMGPROXY_URL: undefined as string | undefined,
    IMGPROXY_KEY: undefined as string | undefined,
    IMGPROXY_SALT: undefined as string | undefined,
    S3_BUCKET: "snc-media",
  },
}));

vi.mock("../../src/config.js", () => ({ config: imgproxyConfig }));

vi.mock("../../src/logging/logger.js", () => ({
  rootLogger: { warn: mockWarn },
}));

type Signing = Partial<Pick<typeof imgproxyConfig, "IMGPROXY_KEY" | "IMGPROXY_SALT">>;

/** Load imgproxy.ts afresh so its startup warning is judged for the given signing values. */
const loadImgproxy = async (signing: Signing) => {
  vi.resetModules();
  mockWarn.mockReset();
  imgproxyConfig.IMGPROXY_KEY = signing.IMGPROXY_KEY;
  imgproxyConfig.IMGPROXY_SALT = signing.IMGPROXY_SALT;
  return import("../../src/lib/imgproxy.js");
};

beforeEach(() => {
  imgproxyConfig.IMGPROXY_URL = "https://images.example.test";
});

/** Configurations that leave signing off while the proxy is enabled. */
const UNSIGNED_CASES: readonly [string, Signing][] = [
  ["neither signing value", {}],
  ["only IMGPROXY_KEY", { IMGPROXY_KEY: KEY }],
  ["only IMGPROXY_SALT", { IMGPROXY_SALT: SALT }],
];

describe("imgproxy signing at startup", () => {
  it.each(UNSIGNED_CASES)("warns once and leaves URLs unsigned with %s", async (_case, signing) => {
    const { buildImgproxyUrl } = await loadImgproxy(signing);

    expect(mockWarn).toHaveBeenCalledTimes(1);
    expect(mockWarn).toHaveBeenCalledWith(
      { event: "imgproxy_signing_disabled" },
      expect.stringContaining("unsigned"),
    );

    const url = buildImgproxyUrl("content/example.jpg", 640);
    expect(url).toContain("/unsafe/");
    // Startup is the only trigger: generating an unsigned URL does not warn again.
    expect(mockWarn).toHaveBeenCalledTimes(1);
  });

  it("stays quiet and signs URLs when both signing values are set", async () => {
    const { buildImgproxyUrl } = await loadImgproxy({ IMGPROXY_KEY: KEY, IMGPROXY_SALT: SALT });

    const url = buildImgproxyUrl("content/example.jpg", 640);
    expect(url).not.toContain("/unsafe/");
    expect(mockWarn).not.toHaveBeenCalled();
  });

  it("stays quiet when the proxy is disabled", async () => {
    imgproxyConfig.IMGPROXY_URL = undefined;

    await loadImgproxy({});

    expect(mockWarn).not.toHaveBeenCalled();
  });
});
