import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { z } from "zod/mini";

import { useGuestRedirect } from "../hooks/use-guest-redirect.js";
import { RegisterForm } from "../components/auth/register-form.js";
import { parseReturnToTarget } from "../lib/return-to.js";
import { resolveRouteAuthState } from "../lib/route-auth.js";
import styles from "../components/auth/auth-form.module.css";

const DESCRIPTION = "Create your S/NC account with your name, email and a password.";

export const Route = createFileRoute("/register")({
  validateSearch: z.object({
    returnTo: z.optional(z.string()),
  }),
  beforeLoad: async ({ context, search }) => {
    const authState = await resolveRouteAuthState(context);
    if (authState.user) {
      throw redirect(parseReturnToTarget(search === undefined ? undefined : search.returnTo));
    }
  },
  head: () => ({
    meta: [
      { title: "Sign Up — S/NC" },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: "Sign Up — S/NC" },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
    ],
  }),
  component: RegisterPage,
});

/**
 * The guest registration page: rendered on the server for every guest and never hidden. An
 * already-signed-in visitor is sent on by the guard above; a session that appears while the page
 * is open re-runs that guard (see `useGuestRedirect`).
 */
function RegisterPage() {
  const { returnTo } = Route.useSearch();
  useGuestRedirect();

  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <h1 className={styles.heading}>Create your S/NC account</h1>
        <RegisterForm returnTo={returnTo} />
        <p className={styles.altLink}>
          Already have an account?{" "}
          <Link to="/login" {...(returnTo !== undefined ? { search: { returnTo } } : {})}>
            Log in
          </Link>
        </p>
      </div>
    </div>
  );
}
