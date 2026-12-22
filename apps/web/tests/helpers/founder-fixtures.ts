import type {
  AdminFounderItem,
  AdminFoundersResponse,
  FounderContribution,
  FounderConfigResponse,
  FounderMeResponse,
  FounderPreferenceRead,
} from "@snc/shared";
import {
  FOUNDER_MAX_AMOUNT_CENTS,
  FOUNDER_MIN_AMOUNT_CENTS,
  FOUNDER_MONTHLY_PRESETS_CENTS,
  FOUNDER_ONE_TIME_PRESETS_CENTS,
  FOUNDER_PREFERENCE_OPTIONS,
} from "@snc/shared";

// ── Public API ──

export const makeMockFounderConfig = (
  overrides: Partial<FounderConfigResponse> = {},
): FounderConfigResponse => ({
  enabled: true,
  minAmountCents: FOUNDER_MIN_AMOUNT_CENTS,
  maxAmountCents: FOUNDER_MAX_AMOUNT_CENTS,
  monthlyPresetsCents: [...FOUNDER_MONTHLY_PRESETS_CENTS],
  oneTimePresetsCents: [...FOUNDER_ONE_TIME_PRESETS_CENTS],
  preferenceOptions: FOUNDER_PREFERENCE_OPTIONS.map((option) => ({ ...option })),
  ...overrides,
});

export const makeMockFounderContribution = (
  overrides: Partial<FounderContribution> = {},
): FounderContribution => ({
  id: "fnd_test_001",
  cadence: "one_time",
  amountCents: 2500,
  currency: "usd",
  status: "completed",
  stripeCheckoutSessionId: "cs_test_001",
  createdAt: "2026-12-21T12:00:00.000Z",
  ...overrides,
});

export const makeMockFounderPreferenceRead = (
  overrides: Partial<FounderPreferenceRead> = {},
): FounderPreferenceRead => ({
  option: "interviews_bts",
  otherText: null,
  isListed: true,
  ...overrides,
});

export const makeMockFounderMe = (overrides: Partial<FounderMeResponse> = {}): FounderMeResponse => ({
  isFounder: true,
  founderSince: "2026-12-01T12:00:00.000Z",
  preference: makeMockFounderPreferenceRead(),
  contributions: [makeMockFounderContribution()],
  matchedContribution: null,
  ...overrides,
});

export const makeMockAdminFounder = (overrides: Partial<AdminFounderItem> = {}): AdminFounderItem => ({
  userId: "user_founder_1",
  name: "Ada Lovelace",
  email: "ada@example.com",
  stripeCustomerId: "cus_test_1",
  founderSince: "2026-12-01T12:00:00.000Z",
  preference: makeMockFounderPreferenceRead(),
  preferenceUpdatedAt: "2026-12-10T12:00:00.000Z",
  totalContributedCents: 2500,
  contributionCount: 1,
  hasActiveMonthly: false,
  ...overrides,
});

export const makeMockAdminFoundersResponse = (
  overrides: Partial<AdminFoundersResponse> = {},
): AdminFoundersResponse => ({
  totalFounders: 1,
  preferenceCounts: [
    { key: "interviews_bts", label: "Interviews and behind-the-scenes content", count: 1 },
  ],
  otherWriteIns: [],
  items: [makeMockAdminFounder()],
  nextCursor: null,
  ...overrides,
});
