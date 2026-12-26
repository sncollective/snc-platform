import type { HLSProvider } from "@vidstack/react";

type HlsProviderGuard = (provider: unknown) => provider is HLSProvider;

/**
 * Replace Vidstack's CDN-backed HLS loader with a bundled dynamic import before provider setup.
 * Other providers retain their existing configuration; the caller supplies Vidstack's HLS guard
 * so this module has no runtime dependency on browser-only player initialization.
 */
export function configureFirstPartyHls(provider: unknown, isHlsProvider: HlsProviderGuard): void {
  if (!isHlsProvider(provider)) return;
  provider.library = () => import("hls.js");
}
