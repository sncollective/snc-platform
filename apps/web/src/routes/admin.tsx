import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import type React from "react";

import { RouteErrorBoundary } from "../components/error/route-error-boundary.js";
import { ContextShell } from "../components/layout/context-shell.js";
import { ADMIN_NAV } from "../config/context-nav.js";
import { fetchAuthStateServer } from "../lib/api-server.js";
import { AccessDeniedError } from "../lib/errors.js";
import { buildLoginRedirect } from "../lib/return-to.js";

const ADMIN_DESCRIPTION =
  "Platform administration on S/NC: users and their roles, creators, playout channels and simulcast destinations.";

export const Route = createFileRoute("/admin")({
  beforeLoad: async ({ location }) => {
    const { user, roles } = await fetchAuthStateServer();
    if (!user) throw redirect(buildLoginRedirect(location.pathname));
    if (!roles.includes("admin")) throw new AccessDeniedError();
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
  return (
    <ContextShell config={ADMIN_NAV}>
      <Outlet />
    </ContextShell>
  );
}
