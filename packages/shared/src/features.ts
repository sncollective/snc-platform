// ── Public Types ──

export const FEATURE_FLAGS = [
  "subscription",
  "merch",
  "booking",
  "emissions",
  "federation",
] as const;

/** A toggleable platform capability (subscription, merch, booking, etc.). */
export type FeatureFlag = (typeof FEATURE_FLAGS)[number];

/** Complete set of feature flags with their enabled/disabled state. */
export type FeatureFlags = Readonly<Record<FeatureFlag, boolean>>;

// ── Launch Mode ──

/**
 * The public surfaces the web app can be built for: the full platform, or the minimal launch
 * footprint (`/`, the studio intake form and the mailing list).
 */
export const LAUNCH_MODES = ["full", "minimal"] as const;

/** Which public surface the web app renders. */
export type LaunchMode = (typeof LAUNCH_MODES)[number];

/**
 * Resolve the `VITE_LAUNCH_MODE` build value into a `LaunchMode`, failing closed.
 *
 * An absent or empty value is `"full"`, so local development and Demo need no setting.
 * `"full"` and `"minimal"` pass through. Any other value throws at build start instead of
 * falling back: a typo such as `"Minimal"` must stop the build rather than quietly publish the
 * full platform on a host that was meant to serve the minimal surface.
 *
 * @throws {Error} When `raw` is set to anything other than `"full"` or `"minimal"`.
 */
export const parseLaunchMode = (raw: string | undefined): LaunchMode => {
  if (raw === undefined || raw === "") return "full";
  if (raw === "full" || raw === "minimal") return raw;
  throw new Error(
    `VITE_LAUNCH_MODE must be one of ${LAUNCH_MODES.join(", ")}; received ${JSON.stringify(raw)}`,
  );
};

// ── Presets ──

/** Preset with every feature enabled — used in development and testing. */
export const ALL_FEATURES_ON: FeatureFlags = {
  subscription: true,
  merch: true,
  booking: true,
  emissions: true,
  federation: true,
};

// ── Labels ──

/** Human-readable name and description for a feature flag. */
export interface FeatureLabelInfo {
  readonly name: string;
  readonly description: string;
}

/** Display labels and descriptions for each feature flag, used in the admin UI. */
export const FEATURE_LABELS: Record<FeatureFlag, FeatureLabelInfo> = {
  subscription: {
    name: "Subscriptions",
    description: "Platform and creator subscription plans.",
  },
  merch: {
    name: "Merch",
    description: "Merchandise from our creators and the collective.",
  },
  booking: {
    name: "Studio",
    description: "Recording, mixing, mastering, audio/podcast production, and live field recording.",
  },
  emissions: {
    name: "Emissions",
    description: "Our carbon footprint commitments and ledger.",
  },
  federation: {
    name: "Federation",
    description: "Discover S/NC creators on the Fediverse via ActivityPub.",
  },
};
