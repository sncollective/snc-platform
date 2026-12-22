import { useEffect } from "react";

import { useRouter } from "@tanstack/react-router";

import { useSession } from "../lib/auth.js";

// ── Public API ──

/**
 * Keeps a guest page mounted and re-runs its route guards once a live session appears.
 *
 * The route's `beforeLoad` sends an already-signed-in visitor on, on the server and on every
 * navigation. This covers the remaining case, a session that appears while the page is open (a
 * sign-in in another tab): `router.invalidate()` re-runs the guards, which now see the session and
 * redirect. Keyed on the user id, so a session refetch that hands back a new object for the same
 * user does not re-run them. Nothing is ever hidden, so the server HTML paints at once and a
 * background session refetch cannot unmount a half-filled form.
 */
export function useGuestRedirect(): void {
  const session = useSession();
  const router = useRouter();
  const userId = session.data?.user.id ?? null;

  useEffect(() => {
    if (userId === null) return;
    void router.invalidate();
  }, [userId, router]);
}
