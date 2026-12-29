import { describe, expect, it } from "vitest";

import { buildContentSecurityPolicy } from "../../../src/lib/csp.js";

const NONCE = "123e4567-e89b-42d3-a456-426614174000";

const policy = (overrides: Partial<Parameters<typeof buildContentSecurityPolicy>[0]> = {}): string =>
  buildContentSecurityPolicy({
    nonce: NONCE,
    siteUrl: "https://s-nc.org",
    imgProxyUrl: undefined,
    mediaUrl: undefined,
    storageUrl: undefined,
    shopifyStoreDomain: undefined,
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

  it("admits configured image, HLS fetch/playback and direct-upload origins without their paths", () => {
    const value = policy({
      imgProxyUrl: "https://images.s-nc.org/unsafe/path",
      mediaUrl: "https://stream.s-nc.tv/live/channel.m3u8",
      storageUrl: "https://storage.s-nc.org/presigned/upload",
    });

    expect(value).toContain("img-src 'self' data: blob: https://images.s-nc.org");
    expect(value).toContain("media-src 'self' blob: https://stream.s-nc.tv");
    // hls.js uses fetch/XHR for playlists and segments; presigned uploads use PUT XHR to S3.
    expect(value).toContain(
      "connect-src 'self' wss://s-nc.org wss://s-nc.tv https://stream.s-nc.tv https://storage.s-nc.org https://api.stripe.com https://hooks.stripe.com",
    );
    expect(value).not.toContain("https://images.s-nc.org/unsafe/path");
    expect(value).not.toContain("https://stream.s-nc.tv/live/channel.m3u8");
    expect(value).not.toContain("https://storage.s-nc.org/presigned/upload");
  });

  it("admits the isolated raw-media origin for images, playback and media fetches", () => {
    const value = policy({ mediaOriginUrl: "https://storage.s-nc.org/bucket/ignored" });

    expect(value).toContain("img-src 'self' data: blob: https://storage.s-nc.org");
    expect(value).toContain("media-src 'self' blob: https://storage.s-nc.org");
    expect(value).toContain("https://storage.s-nc.org https://api.stripe.com");
    expect(value).not.toContain("https://storage.s-nc.org/bucket/ignored");
  });

  it("admits Shopify product images only when a merch store is configured", () => {
    expect(policy()).not.toContain("https://cdn.shopify.com");
    expect(policy({ shopifyStoreDomain: "store.myshopify.com" })).toContain(
      "img-src 'self' data: blob: https://cdn.shopify.com",
    );
  });

  it("matches websocket security to each configured site's HTTP scheme", () => {
    const value = policy({ siteUrl: "http://localhost:3000" });

    expect(value).toContain("ws://localhost:3000");
    expect(value).not.toContain("wss://localhost:3000");
    expect(value).toContain("wss://s-nc.org");
    expect(value).not.toContain("ws://s-nc.org");
  });

  it("keeps first-party websocket access and ignores malformed or non-HTTP configured origins", () => {
    const value = policy({
      imgProxyUrl: "javascript:alert(1)",
      mediaUrl: "not a URL",
      storageUrl: "file:///tmp/upload",
    });

    expect(value).toContain("wss://s-nc.org");
    expect(value).toContain("wss://s-nc.tv");
    expect(value).toContain("img-src 'self' data: blob:;");
    expect(value).toContain("media-src 'self' blob:;");
    expect(value).not.toContain("javascript:");
    expect(value).not.toContain("file:");
  });
});
