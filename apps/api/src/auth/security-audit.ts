import type { BetterAuthPlugin } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";

import { rootLogger } from "../logging/logger.js";

type AuditUser = {
  readonly id: string;
  readonly twoFactorEnabled?: boolean;
};

/** Read only the stable user id from a successful Better Auth endpoint response. */
function getReturnedUserId(returned: unknown): string | null {
  if (typeof returned !== "object" || returned === null || !("user" in returned)) return null;
  const user = returned.user;
  if (typeof user !== "object" || user === null || !("id" in user)) return null;
  return typeof user.id === "string" ? user.id : null;
}

/** Read the pre-enrollment MFA flag echoed by Better Auth's TOTP verification response. */
function getReturnedTwoFactorEnabled(returned: unknown): boolean | null {
  if (typeof returned !== "object" || returned === null || !("user" in returned)) return null;
  const user = returned.user;
  if (typeof user !== "object" || user === null || !("twoFactorEnabled" in user)) return null;
  return typeof user.twoFactorEnabled === "boolean" ? user.twoFactorEnabled : null;
}

/**
 * Observe final Better Auth hook results and emit credential-only audit metadata. This plugin never
 * changes responses, cookies, or sessions; it runs after the MFA and OIDC plugins so MFA-pending
 * responses are not logged as successful logins and OIDC redirects retain their authenticated user.
 */
export function securityAuditPlugin(): BetterAuthPlugin {
  return {
    id: "security-audit",
    hooks: {
      after: [
        {
          matcher: () => true,
          handler: createAuthMiddleware(async (ctx) => {
            const { path } = ctx;
            const { returned } = ctx.context;
            const newUser = ctx.context.newSession?.user as AuditUser | undefined;
            const sessionUser = ctx.context.session?.user as AuditUser | undefined;
            const returnedUserId = getReturnedUserId(returned);
            const userId = newUser?.id ?? returnedUserId ?? sessionUser?.id;

            if (path === "/sign-in/email" || path === "/sign-in/email-otp") {
              const loginUserId = newUser?.id ?? returnedUserId;
              if (loginUserId) {
                rootLogger.info(
                  { event: "auth_login_succeeded", userId: loginUserId, path, method: "POST" },
                  "Login succeeded",
                );
              } else if (returned instanceof Error) {
                rootLogger.warn(
                  { event: "auth_login_failed", path, method: "POST" },
                  "Login failed",
                );
              }
              return;
            }

            if (path === "/two-factor/verify-totp" || path === "/two-factor/verify-backup-code") {
              const factor = path === "/two-factor/verify-totp" ? "totp" : "backup_code";
              if (returned instanceof Error) {
                rootLogger.warn(
                  { event: "mfa_failed", ...(userId ? { userId } : {}), factor, path, method: "POST" },
                  "MFA verification failed",
                );
                return;
              }

              if (
                factor === "totp" &&
                newUser?.twoFactorEnabled === true &&
                getReturnedTwoFactorEnabled(returned) === false
              ) {
                rootLogger.info(
                  { event: "mfa_enabled", userId: newUser.id, factor, path, method: "POST" },
                  "MFA enabled",
                );
                return;
              }

              if (userId) {
                rootLogger.info(
                  { event: "mfa_verified", userId, factor, path, method: "POST" },
                  "MFA verified",
                );
              }
              return;
            }

            if (returned instanceof Error || !userId) return;

            if (path === "/change-password") {
              rootLogger.info(
                { event: "password_changed", userId, path, method: "POST" },
                "Password changed",
              );
              return;
            }

            if (path === "/revoke-other-sessions" || path === "/revoke-sessions") {
              rootLogger.info(
                {
                  event: "sessions_revoked",
                  userId,
                  path,
                  method: "POST",
                  scope: path === "/revoke-other-sessions" ? "other" : "all",
                },
                "Sessions revoked",
              );
              return;
            }

            if (path === "/two-factor/generate-backup-codes") {
              rootLogger.info(
                { event: "mfa_backup_codes_regenerated", userId, path, method: "POST" },
                "MFA backup codes regenerated",
              );
              return;
            }

            if (path === "/two-factor/disable") {
              rootLogger.info(
                { event: "mfa_disabled", userId, path, method: "POST" },
                "MFA disabled",
              );
            }
          }),
        },
      ],
    },
  };
}
