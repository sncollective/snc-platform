import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";

import { config } from "../config.js";
import { checkPasswordCompromised } from "../lib/hibp.js";
import { rootLogger } from "../logging/logger.js";

const COMPROMISED_PASSWORD_MESSAGE =
  "This password has appeared in a known data breach. Please choose a different password.";

type PasswordField = "password" | "newPassword";

/** Select only the candidate field owned by each protected Better Auth endpoint. */
const passwordFieldForPath = (path: string): PasswordField | null => {
  switch (path) {
    case "/sign-up/email":
    case "/email-otp/reset-password":
      return "password";
    case "/change-password":
      return "newPassword";
    default:
      return null;
  }
};

/**
 * Reject a non-empty candidate password only when the opt-in HIBP check positively matches a
 * breached suffix. Malformed bodies pass through to Better Auth validation; clean and unavailable
 * results also pass through. No credential material or account identifier is logged.
 *
 * @throws APIError BAD_REQUEST with code PASSWORD_COMPROMISED for a breached candidate.
 */
export const rejectCompromisedPassword = createAuthMiddleware(async (ctx) => {
  if (!config.HIBP_PASSWORD_CHECK_ENABLED) return;

  const field = passwordFieldForPath(ctx.path);
  if (!field) return;

  const body: unknown = ctx.body;
  if (typeof body !== "object" || body === null || !(field in body)) return;

  const candidate: unknown = Reflect.get(body, field);
  if (typeof candidate !== "string" || candidate.length === 0) return;

  const result = await checkPasswordCompromised(candidate);
  if (result.status !== "compromised") return;

  rootLogger.warn(
    { event: "password_compromised_rejected", path: ctx.path, method: "POST" },
    "Compromised password rejected",
  );
  throw APIError.from("BAD_REQUEST", {
    code: "PASSWORD_COMPROMISED",
    message: COMPROMISED_PASSWORD_MESSAGE,
  });
});

/** Register the opt-in breached-password guard without displacing the final audit plugin. */
export function hibpPasswordGuardPlugin(): BetterAuthPlugin {
  return {
    id: "hibp-password-guard",
    hooks: {
      before: [{ matcher: () => true, handler: rejectCompromisedPassword }],
    },
  };
}
