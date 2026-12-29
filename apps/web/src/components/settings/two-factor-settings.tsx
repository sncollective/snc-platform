import { useEffect, useState } from "react";
import type React from "react";
import type { FormEvent } from "react";

import { useRouter } from "@tanstack/react-router";
import QRCode from "qrcode";
import { maxLength, minLength, regex, safeParse, z } from "zod/mini";

import { authClient } from "../../lib/auth-client.js";
import { apiGet } from "../../lib/fetch-utils.js";
import formStyles from "../../styles/form.module.css";
import { Button } from "../ui/button.js";
import styles from "./two-factor-settings.module.css";

const TOTP_CODE_SCHEMA = z.object({
  code: z.string().check(
    minLength(6, "Enter the 6-digit code from your authenticator app"),
    maxLength(6, "Enter the 6-digit code from your authenticator app"),
    regex(/^\d{6}$/, "Enter the 6-digit code from your authenticator app"),
  ),
});

type View = "manage" | "setup" | "backup";
type PendingAction = "enable" | "verify" | "regenerate" | "disable" | null;

interface ProviderResponse {
  readonly hasPassword: boolean;
}

interface PendingSetup {
  readonly totpURI: string;
  readonly manualSecret: string;
  readonly backupCodes: readonly string[];
}

/** Extract the Base32 setup key from Better Auth's otpauth URI without logging the URI. */
function getManualSecret(totpURI: string): string | null {
  try {
    return new URL(totpURI).searchParams.get("secret");
  } catch {
    return null;
  }
}

/**
 * Manage TOTP MFA for the signed-in user. Enrollment and management require the account password;
 * setup stays pending until a valid authenticator code is supplied. Plaintext backup codes remain
 * only in this component's memory for one-time copy/download and are cleared after acknowledgment.
 */
