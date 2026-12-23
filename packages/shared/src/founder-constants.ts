// ── Public Constants ──

/**
 * Pay-what-you-want floor: `$1.00`. A standard US Stripe card fee is `2.9% + $0.30`, so the
 * presets nudge well above the fixed fee while honouring the operator's `$1.00` minimum.
 */
export const FOUNDER_MIN_AMOUNT_CENTS = 100;
/** Pay-what-you-want ceiling: `$100,000.00`. */
export const FOUNDER_MAX_AMOUNT_CENTS = 10_000_000;
/** Suggested monthly amounts: `$5`, `$10`, `$25`. */
export const FOUNDER_MONTHLY_PRESETS_CENTS = [500, 1000, 2500] as const;
/** Suggested one-time amounts: `$10`, `$25`, `$50`. */
export const FOUNDER_ONE_TIME_PRESETS_CENTS = [1000, 2500, 5000] as const;
export const FOUNDER_CADENCES = ["monthly", "one_time"] as const;
export const FOUNDER_CONTRIBUTION_STATUSES = [
  "completed",
  "active",
  "past_due",
  "canceled",
] as const;
export const FOUNDER_PREFERENCE_OTHER_MAX_LENGTH = 280;

/**
 * The one canonical, migration-seeded platform plan that monthly Founder subscriptions are
 * recorded against. It is inactive, so it never appears on a public join page or plan list;
 * its per-supporter price lives in `user_subscriptions.custom_price_cents`.
 */
export const FOUNDER_PLAN_ID = "plan_founder_monthly";

/**
 * The content/services preference a Founder picks at checkout and edits in Settings. Keys and
 * labels are plain strings with no database enum, so options can be edited in place without a
 * migration. Swapping a key leaves earlier stored picks readable: the read path reports them
 * with `isListed: false` rather than failing. `other` must stay last and keep its key — it is
 * the free-text option the picker pairs with `otherText`.
 */
export const FOUNDER_PREFERENCE_OPTIONS = [
  {
    key: "first_party_content",
    label: "First Party Content",
    description: "Interviews, behind-the-scenes, gear reviews, tutorials, etc.",
  },
  {
    key: "artists_repertoire",
    label: "Artists & Repertoire",
    description: "Label projects like Animal Future and their debut album Survived By.",
  },
  {
    key: "creator_services",
    label: "Creator & professional services",
    description: "Photography, videography, press, booking.",
  },
  {
    key: "events_live_shows",
    label: "Events and live shows",
    description: "",
  },
  {
    key: "platform_community",
    label: "Platform & Community",
    description: "Comments, forums, chat.",
  },
  {
    key: "other",
    label: "Other",
    description: "Tell us what you would like to see.",
  },
] as const;

// ── Private Helpers ──

/**
 * The option keys as a tuple typed from the options. A typed map keeps the literal union — a
 * plain `.map()` widens to `string[]`, which would turn the write schema's enum into
 * `z.string()`. The cast is sound because `map` preserves tuple order and arity.
 */
const keysOf = <const T extends readonly { key: string }[]>(
  options: T,
): { readonly [K in keyof T]: T[K]["key"] } =>
  options.map((option) => option.key) as { readonly [K in keyof T]: T[K]["key"] };

// ── Public Constants (derived) ──

/** Tuple of option keys derived from `FOUNDER_PREFERENCE_OPTIONS`; the write schema's enum. */
export const FOUNDER_PREFERENCE_KEYS = keysOf(FOUNDER_PREFERENCE_OPTIONS);

// ── Public Types ──

export type FounderCadence = (typeof FOUNDER_CADENCES)[number];
export type FounderContributionStatus = (typeof FOUNDER_CONTRIBUTION_STATUSES)[number];
export type FounderPreferenceKey = (typeof FOUNDER_PREFERENCE_KEYS)[number];
