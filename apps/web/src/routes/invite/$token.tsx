import { createFileRoute, Link, notFound, redirect, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import type React from "react";

import type { ValidateInviteResponse } from "@snc/shared";

import { RouteErrorBoundary } from "../../components/error/route-error-boundary.js";
import { fetchApiServer } from "../../lib/api-server.js";
import { isApiServerError } from "../../lib/errors.js";
import { apiMutate } from "../../lib/fetch-utils.js";
import { buildLoginRedirect } from "../../lib/return-to.js";
import { resolveRouteAuthState } from "../../lib/route-auth.js";
import formStyles from "../../styles/form.module.css";
import styles from "./invite.module.css";

const DESCRIPTION =
  "Accept your invite to set up a creator profile or join a creator team on S/NC.";

// ── Route ──

export const Route = createFileRoute("/invite/$token")({
  beforeLoad: async ({ context, location }) => {
    const authState = await resolveRouteAuthState(context);
    if (!authState.user) {
      throw redirect(buildLoginRedirect(location.pathname));
    }
  },
  errorComponent: RouteErrorBoundary,
  notFoundComponent: InviteNotFound,
  head: () => ({
    meta: [
      { title: "Accept Invite — S/NC" },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: "Accept Invite — S/NC" },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
    ],
  }),
  loader: async ({ params }) => {
    try {
      const invite = await fetchApiServer({
        data: `/api/invites/${encodeURIComponent(params.token)}`,
      }) as ValidateInviteResponse;
      return { invite, token: params.token };
    } catch (error) {
      // The API answers invalid, expired and already-used tokens with the same
      // non-enumerating 404, so all three render the same guidance instead of a 500.
      if (isApiServerError(error) && error.statusCode === 404) throw notFound();
      throw error;
    }
  },
  component: AcceptInvitePage,
});

// ── Not Found ──

/**
 * Guidance for a token the API refuses. The API never says whether an invite was invalid,
 * expired or already used, so the page does not claim to know either.
 */
function InviteNotFound(): React.ReactElement {
  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <h1>Invite invalid or expired</h1>
        <p>This invite link is invalid, has expired, or was already used.</p>
        <p>
          Ask the person who invited you for a new link, or{" "}
          <Link to="/">go to the home page</Link>.
        </p>
      </div>
    </div>
  );
}

// ── Component ──

function AcceptInvitePage(): React.ReactElement {
  const { invite, token } = Route.useLoaderData();
  const navigate = useNavigate();
  const [isAccepting, setIsAccepting] = useState(false);
  const [error, setError] = useState("");

  const handleAccept = async (): Promise<void> => {
    setIsAccepting(true);
    setError("");

    try {
      const result = await apiMutate<{ type: string; creatorId: string }>(
        `/api/invites/${encodeURIComponent(token)}/accept`,
        { method: "POST" },
      );

      if (result.type === "creator_owner") {
        void navigate({ to: `/creators/${result.creatorId}/manage/settings` });
      } else {
        void navigate({ to: `/creators/${result.creatorId}/manage` });
      }
    } catch {
      setError("Failed to accept invite. It may have expired.");
    } finally {
      setIsAccepting(false);
    }
  };

  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <h1>
          {invite.type === "creator_owner"
            ? "Create Your Creator Profile"
            : "Join a Creator Team"}
        </h1>

        {invite.type === "creator_owner" && (
          <p>
            You've been invited to set up{" "}
            <strong>{(invite.payload as { displayName: string }).displayName}</strong>{" "}
            as a creator on S/NC.
          </p>
        )}

        {invite.type === "team_member" && (
          <p>
            You've been invited to join a creator team as a{" "}
            <strong>{(invite.payload as { role: string }).role}</strong>.
          </p>
        )}

        <div
          className={formStyles.serverError}
          role={error ? "alert" : undefined}
          aria-live="polite"
          style={error ? undefined : { visibility: "hidden" }}
        >
          {error || "\u00A0"}
        </div>

        <button
          type="button"
          className={formStyles.submitButton}
          onClick={() => { void handleAccept(); }}
          disabled={isAccepting}
        >
          {isAccepting ? "Accepting..." : "Accept Invite"}
        </button>
      </div>
    </div>
  );
}
