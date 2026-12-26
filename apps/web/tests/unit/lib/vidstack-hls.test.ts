import { describe, expect, it } from "vitest";
import type { HLSProvider } from "@vidstack/react";

import { configureFirstPartyHls } from "../../../src/lib/vidstack-hls.js";

describe("first-party Vidstack HLS loading", () => {
  it("replaces the HLS provider's CDN loader with a bundled dynamic import", async () => {
    const provider = {
      library: "https://cdn.jsdelivr.net/npm/hls.js/dist/hls.min.js",
    } as unknown as HLSProvider;
    const isHlsProvider = (candidate: unknown): candidate is HLSProvider => candidate === provider;

    configureFirstPartyHls(provider, isHlsProvider);

    expect(provider.library).toEqual(expect.any(Function));
    const loadLibrary = provider.library as () => Promise<{ default: unknown }>;
    const hlsModule = await loadLibrary();
    expect(hlsModule.default).toEqual(expect.any(Function));
  });

  it("leaves non-HLS and cleared providers untouched", () => {
    const provider = { library: "existing-library" };
    const isHlsProvider = (_candidate: unknown): _candidate is HLSProvider => false;

    configureFirstPartyHls(provider, isHlsProvider);
    configureFirstPartyHls(null, isHlsProvider);

    expect(provider.library).toBe("existing-library");
  });
});
