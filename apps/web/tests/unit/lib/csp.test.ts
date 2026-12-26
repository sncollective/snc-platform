import { describe, expect, it } from "vitest";

import { buildContentSecurityPolicy } from "../../../src/lib/csp.js";

const NONCE = "123e4567-e89b-42d3-a456-426614174000";

const policy = (overrides: Partial<Parameters<typeof buildContentSecurityPolicy>[0]> = {}): string =>
  buildContentSecurityPolicy({
    nonce: NONCE,
    siteUrl: "https://s-nc.org",
    imgProxyUrl: undefined,
    mediaUrl: undefined,
    ...overrides,
  });

describe("production Content-Security-Policy", () => {
  it("uses the request nonce for scripts and denies plugins, embedding and foreign forms", () => {
    const value = policy();

    expect(value).toContain("default-src 'self'");
    expect(value).toContain(`script-src 'self' 'nonce-${NONCE}' https://js.stripe.com`);
    expect(value).toContain("object-src 'none'");
    expect(value).toContain("base-uri 'self'");
    expect(value).toContain("frame-ancestors 'none'");
    expect(value).toContain("form-action 'self'");
    expect(value).toContain("frame-src https://js.stripe.com https://hooks.stripe.com https://checkout.stripe.com");
    expect(value).not.toContain("script-src 'self' 'unsafe-inline'");
  });

  it("admits only configured image and media origins besides first-party and local object URLs", () => {
    const value = policy({
      imgProxyUrl: "https://images.s-nc.org/unsafe/path",
      mediaUrl: "https://stream.s-nc.tv/live/channel.m3u8",
    });

    expect(value).toContain("img-src 'self' data: blob: https://images.s-nc.org");
    expect(value).toContain("media-src 'self' blob: https://stream.s-nc.tv");
    expect(value).not.toContain("https://images.s-nc.org/unsafe/path");
    expect(value).not.toContain("https://stream.s-nc.tv/live/channel.m3u8");
  });

  it("keeps first-party websocket access and ignores malformed or non-HTTP configured origins", () => {
    const value = policy({ imgProxyUrl: "javascript:alert(1)", mediaUrl: "not a URL" });

    expect(value).toContain("wss://s-nc.org");
    expect(value).toContain("wss://s-nc.tv");
    expect(value).toContain("img-src 'self' data: blob:;");
    expect(value).toContain("media-src 'self' blob:;");
    expect(value).not.toContain("javascript:");
  });
});
