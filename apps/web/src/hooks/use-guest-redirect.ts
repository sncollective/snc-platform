import { useEffect, useRef } from "react";

import { useNavigate } from "@tanstack/react-router";

import { useSession } from "../lib/auth.js";
import { parseReturnToTarget } from "../lib/return-to.js";

// ── Public API ──

/**
 * Returns true if the page should render (user is not authenticated).
 * Returns false (and triggers redirect) if user is already authenticated.
 *
 * `returnTo` is the validated path an authenticated visitor is sent to. It defaults to `/feed`
 * and is parsed with `parseReturnToTarget`, so a value carrying a query string keeps it.
 *
 * Once confirmed as guest, stays true even during session refetch flickers
 * (e.g. window focus) to prevent unmounting page content.
 */
export function useGuestRedirect(returnTo?: string | undefined): boolean {
  const session = useSession();
  const navigate = useNavigate();
  const confirmedGuest = useRef(false);

  useEffect(() => {
    if (session.data) {
      void navigate(parseReturnToTarget(returnTo));
    }
  }, [session.data, navigate, returnTo]);

  if (!session.isPending && !session.data) {
    confirmedGuest.current = true;
  }

  return confirmedGuest.current;
}
