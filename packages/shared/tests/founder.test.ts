import { describe, expect, it } from "vitest";

import {
  BADGE_TYPES,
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
  AdminFoundersQuerySchema,
  AdminFounderItemSchema,
  AdminFoundersResponseSchema,
  FounderCadenceSchema,
  FounderCheckoutRequestSchema,
  FounderContributionSchema,
  FounderContributionStatusSchema,
  FounderMeResponseSchema,
  FounderPreferenceKeySchema,
  FounderPreferenceReadSchema,
  FounderPreferenceWriteSchema,
  FounderConfigResponseSchema,
  UpdateFounderPreferenceRequestSchema,
} from "../src/index.js";

// ── Fixtures ──

const CONTRIBUTION = {
  id: "fnd_abc",
  cadence: "monthly" as const,
  amountCents: 1500,
  currency: "usd",
  status: "active" as const,
  stripeCheckoutSessionId: "cs_test",
  createdAt: "2026-12-21T00:00:00.000Z",
};

// ── Tests ──

describe("founder constants", () => {
  it("pins the amount bounds, presets and the canonical plan id", () => {
    expect(FOUNDER_MIN_AMOUNT_CENTS).toBe(100);
    expect(FOUNDER_MAX_AMOUNT_CENTS).toBe(10_000_000);
    expect(FOUNDER_MONTHLY_PRESETS_CENTS).toEqual([500, 1000, 2500]);
    expect(FOUNDER_ONE_TIME_PRESETS_CENTS).toEqual([1000, 2500, 5000]);
    expect(FOUNDER_PLAN_ID).toBe("plan_founder_monthly");
    expect(FOUNDER_PREFERENCE_OTHER_MAX_LENGTH).toBe(280);
  });

  it("derives the preference keys from the swappable options, ending in the free-text option", () => {
    expect(FOUNDER_PREFERENCE_KEYS).toEqual(FOUNDER_PREFERENCE_OPTIONS.map((option) => option.key));
    expect(FOUNDER_PREFERENCE_KEYS.at(-1)).toBe("other");
    expect(new Set(FOUNDER_PREFERENCE_KEYS).size).toBe(FOUNDER_PREFERENCE_KEYS.length);
    for (const option of FOUNDER_PREFERENCE_OPTIONS) {
      expect(option.label.length).toBeGreaterThan(0);
      expect(typeof option.description).toBe("string");
    }
  });

  it("adds the founder badge to the chat badge set", () => {
    expect(BADGE_TYPES).toEqual(["platform", "creator", "founder"]);
  });

  it("accepts each registered cadence and contribution status, and nothing else", () => {
    for (const cadence of FOUNDER_CADENCES) expect(FounderCadenceSchema.safeParse(cadence).success).toBe(true);
    for (const status of FOUNDER_CONTRIBUTION_STATUSES) {
      expect(FounderContributionStatusSchema.safeParse(status).success).toBe(true);
    }
    expect(FounderCadenceSchema.safeParse("weekly").success).toBe(false);
    expect(FounderContributionStatusSchema.safeParse("incomplete").success).toBe(false);
  });
});

describe("FounderPreferenceKeySchema", () => {
  it("accepts every configured key and refuses an unknown one", () => {
    for (const key of FOUNDER_PREFERENCE_KEYS) {
      expect(FounderPreferenceKeySchema.safeParse(key).success).toBe(true);
    }
    expect(FounderPreferenceKeySchema.safeParse("legacy_removed_key").success).toBe(false);
  });
});

describe("FounderPreferenceWriteSchema", () => {
  it("normalizes otherText for the other option: trimmed, non-empty, at most 280 characters", () => {
    const result = FounderPreferenceWriteSchema.parse({ option: "other", otherText: "  More live jazz  " });
    expect(result).toEqual({ option: "other", otherText: "More live jazz" });
    expect(
      FounderPreferenceWriteSchema.safeParse({ option: "other", otherText: "x".repeat(280) }).success,
    ).toBe(true);
  });

  it("refuses an other option whose text is empty after trimming or missing", () => {
    expect(FounderPreferenceWriteSchema.safeParse({ option: "other", otherText: "   " }).success).toBe(false);
    expect(FounderPreferenceWriteSchema.safeParse({ option: "other" }).success).toBe(false);
    expect(FounderPreferenceWriteSchema.safeParse({ option: "other", otherText: null }).success).toBe(false);
  });

  it("refuses other text longer than 280 characters", () => {
    expect(
      FounderPreferenceWriteSchema.safeParse({ option: "other", otherText: "x".repeat(281) }).success,
    ).toBe(false);
  });

  it("clears otherText to null for every listed option", () => {
    expect(FounderPreferenceWriteSchema.parse({ option: "first_party_content", otherText: "stale text" })).toEqual({
      option: "first_party_content",
      otherText: null,
    });
    expect(FounderPreferenceWriteSchema.parse({ option: "artists_repertoire" })).toEqual({
      option: "artists_repertoire",
      otherText: null,
    });
  });

  it("refuses an unlisted option key at write time", () => {
    expect(FounderPreferenceWriteSchema.safeParse({ option: "legacy_removed_key" }).success).toBe(false);
  });

  it("is the update-preference request schema", () => {
    expect(UpdateFounderPreferenceRequestSchema).toBe(FounderPreferenceWriteSchema);
  });
});

