import { createFileRoute, Link } from "@tanstack/react-router";

import { useGuestRedirect } from "../hooks/use-guest-redirect.js";
import { ForgotPasswordForm } from "../components/auth/forgot-password-form.js";
import styles from "../components/auth/auth-form.module.css";

const DESCRIPTION =
  "Enter your email to receive a reset code, then choose a new password for your S/NC account.";

export const Route = createFileRoute("/forgot-password")({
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
  const shouldRender = useGuestRedirect();

  if (!shouldRender) {
    return null;
  }

  return (
    <div className={styles.page}>
      <h1 className={styles.heading}>Reset your password</h1>
      <ForgotPasswordForm />
      <p className={styles.altLink}>
        Remember your password?{" "}
        <Link to="/login">Log in</Link>
      </p>
    </div>
  );
}
