import { createAuthClient } from "better-auth/react";
import { emailOTPClient, twoFactorClient } from "better-auth/client/plugins";

// ── Public API ──

/** Better Auth client with email OTP and inline TOTP/backup-code challenge support. */
export const authClient = createAuthClient({
  plugins: [emailOTPClient(), twoFactorClient()],
});
