import { describe, it, expect } from "vitest";

import {
  RTMP_URL_REGEX,
  isAllowedSimulcastRtmpUrl,
  isPublicIpAddress,
  isSimulcastPlatform,
  CreateSimulcastDestinationSchema,
  UpdateSimulcastDestinationSchema,
} from "../src/index.js";

// ── RTMP_URL_REGEX ──

describe("RTMP_URL_REGEX", () => {
  it("accepts rtmp:// URL with a host", () => {
    expect(RTMP_URL_REGEX.test("rtmp://live.twitch.tv/app")).toBe(true);
  });

  it("accepts rtmps:// URL with a host", () => {
    expect(RTMP_URL_REGEX.test("rtmps://live.twitch.tv/app")).toBe(true);
  });

  it("rejects https:// URL", () => {
    expect(RTMP_URL_REGEX.test("https://example.com")).toBe(false);
  });

  it("rejects rtmp:// with nothing after the scheme", () => {
    expect(RTMP_URL_REGEX.test("rtmp://")).toBe(false);
  });

  it("rejects empty string", () => {
    expect(RTMP_URL_REGEX.test("")).toBe(false);
  });
});

// ── CreateSimulcastDestinationSchema.rtmpUrl ──

const VALID_CREATE = {
  platform: "twitch" as const,
  label: "My Twitch",
  rtmpUrl: "rtmp://live.twitch.tv/app",
  streamKey: "sk_abc123",
};

describe("CreateSimulcastDestinationSchema rtmpUrl", () => {
  it("accepts rtmp:// URL", () => {
    const result = CreateSimulcastDestinationSchema.parse(VALID_CREATE);
    expect(result.rtmpUrl).toBe("rtmp://live.twitch.tv/app");
  });

  it("accepts rtmps:// URL", () => {
    const result = CreateSimulcastDestinationSchema.parse({
      ...VALID_CREATE,
      rtmpUrl: "rtmps://live.twitch.tv/app",
    });
    expect(result.rtmpUrl).toBe("rtmps://live.twitch.tv/app");
  });

  it("rejects https:// URL with validation error", () => {
    expect(() =>
      CreateSimulcastDestinationSchema.parse({
        ...VALID_CREATE,
        rtmpUrl: "https://example.com",
      }),
    ).toThrow();
  });

  it("rejects empty string", () => {
    expect(() =>
      CreateSimulcastDestinationSchema.parse({ ...VALID_CREATE, rtmpUrl: "" }),
    ).toThrow();
  });

  it("rejects ftp:// URL", () => {
    expect(() =>
      CreateSimulcastDestinationSchema.parse({
        ...VALID_CREATE,
        rtmpUrl: "ftp://files.example.com/stream",
      }),
    ).toThrow();
  });

  it("accepts custom public RTMP destinations on allowed ports", () => {
    const result = CreateSimulcastDestinationSchema.parse({
      ...VALID_CREATE,
      platform: "custom",
      rtmpUrl: "rtmp://stream.example.com:1935/live",
    });
    expect(result.rtmpUrl).toBe("rtmp://stream.example.com:1935/live");
  });

  it("rejects private, link-local, localhost, and internal-name destinations", () => {
    for (const rtmpUrl of [
      "rtmp://10.0.0.5/app",
      "rtmp://172.20.0.5/app",
      "rtmp://192.168.1.10/app",
      "rtmp://127.0.0.1/app",
      "rtmp://169.254.169.254/latest",
      "rtmp://[::1]/app",
      "rtmp://[fd00::1]/app",
      "rtmp://localhost/app",
      "rtmp://snc-postgres/app",
    ]) {
      expect(() =>
        CreateSimulcastDestinationSchema.parse({ ...VALID_CREATE, platform: "custom", rtmpUrl }),
      ).toThrow();
    }
  });

  it("rejects custom destinations on non-RTMP ports", () => {
    expect(() =>
      CreateSimulcastDestinationSchema.parse({
        ...VALID_CREATE,
        platform: "custom",
        rtmpUrl: "rtmp://stream.example.com:5432/live",
      }),
    ).toThrow();
  });

  it("rejects built-in platform URLs outside their approved domains", () => {
    expect(() =>
      CreateSimulcastDestinationSchema.parse({
        ...VALID_CREATE,
        platform: "twitch",
        rtmpUrl: "rtmp://stream.example.com/live",
      }),
    ).toThrow();
  });
});

// ── isAllowedSimulcastRtmpUrl ──

