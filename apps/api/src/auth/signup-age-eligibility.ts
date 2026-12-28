import { APIError, createAuthMiddleware } from "better-auth/api";
import { z } from "zod";

import {
  SIGNUP_AGE_CONFIRMATION_ERROR,
  SIGNUP_AGE_CONFIRMATION_FIELD,
} from "@snc/shared/account-policy-constants";

import { rootLogger } from "../logging/logger.js";
import { recordSignupAgeEligibility } from "../services/signup-age-eligibility.js";

const SIGNUP_PATH = "/sign-up/email";
const SIGNUP_CONFIRMATION_SCHEMA = z.object({
  [SIGNUP_AGE_CONFIRMATION_FIELD]: z.literal(true),
});

interface SignupCompletionContext {
  readonly path: string;
  readonly context: {
    readonly returned?: unknown;
  };
}

/** Read only the stable user id from a successful Better Auth endpoint response. */
const returnedUserId = (returned: unknown): string | null => {
  if (typeof returned !== "object" || returned === null || !("user" in returned)) return null;
  const user = returned.user;
  if (typeof user !== "object" || user === null || !("id" in user)) return null;
  return typeof user.id === "string" ? user.id : null;
};

/**
 * Refuse email/password account creation unless Better Auth's preserved signup body carries the
 * literal confirmation. Other auth flows are untouched; no birthdate is accepted or persisted.
 *
 * @throws APIError BAD_REQUEST when the confirmation is absent, false, or otherwise invalid.
 */
export const requireSignupAgeEligibility = createAuthMiddleware(async (ctx) => {
  if (ctx.path !== SIGNUP_PATH) return;
  const result = SIGNUP_CONFIRMATION_SCHEMA.safeParse(ctx.body);
  if (result.success) return;

  throw new APIError("BAD_REQUEST", {
    code: "AGE_ELIGIBILITY_CONFIRMATION_REQUIRED",
    message: SIGNUP_AGE_CONFIRMATION_ERROR,
  });
});

/**
 * Record eligibility consent after a successful email/password signup returns a user id. Consent
 * persistence failure does not invalidate the created account; it is logged with the user id only,
 * never request bodies, email addresses, or raw database errors.
 */
export async function recordSignupAgeEligibilityConsent(
  ctx: SignupCompletionContext,
): Promise<void> {
  if (ctx.path !== SIGNUP_PATH || ctx.context.returned instanceof Error) return;
  const userId = returnedUserId(ctx.context.returned);
  if (userId === null) return;

  try {
    await recordSignupAgeEligibility(userId);
  } catch {
    rootLogger.error(
      { event: "signup_age_consent_log_failed", userId },
      "Failed to record signup age eligibility consent",
    );
  }
}
