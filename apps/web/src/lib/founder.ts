import { z, safeParse } from "zod/mini";

import type {
  AdminFoundersQuery,
  AdminFoundersResponse,
  FounderCheckoutRequest,
  FounderConfigResponse,
  FounderMeResponse,
  UpdateFounderPreferenceRequest,
  UpdateFounderPreferenceResponse,
} from "@snc/shared";
import {
  FOUNDER_MAX_AMOUNT_CENTS,
  FOUNDER_MIN_AMOUNT_CENTS,
  FOUNDER_MONTHLY_PRESETS_CENTS,
  FOUNDER_ONE_TIME_PRESETS_CENTS,
  FOUNDER_PREFERENCE_OPTIONS,
} from "@snc/shared/founder-constants";

import { apiGet, apiMutate } from "./fetch-utils.js";

// ── Public Constants ──

/**
 * What the web renders when the config endpoint cannot be reached: Founder checkout off, with
 * the shared bounds and placeholder options so the page can still lay out without a config.
 */
export const DISABLED_FOUNDER_CONFIG: FounderConfigResponse = {
  enabled: false,
  minAmountCents: FOUNDER_MIN_AMOUNT_CENTS,
  maxAmountCents: FOUNDER_MAX_AMOUNT_CENTS,
  monthlyPresetsCents: [...FOUNDER_MONTHLY_PRESETS_CENTS],
  oneTimePresetsCents: [...FOUNDER_ONE_TIME_PRESETS_CENTS],
  preferenceOptions: FOUNDER_PREFERENCE_OPTIONS.map((option) => ({ ...option })),
};

// ── Public API ──

/**
 * The founder config response in `zod/mini` form. It mirrors `FounderConfigResponseSchema` — the
 * API's own contract — because the route loaders that validate against it are root-loaded, where
 * the shared schema's full-zod module would land in the root bundle.
 */
const founderConfigResponseShape = z.object({
  enabled: z.boolean(),
  minAmountCents: z.int().check(z.nonnegative()),
  maxAmountCents: z.int().check(z.positive()),
  monthlyPresetsCents: z.array(z.int().check(z.nonnegative())),
  oneTimePresetsCents: z.array(z.int().check(z.nonnegative())),
  preferenceOptions: z.array(
    z.object({ key: z.string(), label: z.string(), description: z.string() }),
  ),
});

/**
 * Validate a raw founder config payload from `/api/subscriptions/founder/config`. A payload of the
 * expected shape passes through as-is; anything else reads as `DISABLED_FOUNDER_CONFIG`, so a
 * malformed response takes the checkout down rather than the page.
 */
export function parseFounderConfigResponse(raw: unknown): FounderConfigResponse {
  const parsed = safeParse(founderConfigResponseShape, raw);
  return parsed.success ? parsed.data : DISABLED_FOUNDER_CONFIG;
}

/** Fetch the always-on Founder checkout configuration; never 404s. */
export async function fetchFounderConfig(signal?: AbortSignal): Promise<FounderConfigResponse> {
  return apiGet<FounderConfigResponse>("/api/subscriptions/founder/config", undefined, signal);
}

/**
 * Fetch the signed-in user's Founder status, preference and contribution history. An optional
 * `sessionId` is matched against the caller's own contributions only, so the checkout success
 * page can confirm the exact payment it returns from.
 */
export async function fetchMyFounder(
  sessionId?: string | undefined,
  signal?: AbortSignal,
): Promise<FounderMeResponse> {
  return apiGet<FounderMeResponse>(
    "/api/me/founder",
    sessionId !== undefined ? { sessionId } : undefined,
    signal,
  );
}

/** Replace the signed-in Founder's content/services preference. */
export async function updateMyFounderPreference(
  preference: UpdateFounderPreferenceRequest,
): Promise<UpdateFounderPreferenceResponse> {
  return apiMutate<UpdateFounderPreferenceResponse>("/api/me/founder/preference", {
    method: "PATCH",
    body: preference,
  });
}

/** Create a pay-what-you-want Stripe Checkout session; returns the hosted checkout URL. */
export async function createFounderCheckout(request: FounderCheckoutRequest): Promise<string> {
  const data = await apiMutate<{ checkoutUrl: string }>("/api/subscriptions/founder/checkout", {
    body: request,
  });
  return data.checkoutUrl;
}

/** List Founder Supporters (admin only), newest first, one keyset page at a time. */
export async function listAdminFounders(
  params?: Partial<AdminFoundersQuery>,
): Promise<AdminFoundersResponse> {
  return apiGet<AdminFoundersResponse>("/api/admin/founders", params);
}
