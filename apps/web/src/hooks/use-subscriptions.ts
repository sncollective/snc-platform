import { useEffect, useState } from "react";

import type { UserSubscriptionWithPlan } from "@snc/shared";

import { useSession } from "../lib/auth.js";
import { fetchMySubscriptions } from "../lib/subscription.js";

// ── Private Constants ──

interface InFlightRequest {
  readonly promise: Promise<UserSubscriptionWithPlan[]>;
  readonly controller: AbortController;
  /** Mounted consumers waiting on this request. */
  subscribers: number;
}

/**
 * The in-flight `GET /api/subscriptions/mine` per signed-in user, shared by every mounted
 * consumer so a page that reads subscriptions in several places fires the request once. An entry
 * lives only as long as its request: it is dropped when the request settles (the next mount fetches
 * fresh data), and released and aborted once the last consumer goes away — on unmount or on a
 * sign-out — so nothing outlives the session it was fetched for.
 */
const inFlight = new Map<string, InFlightRequest>();

function acquireMySubscriptions(userId: string): Promise<UserSubscriptionWithPlan[]> {
  const existing = inFlight.get(userId);
  if (existing !== undefined) {
    existing.subscribers += 1;
    return existing.promise;
  }

  const controller = new AbortController();
  const promise = fetchMySubscriptions(controller.signal);
  const request: InFlightRequest = { promise, controller, subscribers: 1 };
  inFlight.set(userId, request);
  // Forget the entry on settle so a later mount starts a fresh request rather than reusing a result.
  void promise.then(
    () => {
      if (inFlight.get(userId) === request) inFlight.delete(userId);
    },
    () => {
      if (inFlight.get(userId) === request) inFlight.delete(userId);
    },
  );
  return promise;
}

function releaseMySubscriptions(userId: string): void {
  const request = inFlight.get(userId);
  if (request === undefined) return;
  request.subscribers -= 1;
  if (request.subscribers > 0) return;
  inFlight.delete(userId);
  request.controller.abort();
}

// ── Public API ──

/**
 * Fetches and returns the current user's subscriptions.
 * Returns an empty array when the user is not authenticated.
 * Silently ignores fetch errors — subscription status is supplementary.
 *
 * The request is keyed by user id and shared: every consumer mounted for the same user at the same
 * time (a page and the sections inside it) join one `GET /api/subscriptions/mine`, and a session
 * refetch that hands back a new object for the same user does not refetch.
 */
export function useSubscriptions(): readonly UserSubscriptionWithPlan[] {
  const session = useSession();
  const userId = session.data?.user.id ?? null;
  const [subscriptions, setSubscriptions] = useState<UserSubscriptionWithPlan[]>([]);

  useEffect(() => {
    if (userId === null) {
      setSubscriptions([]);
      return;
    }
    let cancelled = false;
    void acquireMySubscriptions(userId).then(
      (result) => {
        if (!cancelled) setSubscriptions(result);
      },
      () => {
        // Aborted on release, or the fetch failed — subscription status is supplementary
      },
    );
    return () => {
      cancelled = true;
      releaseMySubscriptions(userId);
    };
  }, [userId]);

  return subscriptions;
}