describe("FounderPreferenceReadSchema", () => {
  it("reads a legacy or renamed key without failing, flagged as unlisted", () => {
    const result = FounderPreferenceReadSchema.parse({
      option: "legacy_removed_key",
      otherText: null,
      isListed: false,
    });
    expect(result.isListed).toBe(false);
    expect(FounderPreferenceReadSchema.safeParse({ option: "first_party_content", otherText: null, isListed: true }).success).toBe(true);
  });

  it("requires the isListed flag", () => {
    expect(FounderPreferenceReadSchema.safeParse({ option: "first_party_content", otherText: null }).success).toBe(false);
  });
});

describe("FounderCheckoutRequestSchema", () => {
  it.each([99, 0, -100, 10_000_001, 100.5])("refuses amountCents %s", (amountCents) => {
    expect(FounderCheckoutRequestSchema.safeParse({ cadence: "monthly", amountCents }).success).toBe(false);
  });

  it.each([100, 2500, 10_000_000])("accepts amountCents %s", (amountCents) => {
    expect(FounderCheckoutRequestSchema.safeParse({ cadence: "one_time", amountCents }).success).toBe(true);
  });

  it("accepts an optional or null preference and normalizes it", () => {
    expect(FounderCheckoutRequestSchema.parse({ cadence: "monthly", amountCents: 1000 })).toEqual({
      cadence: "monthly",
      amountCents: 1000,
    });
    const parsed = FounderCheckoutRequestSchema.parse({
      cadence: "monthly",
      amountCents: 1000,
      preference: { option: "other", otherText: " Community " },
    });
    expect(parsed.preference).toEqual({ option: "other", otherText: "Community" });
    expect(
      FounderCheckoutRequestSchema.safeParse({
        cadence: "monthly",
        amountCents: 1000,
        preference: { option: "other", otherText: "" },
      }).success,
    ).toBe(false);
  });
});

describe("founder response schemas", () => {
  it("validates a config response", () => {
    expect(
      FounderConfigResponseSchema.safeParse({
        enabled: false,
        minAmountCents: FOUNDER_MIN_AMOUNT_CENTS,
        maxAmountCents: FOUNDER_MAX_AMOUNT_CENTS,
        monthlyPresetsCents: [...FOUNDER_MONTHLY_PRESETS_CENTS],
        oneTimePresetsCents: [...FOUNDER_ONE_TIME_PRESETS_CENTS],
        preferenceOptions: FOUNDER_PREFERENCE_OPTIONS.map(({ key, label, description }) => ({ key, label, description })),
      }).success,
    ).toBe(true);
  });

  it("validates the me response in founder and non-founder shapes", () => {
    expect(
      FounderMeResponseSchema.safeParse({
        isFounder: true,
        founderSince: "2026-12-21T00:00:00.000Z",
        preference: { option: "other", otherText: "Jazz", isListed: true },
        contributions: [CONTRIBUTION],
        matchedContribution: CONTRIBUTION,
      }).success,
    ).toBe(true);
    expect(
      FounderMeResponseSchema.safeParse({
        isFounder: false,
        founderSince: null,
        preference: null,
        contributions: [],
        matchedContribution: null,
      }).success,
    ).toBe(true);
  });

  it("accepts a renewal contribution without a checkout session", () => {
    expect(FounderContributionSchema.safeParse({ ...CONTRIBUTION, stripeCheckoutSessionId: null }).success).toBe(true);
  });

  it("reads an unset preference as null on an admin item and on the me response, and still requires the field", () => {
    const item = {
      userId: "u1",
      name: "Ada",
      email: "ada@example.test",
      stripeCustomerId: null,
      founderSince: "2026-12-21T00:00:00.000Z",
      preference: null,
      preferenceUpdatedAt: null,
      totalContributedCents: 0,
      contributionCount: 0,
      hasActiveMonthly: false,
    };
    expect(AdminFounderItemSchema.safeParse(item).success).toBe(true);
    expect(
      AdminFounderItemSchema.safeParse({ ...item, preference: { option: "other", otherText: "Jazz", isListed: true } }).success,
    ).toBe(true);
    // The field is required: an unset preference is an explicit null, never absent.
    expect(AdminFounderItemSchema.safeParse({ ...item, preference: undefined }).success).toBe(false);
    expect(
      FounderMeResponseSchema.safeParse({
        isFounder: true,
        founderSince: "2026-12-21T00:00:00.000Z",
        preference: null,
        contributions: [],
        matchedContribution: null,
      }).success,
    ).toBe(true);
  });

  it("validates the admin founders response and coerces its query", () => {
    expect(
      AdminFoundersResponseSchema.safeParse({
        totalFounders: 1,
        preferenceCounts: [{ key: "unset", label: "No preference", count: 1 }],
        otherWriteIns: [{ userId: "u1", name: null, otherText: "Jazz", updatedAt: "2026-12-21T00:00:00.000Z" }],
        items: [],
        nextCursor: null,
      }).success,
    ).toBe(true);
    expect(AdminFoundersQuerySchema.parse({})).toEqual({ limit: 50 });
    expect(AdminFoundersQuerySchema.parse({ limit: "10", cursor: "abc" })).toEqual({ limit: 10, cursor: "abc" });
    expect(AdminFoundersQuerySchema.safeParse({ limit: 101 }).success).toBe(false);
  });
});
