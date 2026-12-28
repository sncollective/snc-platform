import { createFileRoute, Link, Outlet, redirect } from "@tanstack/react-router";
import type React from "react";

import { RouteErrorBoundary } from "../components/error/route-error-boundary.js";
import { ContextShell } from "../components/layout/context-shell.js";
import { Button } from "../components/ui/button.js";
import { ADMIN_NAV } from "../config/context-nav.js";
import { AccessDeniedError } from "../lib/errors.js";
import { buildLoginRedirect } from "../lib/return-to.js";
import { resolveRouteAuthState } from "../lib/route-auth.js";

const ADMIN_DESCRIPTION =
  "Platform administration on S/NC: users and their roles, creators, playout channels and simulcast destinations.";

export const Route = createFileRoute("/admin")({
  beforeLoad: async ({ context, location }) => {
    const authState = await resolveRouteAuthState(context);
    if (!authState.user) throw redirect(buildLoginRedirect(location.pathname));
    if (!authState.roles.includes("admin")) throw new AccessDeniedError();
    return { adminMfaRequired: authState.adminMfaRequired };
  },
  errorComponent: RouteErrorBoundary,
  head: () => ({
    meta: [
      { title: "Admin — S/NC" },
      { name: "description", content: ADMIN_DESCRIPTION },
      { property: "og:title", content: "Admin — S/NC" },
      { property: "og:description", content: ADMIN_DESCRIPTION },
      { property: "og:type", content: "website" },
    ],
  }),
  component: AdminLayout,
});

function AdminLayout(): React.ReactElement {
  const { adminMfaRequired } = Route.useRouteContext();

  return (
    <ContextShell config={ADMIN_NAV}>
      {adminMfaRequired ? (
        <section role="region" aria-labelledby="admin-mfa-heading">
          <h1 id="admin-mfa-heading">Two-factor authentication required for admin access</h1>
          <p>
            This environment requires administrators to enroll an authenticator app before viewing
            or changing platform admin resources. Your account can still access Settings to finish
            setup now.
          </p>
          <Button asChild>
            <Link to="/settings">Set up two-factor authentication in Settings</Link>
          </Button>
        </section>
      ) : (
        <Outlet />
      )}
    </ContextShell>
  );
}
