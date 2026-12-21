import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import type React from "react";

import { EMAIL_UNSUBSCRIBE_TOKEN_TTL_DAYS } from "@snc/shared";
import { z } from "zod/mini";

import { isApiServerError } from "../lib/errors.js";
import { apiMutate } from "../lib/fetch-utils.js";
import buttonStyles from "../styles/button.module.css";
import errorStyles from "../styles/error-alert.module.css";
import successStyles from "../styles/success-alert.module.css";
import styles from "./unsubscribe.module.css";

// ── Private Constants ──

/** Account-less subscribers (the mailing list only) have no preferences page to fall back on. */
const RECOVERY_EMAIL = "admin@s-nc.org";

const DESCRIPTION =
  "Confirm that you want to stop receiving every notification and mailing-list email from S/NC.";

/** What the unsubscribe endpoint answers for any token it accepts. */
interface UnsubscribeResponse {
  readonly unsubscribed: true;
}

type Submission = "idle" | "submitting" | "confirmed" | "invalid" | "failed";

// ── Route ──

export const Route = createFileRoute("/unsubscribe")({
  // A repeated or non-string `token` is read as none: the page then says the link is unusable,
  // instead of the router refusing to render it over a malformed address.
  validateSearch: z.object({
    token: z.optional(z.catch(z.string(), "")),
  }),
  head: () => ({
    meta: [
      { title: "Unsubscribe — S/NC" },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: "Unsubscribe — S/NC" },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: UnsubscribePage,
});

// ── Component ──

/**
 * Confirmation page behind the "Unsubscribe from all emails" link. Public: CAN-SPAM forbids
 * making an opt-out depend on an account, so the signed token in the address is the only
 * credential and nothing is sent until the recipient confirms. One click opts the address out
 * of account notification emails and mailing-list emails alike.
 */
function UnsubscribePage(): React.ReactElement {
  const { token } = Route.useSearch();
  const [submission, setSubmission] = useState<Submission>("idle");

  const tokenToConfirm = typeof token === "string" && token.length > 0 ? token : null;
  // The action stays on offer through a failure, which a retry can fix. It goes away once the
  // recipient is unsubscribed, or the token is unusable: an invalid or expired token cannot
  // become valid by trying again.
  const showConfirm =
    tokenToConfirm !== null && submission !== "confirmed" && submission !== "invalid";

  const handleUnsubscribe = async (): Promise<void> => {
    if (tokenToConfirm === null) return;

    setSubmission("submitting");
    try {
      await apiMutate<UnsubscribeResponse>("/api/email/unsubscribe", {
        body: { token: tokenToConfirm },
      });
      setSubmission("confirmed");
    } catch (error) {
      // A 400 is the endpoint's answer to a malformed, tampered or expired token.
      setSubmission(isApiServerError(error) && error.statusCode === 400 ? "invalid" : "failed");
    }
  };

  return (
    <div className={styles.page}>
      <h1 className={styles.heading}>Unsubscribe from all emails</h1>

      {/* Both regions stay mounted, so a change is announced rather than silently inserted. */}
      <div role="status" aria-live="polite" className={styles.region}>
        {submission === "submitting" && <p className={styles.progress}>Unsubscribing…</p>}
        {submission === "confirmed" && (
          <p className={successStyles.success}>
            You&rsquo;re unsubscribed. S/NC will not send you any more go-live or new-content
            notification emails, or mailing-list updates.
          </p>
        )}
      </div>

      <div role="alert" className={styles.region}>
        {tokenToConfirm === null && submission !== "confirmed" && (
          <p className={errorStyles.error}>
            This unsubscribe link is incomplete, so it cannot be used. Open the link again from
            your email, or manage your notification preferences below. If you do not have an
            S/NC account, email{" "}
            <a href={`mailto:${RECOVERY_EMAIL}`} className={styles.recoveryLink}>
              {RECOVERY_EMAIL}
            </a>{" "}
            and we will unsubscribe you by hand.
          </p>
        )}
        {submission === "invalid" && (
          <p className={errorStyles.error}>
            This unsubscribe link is invalid or has expired (links work for{" "}
            {EMAIL_UNSUBSCRIBE_TOKEN_TTL_DAYS} days). To stop these emails, manage your
            notification preferences below. If you do not have an S/NC account, email{" "}
            <a href={`mailto:${RECOVERY_EMAIL}`} className={styles.recoveryLink}>
              {RECOVERY_EMAIL}
            </a>{" "}
            and we will unsubscribe you by hand.
          </p>
        )}
        {submission === "failed" && (
          <p className={errorStyles.error}>
            Unsubscribing did not go through. Please try again.
          </p>
        )}
      </div>

      {showConfirm && (
        <>
          <p className={styles.intro}>
            Confirm and S/NC will stop sending you go-live and new-content notification emails,
            and mailing-list updates. Emails about your account, such as sign-in codes and
            invitations, are not affected.
          </p>
          <button
            type="button"
            className={buttonStyles.primaryButton}
            onClick={() => { void handleUnsubscribe(); }}
            disabled={submission === "submitting"}
          >
            Unsubscribe from all emails
          </button>
        </>
      )}

      <p className={styles.preferences}>
        Want fewer emails rather than none?{" "}
        <Link to="/settings/notifications">Manage notification preferences</Link>
      </p>
    </div>
  );
}
