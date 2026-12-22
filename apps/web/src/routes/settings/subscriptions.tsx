import { createFileRoute, redirect } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import type React from "react";
import type {
  FounderMeResponse,
  FounderPreferenceRead,
  UpdateFounderPreferenceRequest,
  UserSubscriptionWithPlan,
} from "@snc/shared";

import { RouteErrorBoundary } from "../../components/error/route-error-boundary.js";
import { FounderSupporterCard } from "../../components/subscription/founder-supporter-card.js";
import { SubscriptionList } from "../../components/subscription/subscription-list.js";
import { useAuthExtras } from "../../contexts/auth-extras-context.js";
import { fetchApiServer } from "../../lib/api-server.js";
import { isFeatureEnabled } from "../../lib/config.js";
import { fetchMyFounder, updateMyFounderPreference } from "../../lib/founder.js";
import { buildLoginRedirect } from "../../lib/return-to.js";
import { resolveRouteAuthState } from "../../lib/route-auth.js";
import {
  fetchMySubscriptions,
  cancelSubscription,
} from "../../lib/subscription.js";
import errorStyles from "../../styles/error-alert.module.css";
import listingStyles from "../../styles/listing-page.module.css";
import settingsStyles from "../../styles/settings-page.module.css";
import styles from "./subscriptions.module.css";

// ── Types ──

export interface SubscriptionsLoaderData {
  /** The signed-in Founder's status and history; `null` when the user is not a Founder or the fetch failed. */
  readonly founderMe: FounderMeResponse | null;
  /** The user's subscriptions; `null` while the feature is off or when the fetch failed. */
  readonly subscriptions: UserSubscriptionWithPlan[] | null;
}

// ── Private Helpers ──

/** Each source degrades on its own, so a failed one never takes the page down: the client fetches instead. */
const loadFounderMe = async (): Promise<FounderMeResponse | null> => {
  try {
    return (await fetchApiServer({ data: "/api/me/founder" })) as FounderMeResponse;
  } catch {
    return null;
  }
};

const loadSubscriptions = async (): Promise<UserSubscriptionWithPlan[] | null> => {
  try {
    const data = (await fetchApiServer({ data: "/api/subscriptions/mine" })) as {
      subscriptions: UserSubscriptionWithPlan[];
    };
    return data.subscriptions;
  } catch {
    return null;
  }
};

// ── Route ──

export const Route = createFileRoute("/settings/subscriptions")({
  beforeLoad: async ({ context, location }) => {
    // The feature flag closes this page to everyone but Founder Supporters, who keep their
    // preference editor and history whatever the subscription flag or runtime switch say.
    const authState = await resolveRouteAuthState(context);
    if (!isFeatureEnabled("subscription") && !authState.isFounder) throw redirect({ to: "/" });

    if (!authState.user) {
      throw redirect(buildLoginRedirect(location.pathname));
    }
    return { authState };
  },
  errorComponent: RouteErrorBoundary,
  head: () => ({ meta: [{ title: "Subscriptions — S/NC" }] }),
  // Loaded on the server so a Founder's card and the recurring list render with the page instead
  // of appearing after hydration and pushing the layout down.
  loader: async ({ context }): Promise<SubscriptionsLoaderData> => {
    const authState = await resolveRouteAuthState(context);
    const [founderMe, subscriptions] = await Promise.all([
      authState.isFounder ? loadFounderMe() : null,
      isFeatureEnabled("subscription") ? loadSubscriptions() : null,
    ]);
    return { founderMe, subscriptions };
  },
  component: SubscriptionManagementPage,
});

function SubscriptionManagementPage(): React.ReactElement {
  const subscriptionEnabled = isFeatureEnabled("subscription");
  const { isFounder } = useAuthExtras();
  const { founderMe: loadedFounderMe, subscriptions: loadedSubscriptions } = Route.useLoaderData();
  const [founderMe, setFounderMe] = useState<FounderMeResponse | null>(loadedFounderMe);
  const [founderError, setFounderError] = useState<string | null>(null);
  const [subscriptions, setSubscriptions] = useState<UserSubscriptionWithPlan[]>(loadedSubscriptions ?? []);
  // Only a source the server could not load is fetched on the client; a loaded one never reloads.
  const [isLoading, setIsLoading] = useState(subscriptionEnabled && loadedSubscriptions === null);
  const [error, setError] = useState<string | null>(null);
  const [cancelingId, setCancelingId] = useState<string | null>(null);

  useEffect(() => {
    if (!isFounder || loadedFounderMe !== null) return;
    const controller = new AbortController();

    async function load(): Promise<void> {
      try {
        const me = await fetchMyFounder(undefined, controller.signal);
        if (!controller.signal.aborted) setFounderMe(me);
      } catch {
        if (!controller.signal.aborted) setFounderError("Failed to load your Founder status");
      }
    }

    void load();

    return () => controller.abort();
  }, [isFounder, loadedFounderMe]);

  useEffect(() => {
    if (!subscriptionEnabled || loadedSubscriptions !== null) return;
    let cancelled = false;

    async function load(): Promise<void> {
      try {
        const result = await fetchMySubscriptions();
        if (!cancelled) setSubscriptions(result);
      } catch {
        if (!cancelled) setError("Failed to load subscriptions");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [subscriptionEnabled, loadedSubscriptions]);

  const handleCancel = async (subscriptionId: string): Promise<void> => {
    const confirmed = window.confirm(
      "Are you sure you want to cancel this subscription? " +
        "You will retain access until the end of your current billing period.",
    );
    if (!confirmed) return;

    setCancelingId(subscriptionId);
    setError(null);

    try {
      const updated = await cancelSubscription(subscriptionId);
      setSubscriptions((prev) =>
        prev.map((sub) => (sub.id === updated.id ? updated : sub)),
      );
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Failed to cancel subscription",
      );
    } finally {
      setCancelingId(null);
    }
  };

  const handleSavePreference = async (
    preference: UpdateFounderPreferenceRequest,
  ): Promise<FounderPreferenceRead> => {
    const result = await updateMyFounderPreference(preference);
    setFounderMe((prev) => (prev === null ? prev : { ...prev, preference: result.preference }));
    return result.preference;
  };

  return (
    <div className={settingsStyles.page}>
      <h1 className={listingStyles.heading}>My Subscriptions</h1>

      {isFounder && founderMe !== null && (
        <FounderSupporterCard me={founderMe} onSave={handleSavePreference} />
      )}
      {founderError !== null && (
        <div className={errorStyles.error} role="alert">
          {founderError}
        </div>
      )}

      {subscriptionEnabled && (
        <section className={styles.section} aria-labelledby="recurring-subscriptions-heading">
          <h2 id="recurring-subscriptions-heading" className={styles.sectionHeading}>
            Recurring subscriptions
          </h2>

          {error !== null && (
            <div className={errorStyles.error} role="alert">
              {error}
            </div>
          )}

          {isLoading ? (
            <p className={listingStyles.status}>Loading subscriptions...</p>
          ) : (
            <SubscriptionList
              subscriptions={subscriptions}
              onCancel={handleCancel}
              cancelingId={cancelingId}
            />
          )}
        </section>
      )}
    </div>
  );
}
