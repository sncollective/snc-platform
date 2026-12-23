import { useEffect } from "react";
import { createFileRoute, Link, redirect, useRouter } from "@tanstack/react-router";
import { z } from "zod/mini";

import { LoginForm } from "../components/auth/login-form.js";
import { useSession } from "../lib/auth.js";
import { parseReturnToTarget } from "../lib/return-to.js";
import { resolveRouteAuthState } from "../lib/route-auth.js";
import { buildOidcAuthorizeUrl, getOidcAuthorizeUrl, navigateExternal } from "../lib/url.js";
import styles from "../components/auth/auth-form.module.css";

const DESCRIPTION = "Log in to your S/NC account with your email and password.";

export const Route = createFileRoute("/login")({
  validateSearch: z.object({
    returnTo: z.optional(z.string()),
  }),
  beforeLoad: async ({ context, location, search }) => {
    // An OIDC authorize request resumes through the form even for a signed-in visitor: the
    // authorize endpoint, not the site, is where that visitor is headed next.
    if (buildOidcAuthorizeUrl(location.searchStr) !== null) return;

    const authState = await resolveRouteAuthState(context);
    if (authState.user) {
      throw redirect(parseReturnToTarget(search === undefined ? undefined : search.returnTo));
    }
  },
  head: () => ({
    meta: [
      { title: "Log In — S/NC" },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: "Log In — S/NC" },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
    ],
  }),
  component: LoginPage,
});

/**
 * The guest login page.
 *
 * Rendered on the server for every guest and never hidden: nothing here waits on the client
 * session, so a hard load paints the form at once and a background session refetch cannot unmount
 * it and clear what the visitor typed. An already-signed-in visitor never reaches the page — the
 * guard above sends them on — and a session that appears while the page is open (a sign-in in
 * another tab, or the form's own submit) re-runs that guard through `router.invalidate()`.
 */
function LoginPage() {
  const { returnTo } = Route.useSearch();
  const session = useSession();
  const router = useRouter();
  // Keyed on the user id: a session refetch that hands back a new object for the same user is not a
  // new sign-in.
  const userId = session.data?.user.id ?? null;

  useEffect(() => {
    if (userId === null) return;
    // Read after mount, never during render: the authorize params are not part of the route's
    // search schema, and reading `window` in render would differ between the server and hydration.
    const authorizeUrl = getOidcAuthorizeUrl();
    if (authorizeUrl !== null) navigateExternal(authorizeUrl);
    else void router.invalidate();
  }, [userId, router]);

  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <h1 className={styles.heading}>Log in to S/NC</h1>
        <LoginForm returnTo={returnTo} />
        <p className={styles.altLink}>
          Don&apos;t have an account?{" "}
          <Link
            to="/register"
            {...(returnTo !== undefined ? { search: { returnTo } } : {})}
          >
            Sign up
          </Link>
        </p>
      </div>
    </div>
  );
}