describe("isAllowedSimulcastRtmpUrl", () => {
  it("allows Twitch and YouTube ingest domains for built-in platforms", () => {
    expect(isAllowedSimulcastRtmpUrl("rtmp://live.twitch.tv/app", "twitch")).toBe(true);
    expect(isAllowedSimulcastRtmpUrl("rtmp://a.rtmp.youtube.com/live2", "youtube")).toBe(true);
  });

  it("rejects built-in platform domain mismatches", () => {
    expect(isAllowedSimulcastRtmpUrl("rtmp://a.rtmp.youtube.com/live2", "twitch")).toBe(false);
  });

  // Address parsers disagree about spelling: `127.1`, `0x7f.1` and `0177.0.0.1` all
  // reach loopback once resolved, so each form is refused, not only the dotted quad.
  it("rejects every spelling of a loopback address", () => {
    for (const host of [
      "127.0.0.1",
      "127.0.0.1.",
      "127.1",
      "0x7f.1",
      "0x7f.0.0.1",
      "0177.1",
      "0177.0.0.1",
      "127.0.0.001",
      "[::1]",
      "[0:0:0:0:0:0:0:1]",
      "[::127.0.0.1]",
      "[::7f00:1]",
      "[::ffff:127.0.0.1]",
      "[::ffff:7f00:1]",
    ]) {
      expect(isAllowedSimulcastRtmpUrl(`rtmp://${host}/app`, "custom"), host).toBe(false);
    }
  });

  it("rejects private, link-local, shared and translated address blocks", () => {
    for (const host of [
      "10.0.0.5",
      "172.31.255.255",
      "192.168.1.10",
      "169.254.169.254",
      "100.64.0.1",
      "100.127.255.255",
      "[fd00::1]",
      "[fe80::1]",
      "[64:ff9b::7f00:1]",
    ]) {
      expect(isAllowedSimulcastRtmpUrl(`rtmp://${host}/app`, "custom"), host).toBe(false);
    }
  });

  it("rejects addresses the public internet does not route to a host", () => {
    for (const host of [
      "0.0.0.0",
      "192.0.2.1",
      "198.18.0.1",
      "224.0.0.1",
      "255.255.255.255",
      "[2001:db8::1]",
      "[2002:7f00:1::]",
      "[ff02::1]",
    ]) {
      expect(isAllowedSimulcastRtmpUrl(`rtmp://${host}/app`, "custom"), host).toBe(false);
    }
  });

  it("accepts a public address written as a canonical literal", () => {
    expect(isAllowedSimulcastRtmpUrl("rtmp://93.184.216.34:1935/live", "custom")).toBe(true);
    expect(isAllowedSimulcastRtmpUrl("rtmp://[2606:4700:4700::1111]/live", "custom")).toBe(true);
  });

  it("reads a host that ends in a number as an address, never as a name", () => {
    expect(isAllowedSimulcastRtmpUrl("rtmp://live.1/app", "custom")).toBe(false);
    expect(isAllowedSimulcastRtmpUrl("rtmp://live.0x1/app", "custom")).toBe(false);
  });
});

// ── isPublicIpAddress ──

/** First and last address of each non-public IPv4 block, and the address just outside it on both sides. */
const NON_PUBLIC_IPV4 = [
  "0.0.0.0", "0.255.255.255",
  "10.0.0.0", "10.255.255.255",
  "100.64.0.0", "100.127.255.255",
  "127.0.0.0", "127.255.255.255",
  "169.254.0.0", "169.254.255.255",
  "172.16.0.0", "172.31.255.255",
  "192.0.0.0", "192.0.0.255",
  "192.0.2.0", "192.0.2.255",
  "192.88.99.0", "192.88.99.255",
  "192.168.0.0", "192.168.255.255",
  "198.18.0.0", "198.19.255.255",
  "198.51.100.0", "198.51.100.255",
  "203.0.113.0", "203.0.113.255",
  "224.0.0.0", "239.255.255.255",
  "240.0.0.0", "255.255.255.255",
];

/** The address immediately below and above each block above. */
const PUBLIC_IPV4 = [
  "1.0.0.0",
  "9.255.255.255", "11.0.0.0",
  "100.63.255.255", "100.128.0.0",
  "126.255.255.255", "128.0.0.0",
  "169.253.255.255", "169.255.0.0",
  "172.15.255.255", "172.32.0.0",
  "192.0.1.0",
  "192.0.1.255", "192.0.3.0",
  "192.88.98.255", "192.88.100.0",
  "192.167.255.255", "192.169.0.0",
  "198.17.255.255", "198.20.0.0",
  "198.51.99.255", "198.51.101.0",
  "203.0.112.255", "203.0.114.0",
  "223.255.255.255",
];

