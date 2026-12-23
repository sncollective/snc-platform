import { z } from "zod";

import {
  FOUNDER_CADENCES,
  FOUNDER_CONTRIBUTION_STATUSES,
  FOUNDER_MAX_AMOUNT_CENTS,
  FOUNDER_MIN_AMOUNT_CENTS,
  FOUNDER_PREFERENCE_KEYS,
  FOUNDER_PREFERENCE_OTHER_MAX_LENGTH,
} from "./founder-constants.js";

// Pure constants live in their own zero-dependency module so root-loaded client code can read
// them without pulling this file's zod schemas into the root bundle. Re-exported here so callers
// of this entry keep the same names.
export {
  FOUNDER_CADENCES,
  FOUNDER_CONTRIBUTION_STATUSES,
  FOUNDER_MAX_AMOUNT_CENTS,
  FOUNDER_MIN_AMOUNT_CENTS,
  FOUNDER_MONTHLY_PRESETS_CENTS,
  FOUNDER_ONE_TIME_PRESETS_CENTS,
  FOUNDER_PLAN_ID,
  FOUNDER_PREFERENCE_KEYS,
  FOUNDER_PREFERENCE_OPTIONS,
  FOUNDER_PREFERENCE_OTHER_MAX_LENGTH,
} from "./founder-constants.js";
export type {
  FounderCadence,
  FounderContributionStatus,
  FounderPreferenceKey,
} from "./founder-constants.js";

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
