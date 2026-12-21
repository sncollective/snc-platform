import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import type React from "react";

import { MAILING_LIST_CONFIRM_TOKEN_TTL_HOURS } from "@snc/shared";
import type { ConfirmMailingListResponse } from "@snc/shared";
import { z } from "zod/mini";

import { isApiServerError } from "../../lib/errors.js";
import { apiMutate } from "../../lib/fetch-utils.js";
import buttonStyles from "../../styles/button.module.css";
import errorStyles from "../../styles/error-alert.module.css";
import successStyles from "../../styles/success-alert.module.css";
import styles from "./confirm.module.css";

// ── Private Constants ──

const DESCRIPTION =
  "Confirm your subscription to occasional email updates from Signal to Noise Collective.";

type Submission = "idle" | "submitting" | "confirmed" | "invalid" | "failed";

// ── Route ──

export const Route = createFileRoute("/mailing-list/confirm")({
  // A repeated or non-string `token` is read as none: the page then says the link is unusable,
  // instead of the router refusing to render it over a malformed address.
  validateSearch: z.object({
    token: z.optional(z.catch(z.string(), "")),
  }),
  head: () => ({
    meta: [
      { title: "Confirm Subscription — S/NC" },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: "Confirm Subscription — S/NC" },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: MailingListConfirmPage,
});

// ── Component ──

/**
 * Confirmation page behind the link in the double-opt-in email. Nothing is subscribed until
 * the visitor clicks: opening the page only ever reads the signed token in the address, so a
 * mail scanner fetching the link opts nobody in.
 */
function MailingListConfirmPage(): React.ReactElement {
  const { token } = Route.useSearch();
  const [submission, setSubmission] = useState<Submission>("idle");

  const tokenToConfirm = typeof token === "string" && token.length > 0 ? token : null;
  // The action stays on offer through a failure, which a retry can fix. It goes away once the
  // subscription is confirmed, or the token is unusable: an invalid or expired token cannot
  // become valid by trying again.
  const showConfirm =
    tokenToConfirm !== null && submission !== "confirmed" && submission !== "invalid";

  const handleConfirm = async (): Promise<void> => {
    if (tokenToConfirm === null) return;

    setSubmission("submitting");
    try {
      await apiMutate<ConfirmMailingListResponse>("/api/mailing-list/confirm", {
        body: { token: tokenToConfirm },
      });
      setSubmission("confirmed");
    } catch (error) {
      // A 400 is the endpoint's answer to a malformed, tampered, expired or superseded token.
      setSubmission(isApiServerError(error) && error.statusCode === 400 ? "invalid" : "failed");
    }
  };

  return (
    <div className={styles.page}>
      <h1 className={styles.heading}>Confirm your subscription</h1>

      {/* Both regions stay mounted, so a change is announced rather than silently inserted. */}
      <div role="status" aria-live="polite" className={styles.region}>
        {submission === "submitting" && <p className={styles.progress}>Confirming…</p>}
        {submission === "confirmed" && (
          <p className={successStyles.success}>
            You&rsquo;re subscribed. Signal to Noise Collective will send you occasional email
            updates from now on, and every one carries a one-click unsubscribe link.
          </p>
        )}
      </div>

      <div role="alert" className={styles.region}>
        {tokenToConfirm === null && submission !== "confirmed" && (
          <p className={errorStyles.error}>
            This confirmation link is incomplete, so it cannot be used. Open the link again
            from your email, or{" "}
            <Link to="/" className={styles.recoveryLink}>
              sign up again
            </Link>
            .
          </p>
        )}
        {submission === "invalid" && (
          <p className={errorStyles.error}>
            This confirmation link is invalid or has expired (links work for{" "}
            {MAILING_LIST_CONFIRM_TOKEN_TTL_HOURS} hours). To subscribe,{" "}
            <Link to="/" className={styles.recoveryLink}>
              sign up again
            </Link>{" "}
            and confirm the new email.
          </p>
        )}
        {submission === "failed" && (
          <p className={errorStyles.error}>
            Confirming your subscription did not go through. Please try again.
          </p>
        )}
      </div>

      {showConfirm && (
        <>
          <p className={styles.intro}>
            Confirm and S/NC will add this email address to its mailing list. If you
            didn&rsquo;t sign up, you can ignore this page: nothing is subscribed until you
            confirm.
          </p>
          <button
            type="button"
            className={buttonStyles.primaryButton}
            onClick={() => { void handleConfirm(); }}
            disabled={submission === "submitting"}
          >
            Confirm subscription
          </button>
        </>
      )}
    </div>
  );
}
