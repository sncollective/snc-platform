import { useState } from "react";
import type React from "react";
import type { FormEvent } from "react";

import { useRouter } from "@tanstack/react-router";
import { maxLength, minLength, regex, safeParse, z } from "zod/mini";

import { authClient } from "../../lib/auth-client.js";
import { getOidcAuthorizeUrl, navigateExternal } from "../../lib/url.js";
import formStyles from "../../styles/form.module.css";
import styles from "./auth-form.module.css";
import { FormField } from "./form-field.js";

const TOTP_SCHEMA = z.object({
  code: z.string().check(
    minLength(6, "Enter the 6-digit code from your authenticator app"),
    maxLength(6, "Enter the 6-digit code from your authenticator app"),
    regex(/^\d{6}$/, "Enter the 6-digit code from your authenticator app"),
  ),
});

const BACKUP_CODE_SCHEMA = z.object({
  code: z.string().check(
    minLength(1, "Enter an unused backup recovery code"),
    maxLength(128, "Enter an unused backup recovery code"),
  ),
});

type Factor = "totp" | "backup_code";

export interface TwoFactorChallengeFormProps {
  readonly onBack: () => void;
}

/**
 * Complete Better Auth's pending TOTP challenge inline. Supports a single-use backup code and an
 * unchecked-by-default 30-day trusted-device cookie, then resumes the current OIDC authorize query
 * or invalidates the router so the existing login guard applies its validated returnTo target.
 */
export function TwoFactorChallengeForm({
  onBack,
}: TwoFactorChallengeFormProps): React.ReactElement {
  const router = useRouter();
  const [factor, setFactor] = useState<Factor>("totp");
  const [code, setCode] = useState("");
  const [trustDevice, setTrustDevice] = useState(false);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const switchFactor = (): void => {
    setFactor((current) => (current === "totp" ? "backup_code" : "totp"));
    setCode("");
    setError("");
  };

  const handleSubmit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    setError("");

    const trimmedCode = code.trim();
    const result = safeParse(factor === "totp" ? TOTP_SCHEMA : BACKUP_CODE_SCHEMA, { code: trimmedCode });
    if (!result.success) {
      setError(result.error.issues[0]?.message ?? "Enter a verification code");
      return;
    }

    setIsSubmitting(true);
    try {
      const verification = factor === "totp"
        ? await authClient.twoFactor.verifyTotp({ code: result.data.code, trustDevice })
        : await authClient.twoFactor.verifyBackupCode({ code: result.data.code, trustDevice });

      if (verification.error) {
        setError(verification.error.message ?? "That code didn't work. Please try again.");
        return;
      }

      const authorizeUrl = getOidcAuthorizeUrl();
      if (authorizeUrl !== null) navigateExternal(authorizeUrl);
      else void router.invalidate();
    } catch {
      setError("We couldn't verify that code. Check it and try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form className={styles.form} onSubmit={(event) => void handleSubmit(event)} noValidate>
      <p>
        {factor === "totp"
          ? "Enter the 6-digit code from your authenticator app to finish logging in."
          : "Enter one of your unused backup recovery codes to finish logging in."}
      </p>

      {error && (
        <div className={formStyles.serverError} role="alert">
          {error}
        </div>
      )}

      <FormField
        id={factor === "totp" ? "login-totp-code" : "login-backup-code"}
        label={factor === "totp" ? "Authenticator code" : "Backup recovery code"}
        type="text"
        inputMode={factor === "totp" ? "numeric" : "text"}
        maxLength={factor === "totp" ? 6 : 128}
        autoComplete={factor === "totp" ? "one-time-code" : "off"}
        value={code}
        onChange={(event) => setCode(event.target.value)}
        required
      />

      <label className={styles.consent}>
        <input
          type="checkbox"
          checked={trustDevice}
          onChange={(event) => setTrustDevice(event.target.checked)}
        />
        <span>Trust this device for 30 days (skip authenticator code on this browser)</span>
      </label>

      <button type="submit" className={formStyles.submitButton} disabled={isSubmitting}>
        {isSubmitting ? "Verifying…" : "Verify and log in"}
      </button>

      <div className={styles.otpActions}>
        <button type="button" className={styles.inlineAction} onClick={switchFactor}>
          {factor === "totp" ? "Use a backup code instead" : "Use authenticator app code instead"}
        </button>
        <button type="button" className={styles.inlineAction} onClick={onBack}>
          Back to log in
        </button>
      </div>
    </form>
  );
}
