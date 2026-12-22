import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import type React from "react";

import { RouteErrorBoundary } from "../components/error/route-error-boundary.js";
import { ContextShell } from "../components/layout/context-shell.js";
import { GOVERNANCE_NAV } from "../config/context-nav.js";
import { AccessDeniedError } from "../lib/errors.js";
import { buildLoginRedirect } from "../lib/return-to.js";
import { resolveRouteAuthState } from "../lib/route-auth.js";

export const Route = createFileRoute("/governance")({
  beforeLoad: async ({ context, location }) => {
    const { user, roles } = await resolveRouteAuthState(context);
    if (!user) throw redirect(buildLoginRedirect(location.pathname));
    if (!roles.includes("stakeholder")) throw new AccessDeniedError();
  },
  errorComponent: RouteErrorBoundary,
  component: GovernanceLayout,
});

function GovernanceLayout(): React.ReactElement {
  return (
    <ContextShell config={GOVERNANCE_NAV}>
      <Outlet />
    </ContextShell>
  );
}
