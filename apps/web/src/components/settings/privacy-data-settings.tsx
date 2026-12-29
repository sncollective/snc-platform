import { useEffect, useState } from "react";
import type React from "react";

import { useRouter } from "@tanstack/react-router";
import { literal, object, safeParse, string } from "zod/mini";

import { useSession } from "../../lib/auth.js";
import { apiGet, apiMutate, throwIfNotOk } from "../../lib/fetch-utils.js";
import { clearFounderDraft } from "../../lib/founder-draft.js";
import formStyles from "../../styles/form.module.css";
import { Button } from "../ui/button.js";
import {
  DialogBackdrop,
  DialogCloseTrigger,
  DialogContent,
  DialogDescription,
  DialogRoot,
  DialogTitle,
  DialogTrigger,
} from "../ui/dialog.js";
import styles from "./privacy-data-settings.module.css";

const DELETE_CONFIRMATION_SCHEMA = object({ confirmation: literal("DELETE") });

interface ProviderResponse {
  readonly hasPassword: boolean;
}

/** Export the signed-in user's data and delete the account only after explicit validated confirmation. */
export function PrivacyDataSettings({
  emailVerified,
}: {
  readonly emailVerified: boolean;
}): React.ReactElement {
  const router = useRouter();
  const { refetch: refetchSession } = useSession();
  const [hasPassword, setHasPassword] = useState<boolean | null>(null);
  const [exportPending, setExportPending] = useState(false);
  const [exportStatus, setExportStatus] = useState("");
  const [error, setError] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [password, setPassword] = useState("");
  const [deletePending, setDeletePending] = useState(false);
  const [deleteError, setDeleteError] = useState("");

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

  const exportData = async (): Promise<void> => {
    setExportPending(true);
    setExportStatus("");
    setError("");
    try {
      const response = await fetch("/api/me/export", { credentials: "include" });
      await throwIfNotOk(response);
      const blob = await response.blob();
      const disposition = response.headers.get("Content-Disposition") ?? "";
      const filename = /filename="([^"]+)"/.exec(disposition)?.[1] ?? "snc-data-export.json";
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      anchor.click();
      URL.revokeObjectURL(url);
      setExportStatus("Your JSON export is ready. Check your downloads.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The export could not be created. Try again.");
    } finally {
      setExportPending(false);
    }
  };

  const changeDialogOpen = (open: boolean): void => {
    setDialogOpen(open);
    if (!open) {
      setConfirmation("");
      setPassword("");
      setDeleteError("");
    }
  };

  const deleteAccount = async (): Promise<void> => {
    const parsed = safeParse(DELETE_CONFIRMATION_SCHEMA, { confirmation });
    if (!parsed.success) {
      setDeleteError("Type DELETE exactly to confirm account deletion.");
      return;
    }
    if (hasPassword === true && password.length === 0) {
      setDeleteError("Enter your current password to delete your account.");
      return;
    }

    setDeletePending(true);
    setDeleteError("");
    try {
      await apiMutate<{ deleted: true }>("/api/me/delete", {
        body: {
          confirmation,
          ...(hasPassword === true ? { password } : {}),
        },
      });
      clearFounderDraft();
      changeDialogOpen(false);
      setExportStatus("Your account has been deleted.");
      await refetchSession({ query: { disableCookieCache: true } });
      await router.invalidate();
    } catch (cause) {
      setDeleteError(cause instanceof Error ? cause.message : "The account could not be deleted. Try again.");
    } finally {
      setDeletePending(false);
    }
  };

  return (
    <section className={styles.section} aria-labelledby="privacy-data-heading">
      <div>
        <h2 id="privacy-data-heading">Privacy &amp; Data</h2>
        <p>
          Download a structured JSON copy of your account data, or permanently delete your account.
        </p>
      </div>

      {!emailVerified && (
        <p className={styles.notice}>
          Your email is not verified, so matching mailing-list and Studio inquiry records are not
          included in self-service export or deletion. Verify your email or contact admin@s-nc.org.
        </p>
      )}
      {error && <p className={formStyles.serverError} role="alert">{error}</p>}
      {exportStatus && <p className={formStyles.successMessage} role="status">{exportStatus}</p>}

      <div className={styles.actions}>
        <Button variant="secondary" loading={exportPending} onClick={() => void exportData()}>
          Download my data
        </Button>
        <DialogRoot open={dialogOpen} onOpenChange={(details) => changeDialogOpen(details.open)} lazyMount unmountOnExit>
          <DialogTrigger asChild>
            <Button variant="danger">Delete account</Button>
          </DialogTrigger>
          <DialogBackdrop />
          <DialogContent className={styles.dialog}>
            <DialogTitle>Permanently delete your account?</DialogTitle>
            <DialogDescription>
              This action cannot be undone. Review what is removed and retained before confirming.
            </DialogDescription>
            <DialogCloseTrigger aria-label="Close account deletion dialog">×</DialogCloseTrigger>
            {deleteError && <p className={formStyles.serverError} role="alert">{deleteError}</p>}

            <ul className={styles.consequences}>
              <li>Your profile, sessions, follows, memberships, messages, and other account records are erased.</li>
              <li>Asset-sharing grants you created are revoked.</li>
              <li>
                Matching mailing-list and Studio inquiry records are erased only when your email is verified.
              </li>
              <li>
                Anonymized Founder contribution ledger rows and a pseudonymous privacy-request log
                retained for 24 months remain.
              </li>
            </ul>

            {hasPassword === false && (
              <p className={styles.notice}>
                This account has no local password. Your current session must have been created
                within the last 10 minutes. Sign in again if deletion returns REAUTH_REQUIRED.
              </p>
            )}
            {hasPassword === true && (
              <>
                <label className={formStyles.label} htmlFor="delete-account-password">
                  Current password
                </label>
                <input
                  id="delete-account-password"
                  className={formStyles.input}
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </>
            )}

            <label className={formStyles.label} htmlFor="delete-account-confirmation">
              Type DELETE to confirm
            </label>
            <input
              id="delete-account-confirmation"
              className={formStyles.input}
              type="text"
              autoComplete="off"
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
            />
            <div className={styles.actions}>
              <Button
                variant="danger"
                loading={deletePending}
                disabled={hasPassword === null}
                onClick={() => void deleteAccount()}
              >
                Permanently delete my account
              </Button>
              <Button variant="secondary" disabled={deletePending} onClick={() => changeDialogOpen(false)}>
                Cancel
              </Button>
            </div>
          </DialogContent>
        </DialogRoot>
      </div>
    </section>
  );
}
