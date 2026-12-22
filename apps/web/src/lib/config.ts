import { parseLaunchMode } from "@snc/shared/features";
import type { FeatureFlag, FeatureFlags, LaunchMode } from "@snc/shared/features";

// ── Helpers ──

/** Parse a single env value: absent/empty → true (dev default), otherwise "true"/"false". */
const parseFlag = (raw: string | undefined): boolean =>
  raw === undefined || raw === "" ? true : raw === "true";

// ── Public API ──

export const DEMO_MODE: boolean = import.meta.env.VITE_DEMO_MODE === "true";

// ── Launch Mode ──

/**
 * Which public surface this build serves, resolved once from `VITE_LAUNCH_MODE`.
 *
 * Absent or empty is `"full"`, so local development and Demo need no setting. `"minimal"`
 * pares the public surface down to the launch footprint. Any other value throws here, at
 * module load, so a mistyped mode stops the build instead of quietly serving the full
 * platform from a host that was meant to serve the minimal surface.
 */
export const LAUNCH_MODE: LaunchMode = parseLaunchMode(import.meta.env.VITE_LAUNCH_MODE);

/** Whether this build serves the minimal launch surface rather than the full platform. */
export const isMinimalLaunchMode = (): boolean => LAUNCH_MODE === "minimal";

/**
 * Resolved feature flags — absent env vars default to ON (dev behavior).
 * Each key is read via a static `import.meta.env.VITE_FEATURE_*` access
 * so Vite can replace them at build time.
 */
export const features: FeatureFlags = {
  subscription: parseFlag(import.meta.env.VITE_FEATURE_SUBSCRIPTION),
  merch: parseFlag(import.meta.env.VITE_FEATURE_MERCH),
  booking: parseFlag(import.meta.env.VITE_FEATURE_BOOKING),
  emissions: parseFlag(import.meta.env.VITE_FEATURE_EMISSIONS),
  federation: parseFlag(import.meta.env.VITE_FEATURE_FEDERATION),
};

/** Check whether a single feature flag is enabled. */
export const isFeatureEnabled = (flag: FeatureFlag): boolean => features[flag];

// ── Social Providers ──

/** Resolved social login provider flags — absent env vars default to OFF. */
export const socialProviders = {
  google: import.meta.env.VITE_SOCIAL_GOOGLE === "true",
  apple: import.meta.env.VITE_SOCIAL_APPLE === "true",
  twitch: import.meta.env.VITE_SOCIAL_TWITCH === "true",
  mastodon: import.meta.env.VITE_SOCIAL_MASTODON === "true",
} as const;

export type SocialProvider = keyof typeof socialProviders;
