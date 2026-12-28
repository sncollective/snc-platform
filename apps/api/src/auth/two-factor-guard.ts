import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { deleteSessionCookie } from "better-auth/cookies";
import { eq } from "drizzle-orm";

import { db } from "../db/connection.js";
import { users } from "../db/schema/user.schema.js";
import { rootLogger } from "../logging/logger.js";

const EMAIL_OTP_PATHS = new Set(["/sign-in/email-otp", "/email-otp/verify-email"]);
const MFA_EMAIL_OTP_MESSAGE =
  "Two-factor authentication is enabled on this account. Sign in with your password and authenticator app.";

/**
 * Refuse passwordless email-OTP sign-in for an MFA-enabled account before Better Auth creates an
 * OTP or session. Unknown accounts, accounts without MFA, and malformed bodies pass through so
 * Better Auth retains its normal validation and non-enumeration behavior.
 *
 * @throws APIError FORBIDDEN with code MFA_EMAIL_OTP_DISABLED for an MFA-enabled account.
 */
export const blockEmailOtpForMfaUsers = createAuthMiddleware(async (ctx) => {
  if (!EMAIL_OTP_PATHS.has(ctx.path)) return;
  if (typeof ctx.body?.email !== "string") return;

  const email = ctx.body.email.trim().toLowerCase();
  if (!email) return;

  const matches = await db
    .select({ id: users.id, twoFactorEnabled: users.twoFactorEnabled })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
  const user = matches[0];
  if (user?.twoFactorEnabled !== true) return;

  rootLogger.warn(
    { event: "mfa_email_otp_blocked", userId: user.id, path: ctx.path, method: "POST" },
    "Email OTP sign-in blocked for MFA-enabled account",
  );
  throw APIError.from("FORBIDDEN", {
    code: "MFA_EMAIL_OTP_DISABLED",
    message: MFA_EMAIL_OTP_MESSAGE,
  });
});

/**
 * Remove only a session freshly created by email verification for an MFA-enabled user. A valid
 * pre-existing session whose token matches the refreshed session remains signed in; an absent,
 * invalid, or different-account cookie cannot turn a verification link into an MFA bypass.
 * Email verification itself is left intact.
 */
export const stripFreshMfaSessionAfterEmailVerification = createAuthMiddleware(async (ctx) => {
  const newSession = ctx.context.newSession;
  if (ctx.path !== "/verify-email" || newSession?.user.twoFactorEnabled !== true) return;

  const existingToken = await ctx.getSignedCookie(
    ctx.context.authCookies.sessionToken.name,
    ctx.context.secret,
  );
  if (existingToken === newSession.session.token) return;

  deleteSessionCookie(ctx, true);
  await ctx.context.internalAdapter.deleteSession(newSession.session.token);
  ctx.context.setNewSession(null);
});

/**
 * Compose the MFA sign-in guards without changing the top-level signup-age before hook or making
 * the observational security-audit plugin responsible for session mutation.
 */
export function twoFactorGuardPlugin(): BetterAuthPlugin {
  return {
    id: "two-factor-guard",
    hooks: {
      before: [{ matcher: () => true, handler: blockEmailOtpForMfaUsers }],
      after: [{ matcher: () => true, handler: stripFreshMfaSessionAfterEmailVerification }],
    },
  };
}
