import { createFileRoute, Link, redirect } from "@tanstack/react-router";

import { useGuestRedirect } from "../hooks/use-guest-redirect.js";
import { ForgotPasswordForm } from "../components/auth/forgot-password-form.js";
import { parseReturnToTarget } from "../lib/return-to.js";
import { resolveRouteAuthState } from "../lib/route-auth.js";
import styles from "../components/auth/auth-form.module.css";

const DESCRIPTION =
  "Enter your email to receive a reset code, then choose a new password for your S/NC account.";

export const Route = createFileRoute("/forgot-password")({
  // A signed-in visitor changes their password in Settings instead; the guard runs on the server
  // and on navigation, so the page below never has to hide itself while a session resolves.
  beforeLoad: async ({ context }) => {
    const authState = await resolveRouteAuthState(context);
    if (authState.user) throw redirect(parseReturnToTarget(undefined));
  },
  head: () => ({
    meta: [
      { title: "Reset Password — S/NC" },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: "Reset Password — S/NC" },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
    ],
  }),
  component: ForgotPasswordPage,
});

function ForgotPasswordPage() {
  useGuestRedirect();

  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <h1 className={styles.heading}>Reset your password</h1>
        <ForgotPasswordForm />
        <p className={styles.altLink}>
          Remember your password?{" "}
          <Link to="/login">Log in</Link>
        </p>
      </div>
    </div>
  );
}
