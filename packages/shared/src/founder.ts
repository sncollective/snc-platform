import { z } from "zod";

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
 * PLACEHOLDER CONTENT — operator copy swap.
 *
 * The content/services preference a Founder picks at checkout and edits in Settings. Keys and
 * labels are plain strings with no database enum, so the operator can replace this array
 * in place without a migration. Swapping a key leaves earlier stored picks readable: the
 * read path reports them with `isListed: false` rather than failing. `other` must stay last
 * and keep its key — it is the free-text option the picker pairs with `otherText`.
 */
export const FOUNDER_PREFERENCE_OPTIONS = [
  {
    key: "interviews_bts",
    label: "Interviews and behind-the-scenes content",
    description: "Long-form conversations and the making of the work.",
  },
  {
    key: "live_sessions",
    label: "Live sessions and studio performances",
    description: "Streamed sets, open rehearsals and in-studio sessions.",
  },
  {
    key: "artist_services",
    label: "Artist recording, release, and production services",
    description: "Recording, release and production help for artists.",
  },
  {
    key: "community_events",
    label: "Community events, early access, and merch",
    description: "Gatherings, first dibs on releases, and merchandise.",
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

// ── Public Schemas ──

export const FounderCadenceSchema = z.enum(FOUNDER_CADENCES);
export const FounderContributionStatusSchema = z.enum(FOUNDER_CONTRIBUTION_STATUSES);
export const FounderPreferenceKeySchema = z.enum(FOUNDER_PREFERENCE_KEYS);

/**
 * Write-time preference validation and normalization. `otherText` is trimmed and required
 * (`1..280` characters after trimming) only for the `other` option; every other option
 * normalizes it to `null`, so a stored row never carries text that contradicts its option.
 */
export const FounderPreferenceWriteSchema = z
  .object({
    option: FounderPreferenceKeySchema,
    otherText: z.string().trim().max(FOUNDER_PREFERENCE_OTHER_MAX_LENGTH).nullish(),
  })
  .transform((preference) => ({
    option: preference.option,
    // A missing "other" text becomes the empty string, which the refinement below refuses.
    otherText: preference.option === "other" ? (preference.otherText ?? "") : null,
  }))
  .refine(
    (preference) =>
      preference.option !== "other" ||
      (preference.otherText !== null && preference.otherText.length > 0),
    {
      message: `Describe your preference in 1 to ${FOUNDER_PREFERENCE_OTHER_MAX_LENGTH} characters`,
      path: ["otherText"],
    },
  );

/**
 * Read-time preference shape. `option` is an open string and `isListed` says whether it is
 * still a configured key, so a renamed or removed option never breaks a read. A supporter
 * who never stored a preference is reported as `null`, never as an empty-keyed object.
 */
export const FounderPreferenceReadSchema = z.object({
  option: z.string(),
  otherText: z.string().nullable(),
  isListed: z.boolean(),
});

export const FounderPreferenceOptionSchema = z.object({
  key: z.string(),
  label: z.string(),
  description: z.string(),
});

export const FounderConfigResponseSchema = z.object({
  enabled: z.boolean(),
  minAmountCents: z.number().int().nonnegative(),
  maxAmountCents: z.number().int().positive(),
  monthlyPresetsCents: z.array(z.number().int().nonnegative()),
  oneTimePresetsCents: z.array(z.number().int().nonnegative()),
  preferenceOptions: z.array(FounderPreferenceOptionSchema),
});

export const FounderCheckoutRequestSchema = z.object({
  cadence: FounderCadenceSchema,
  amountCents: z
    .number()
    .int()
    .min(FOUNDER_MIN_AMOUNT_CENTS)
    .max(FOUNDER_MAX_AMOUNT_CENTS),
  preference: FounderPreferenceWriteSchema.nullable().optional(),
});

export const FounderContributionSchema = z.object({
  id: z.string(),
  cadence: FounderCadenceSchema,
  amountCents: z.number().int().nonnegative(),
  currency: z.string(),
  status: FounderContributionStatusSchema,
  stripeCheckoutSessionId: z.string().nullable(),
  createdAt: z.string().datetime(),
});

export const FounderMeResponseSchema = z.object({
  isFounder: z.boolean(),
  founderSince: z.string().datetime().nullable(),
  preference: FounderPreferenceReadSchema.nullable(),
  contributions: z.array(FounderContributionSchema),
  matchedContribution: FounderContributionSchema.nullable().optional(),
});

export const UpdateFounderPreferenceRequestSchema = FounderPreferenceWriteSchema;

export const UpdateFounderPreferenceResponseSchema = z.object({
  preference: FounderPreferenceReadSchema,
});

export const AdminFoundersQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.string().optional(),
});

/**
 * One Founder Supporter row in the admin list; `name` and `email` come from the joined
 * user, and `preference` is `null` when the supporter has not set one.
 */
export const AdminFounderItemSchema = z.object({
  userId: z.string(),
  name: z.string(),
  email: z.string(),
  stripeCustomerId: z.string().nullable(),
  founderSince: z.string().datetime(),
  preference: FounderPreferenceReadSchema.nullable(),
  preferenceUpdatedAt: z.string().datetime().nullable(),
  totalContributedCents: z.number().int().nonnegative(),
  contributionCount: z.number().int().nonnegative(),
  hasActiveMonthly: z.boolean(),
});

export const AdminFounderPreferenceCountSchema = z.object({
  key: z.string(),
  label: z.string(),
  count: z.number().int().nonnegative(),
});

export const AdminFounderOtherWriteInSchema = z.object({
  userId: z.string().nullable(),
  name: z.string().nullable(),
  otherText: z.string(),
  updatedAt: z.string().datetime(),
});

export const AdminFoundersResponseSchema = z.object({
  totalFounders: z.number().int().nonnegative(),
  preferenceCounts: z.array(AdminFounderPreferenceCountSchema),
  otherWriteIns: z.array(AdminFounderOtherWriteInSchema),
  items: z.array(AdminFounderItemSchema),
  nextCursor: z.string().nullable(),
});

// ── Public Types ──

export type FounderCadence = z.infer<typeof FounderCadenceSchema>;
export type FounderContributionStatus = z.infer<typeof FounderContributionStatusSchema>;
export type FounderPreferenceKey = z.infer<typeof FounderPreferenceKeySchema>;
export type FounderPreferenceOption = z.infer<typeof FounderPreferenceOptionSchema>;
export type FounderPreference = z.infer<typeof FounderPreferenceWriteSchema>;
export type FounderPreferenceRead = z.infer<typeof FounderPreferenceReadSchema>;
export type FounderConfigResponse = z.infer<typeof FounderConfigResponseSchema>;
export type FounderCheckoutRequest = z.infer<typeof FounderCheckoutRequestSchema>;
export type FounderContribution = z.infer<typeof FounderContributionSchema>;
export type FounderMeResponse = z.infer<typeof FounderMeResponseSchema>;
export type UpdateFounderPreferenceRequest = z.infer<typeof UpdateFounderPreferenceRequestSchema>;
export type UpdateFounderPreferenceResponse = z.infer<typeof UpdateFounderPreferenceResponseSchema>;
export type AdminFoundersQuery = z.infer<typeof AdminFoundersQuerySchema>;
export type AdminFounderItem = z.infer<typeof AdminFounderItemSchema>;
export type AdminFounderPreferenceCount = z.infer<typeof AdminFounderPreferenceCountSchema>;
export type AdminFounderOtherWriteIn = z.infer<typeof AdminFounderOtherWriteInSchema>;
export type AdminFoundersResponse = z.infer<typeof AdminFoundersResponseSchema>;