describe("isPublicIpAddress", () => {
  it("refuses every address inside the non-public IPv4 blocks", () => {
    for (const address of NON_PUBLIC_IPV4) {
      expect(isPublicIpAddress(address), address).toBe(false);
    }
  });

  it("passes the addresses just outside those blocks", () => {
    for (const address of PUBLIC_IPV4) {
      expect(isPublicIpAddress(address), address).toBe(true);
    }
    expect(isPublicIpAddress("93.184.216.34")).toBe(true);
  });

  it("passes ordinary global-unicast IPv6 addresses", () => {
    for (const address of [
      "2001:200::1",
      "2001:4860:4860::8888",
      "2400:cb00::1",
      "2620:4f:8000::1",
      "2a00:1450:4001:81b::200e",
      "3fff:1000::1",
    ]) {
      expect(isPublicIpAddress(address), address).toBe(true);
    }
  });

  it("refuses IPv6 addresses that are not ordinary global unicast", () => {
    for (const address of [
      "::",
      "::1",
      "::ffff:5db8:d822",
      "::5db8:d822",
      "64:ff9b::808:808",
      "64:ff9b:1::1",
      "100::1",
      "1fff::1",
      "2001::1",
      "2001:1::1",
      "2001:1ff::1",
      "2001:2::1",
      "2001:db8::1",
      "2001:db8:ffff::1",
      "2002::1",
      "2002:7f00:1::",
      "3fff::1",
      "3fff:fff::1",
      "4000::1",
      "5f00::1",
      "fc00::1",
      "fdff::1",
      "fe80::1",
      "febf::1",
      "fec0::1",
      "ff02::1",
    ]) {
      expect(isPublicIpAddress(address), address).toBe(false);
    }
  });

  it("reads every spelling of one address alike", () => {
    expect(isPublicIpAddress("2606:4700:4700:0:0:0:0:1111")).toBe(true);
    expect(isPublicIpAddress("0:0:0:0:0:0:0:1")).toBe(false);
    expect(isPublicIpAddress("0:0:0:0:0:ffff:7f00:1")).toBe(false);
    expect(isPublicIpAddress("::FFFF:127.0.0.1")).toBe(false);
    expect(isPublicIpAddress("::ffff:93.184.216.34")).toBe(false);
  });

  it("refuses names, malformed addresses and non-canonical spellings", () => {
    for (const address of [
      "",
      "localhost",
      "stream.example.com",
      "127.1",
      "0177.0.0.1",
      "01.2.3.4",
      "1.2.3",
      "1.2.3.4.5",
      "256.1.1.1",
      "93.184.216.34.",
      "93.184.216.34:80",
      "[::1]",
      "::1%lo",
      "fe80::1%eth0",
      ":::",
      "1::2::3",
      "12345::1",
      "g::1",
      "1:2:3:4:5:6:7",
      "1:2:3:4:5:6:7:8:9",
      "1:2:3:4:5:6:7:8::",
      "1:2:3:4:5:6:7:1.2.3.4",
      "::1.2.3.4.5",
    ]) {
      expect(isPublicIpAddress(address), address).toBe(false);
    }
  });
});

describe("isSimulcastPlatform", () => {
  it("narrows a value to a registered platform", () => {
    expect(isSimulcastPlatform("twitch")).toBe(true);
    expect(isSimulcastPlatform("custom")).toBe(true);
    expect(isSimulcastPlatform("facebook")).toBe(false);
    expect(isSimulcastPlatform(undefined)).toBe(false);
  });
});

// ── UpdateSimulcastDestinationSchema.rtmpUrl ──

describe("UpdateSimulcastDestinationSchema rtmpUrl", () => {
  it("accepts rtmp:// when provided", () => {
    const result = UpdateSimulcastDestinationSchema.parse({
      rtmpUrl: "rtmp://a.rtmp.youtube.com/live2",
    });
    expect(result.rtmpUrl).toBe("rtmp://a.rtmp.youtube.com/live2");
  });

  it("accepts rtmps:// when provided", () => {
    const result = UpdateSimulcastDestinationSchema.parse({
      rtmpUrl: "rtmps://live.twitch.tv/app",
    });
    expect(result.rtmpUrl).toBe("rtmps://live.twitch.tv/app");
  });

  it("accepts omitted rtmpUrl (field is optional)", () => {
    const result = UpdateSimulcastDestinationSchema.parse({ isActive: true });
    expect(result.rtmpUrl).toBeUndefined();
  });

  it("rejects https:// URL on update", () => {
    expect(() =>
      UpdateSimulcastDestinationSchema.parse({ rtmpUrl: "https://example.com" }),
    ).toThrow();
  });

  it("rejects private/internal RTMP destinations on update", () => {
    expect(() =>
      UpdateSimulcastDestinationSchema.parse({
        rtmpUrl: "rtmp://10.0.0.5/app",
      }),
    ).toThrow();
  });

  it("rejects built-in platform updates outside the approved ingest domain", () => {
    expect(() =>
      UpdateSimulcastDestinationSchema.parse({
        platform: "twitch",
        rtmpUrl: "rtmp://a.rtmp.youtube.com/live2",
      }),
    ).toThrow();
  });
});