export function TwoFactorSettings({
  enabled,
}: {
  readonly enabled: boolean;
}): React.ReactElement {
  const router = useRouter();
  const [view, setView] = useState<View>("manage");
  const [hasPassword, setHasPassword] = useState<boolean | null>(null);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [setup, setSetup] = useState<PendingSetup | null>(null);
  const [backupCodes, setBackupCodes] = useState<readonly string[]>([]);
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    void apiGet<ProviderResponse>("/api/me/providers")
      .then((providers) => {
        if (active) setHasPassword(providers.hasPassword);
      })
      .catch(() => {
        if (active) setError("We couldn't check your sign-in methods. Reload Settings to try again.");
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (view !== "setup" || setup === null) {
      setQrDataUrl("");
      return;
    }

    let active = true;
    void QRCode.toDataURL(setup.totpURI, { width: 200, margin: 1 })
      .then((dataUrl) => {
        if (active) setQrDataUrl(dataUrl);
      })
      .catch(() => {
        if (active) setError("We couldn't render the QR code. Use the manual setup key instead.");
      });
    return () => {
      active = false;
    };
  }, [setup, view]);

  const clearSensitiveSetup = (): void => {
    setSetup(null);
    setBackupCodes([]);
    setCode("");
    setPassword("");
    setQrDataUrl("");
  };

  const beginSetup = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (!password) {
      setError("Confirm your current password to begin.");
      return;
    }

    setPendingAction("enable");
    setError("");
    setNotice("");
    try {
      const result = await authClient.twoFactor.enable({ password });
      const data = result.data;
      if (result.error || data?.method !== "totp") {
        setError("We couldn't start two-factor setup. Check your password and try again.");
        return;
      }
      const manualSecret = getManualSecret(data.totpURI);
      if (!manualSecret) {
        setError("We couldn't start two-factor setup. Check your password and try again.");
        return;
      }
      setSetup({
        totpURI: data.totpURI,
        manualSecret,
        backupCodes: data.backupCodes,
      });
      setView("setup");
      setPassword("");
    } catch {
      setError("We couldn't start two-factor setup. Check your password and try again.");
    } finally {
      setPendingAction(null);
    }
  };

  const verifySetup = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    const parsed = safeParse(TOTP_CODE_SCHEMA, { code });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Enter a valid authenticator code");
      return;
    }

    setPendingAction("verify");
    setError("");
    try {
      const result = await authClient.twoFactor.verifyTotp({ code: parsed.data.code });
      if (result.error) {
        setError(result.error.message ?? "That authenticator code didn't work. Try again.");
        return;
      }
      setBackupCodes(setup?.backupCodes ?? []);
      setView("backup");
      setCode("");
    } catch {
      setError("We couldn't verify that code. Check it and try again.");
    } finally {
      setPendingAction(null);
    }
  };

  const regenerateBackupCodes = async (): Promise<void> => {
    if (!password) {
      setError("Enter your current password to regenerate backup codes.");
      return;
    }

    setPendingAction("regenerate");
    setError("");
    setNotice("");
    try {
      const result = await authClient.twoFactor.generateBackupCodes({ password });
      if (result.error || !result.data?.backupCodes) {
        setError("We couldn't regenerate backup codes. Check your password and try again.");
        return;
      }
      setBackupCodes(result.data.backupCodes);
      setView("backup");
      setPassword("");
    } catch {
      setError("We couldn't regenerate backup codes. Check your password and try again.");
    } finally {
      setPendingAction(null);
    }
  };

  const disable = async (): Promise<void> => {
    if (!password) {
      setError("Enter your current password to disable two-factor authentication.");
      return;
    }

    setPendingAction("disable");
    setError("");
    setNotice("");
    try {
      const result = await authClient.twoFactor.disable({ password });
      if (result.error) {
        setError("We couldn't disable two-factor authentication. Check your password and try again.");
        return;
      }
      clearSensitiveSetup();
      setView("manage");
      void router.invalidate();
    } catch {
      setError("We couldn't disable two-factor authentication. Check your password and try again.");
    } finally {
      setPendingAction(null);
    }
  };

  const copyText = async (value: string, message: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(value);
      setNotice(message);
      setError("");
    } catch {
      setError("Clipboard access is unavailable. Select and copy the text manually.");
    }
  };

  const downloadBackupCodes = (): void => {
    const blob = new Blob([`${backupCodes.join("\n")}\n`], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "snc-backup-codes.txt";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const acknowledgeBackupCodes = (): void => {
    clearSensitiveSetup();
    setView("manage");
    setNotice("Two-factor authentication settings updated.");
    void router.invalidate();
  };

  const busy = pendingAction !== null;

  return (
    <section className={styles.section} aria-labelledby="two-factor-heading">
      <div className={styles.header}>
        <h2 id="two-factor-heading">Two-factor authentication</h2>
        <span className={enabled || view === "backup" ? styles.enabledBadge : styles.disabledBadge}>
          {view === "setup" ? "Verification required" : enabled || view === "backup" ? "Enabled" : "Not enabled"}
        </span>
      </div>

      {error && <p className={formStyles.serverError} role="alert">{error}</p>}
      {notice && <p className={formStyles.successMessage} role="status">{notice}</p>}

      {hasPassword === false && (
        <div className={styles.infoNotice}>
          Your account currently signs in without a local password. Set a password using the banner
          at the top of Settings before enabling authenticator-app two-factor authentication.
        </div>
      )}

      {hasPassword === null && !error && <p>Loading two-factor authentication settings…</p>}

      {hasPassword === true && view === "backup" && (
        <div>
          <h3>Save your backup recovery codes</h3>
          <div className={styles.warningNotice} role="status">
            <strong>Shown once only.</strong> Store these {backupCodes.length} single-use codes
            somewhere safe. If you lose your authenticator app, each code lets you sign in once.
          </div>
          <ol className={styles.codesGrid} aria-label="One-time backup codes">
            {backupCodes.map((backupCode) => <li key={backupCode}>{backupCode}</li>)}
          </ol>
          <div className={styles.actions}>
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => void copyText(backupCodes.join("\n"), "Backup codes copied.")}
            >
              Copy all codes
            </Button>
            <Button variant="secondary" disabled={busy} onClick={downloadBackupCodes}>
              Download .txt
            </Button>
            <Button disabled={busy} onClick={acknowledgeBackupCodes}>
              I have saved my codes
            </Button>
          </div>
        </div>
      )}

      {hasPassword === true && view === "setup" && setup !== null && (
        <form className={styles.formStack} onSubmit={(event) => void verifySetup(event)} noValidate>
          <p>
            Scan this QR code with your authenticator app, or enter the setup key manually.
            Two-factor authentication is not active until you confirm a 6-digit code below.
          </p>
          <div className={styles.enrollmentGrid}>
            <div className={styles.qrFrame}>
              {qrDataUrl && (
                <img
                  src={qrDataUrl}
                  width={200}
                  height={200}
                  decoding="async"
                  alt="Authenticator app QR code for your S/NC account"
                />
              )}
            </div>
            <div className={styles.formStack}>
              <div className={styles.secretBlock}>
                <span className={styles.secretLabel}>Manual setup key</span>
                <code className={styles.secretValue}>{setup.manualSecret}</code>
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => void copyText(setup.manualSecret, "Setup key copied.")}
                >
                  Copy setup key
                </Button>
              </div>
              <div className={formStyles.fieldGroup}>
                <label className={formStyles.label} htmlFor="mfa-enrollment-code">
                  Enter 6-digit code from your app
                </label>
                <input
                  id="mfa-enrollment-code"
                  className={`${formStyles.input} ${styles.codeInput}`}
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  autoComplete="one-time-code"
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  required
                />
              </div>
            </div>
          </div>
          <div className={styles.actions}>
            <Button type="submit" loading={pendingAction === "verify"} disabled={busy}>
              Verify and enable
            </Button>
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => {
                clearSensitiveSetup();
                setView("manage");
                setError("");
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}

      {hasPassword === true && view === "manage" && !enabled && (
        <form className={styles.formStack} onSubmit={(event) => void beginSetup(event)} noValidate>
          <p>
            Add an extra layer of security with a time-based authenticator app and one-time backup
            codes. Email sign-in codes are disabled while two-factor authentication is active.
          </p>
          <div className={formStyles.fieldGroup}>
            <label className={formStyles.label} htmlFor="mfa-setup-password">
              Confirm your current password to begin
            </label>
            <input
              id="mfa-setup-password"
              className={formStyles.input}
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </div>
          <div className={styles.actions}>
            <Button type="submit" loading={pendingAction === "enable"} disabled={busy}>
              Set up two-factor authentication
            </Button>
          </div>
        </form>
      )}

      {hasPassword === true && view === "manage" && enabled && (
        <div className={styles.formStack}>
          <p>
            Your account is protected with an authenticator app. Use your password and authenticator
            app (or a backup code) to sign in.
          </p>
          <div className={formStyles.fieldGroup}>
            <label className={formStyles.label} htmlFor="mfa-manage-password">
              Current password (required to regenerate codes or disable)
            </label>
            <input
              id="mfa-manage-password"
              className={formStyles.input}
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </div>
          <div className={styles.actions}>
            <Button
              variant="secondary"
              loading={pendingAction === "regenerate"}
              disabled={busy}
              onClick={() => void regenerateBackupCodes()}
            >
              Regenerate backup codes
            </Button>
            <Button
              variant="danger"
              loading={pendingAction === "disable"}
              disabled={busy}
              onClick={() => void disable()}
            >
              Disable two-factor authentication
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
