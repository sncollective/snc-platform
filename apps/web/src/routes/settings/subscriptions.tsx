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
import { fetchAuthStateServer } from "../../lib/api-server.js";
import { useAuthExtras } from "../../lib/auth.js";
import { isFeatureEnabled } from "../../lib/config.js";
import { fetchMyFounder, updateMyFounderPreference } from "../../lib/founder.js";
import { buildLoginRedirect } from "../../lib/return-to.js";
import {
  fetchMySubscriptions,
  cancelSubscription,
} from "../../lib/subscription.js";
import errorStyles from "../../styles/error-alert.module.css";
import listingStyles from "../../styles/listing-page.module.css";
import settingsStyles from "../../styles/settings-page.module.css";
import styles from "./subscriptions.module.css";

export const Route = createFileRoute("/settings/subscriptions")({
  beforeLoad: async ({ location }) => {
    // The feature flag closes this page to everyone but Founder Supporters, who keep their
    // preference editor and history whatever the subscription flag or runtime switch say.
    const authState = await fetchAuthStateServer();
    if (!isFeatureEnabled("subscription") && !authState.isFounder) throw redirect({ to: "/" });

    if (!authState.user) {
      throw redirect(buildLoginRedirect(location.pathname));
    }
  },
  errorComponent: RouteErrorBoundary,
  head: () => ({ meta: [{ title: "Subscriptions — S/NC" }] }),
  component: SubscriptionManagementPage,
});

function SubscriptionManagementPage(): React.ReactElement {
  const subscriptionEnabled = isFeatureEnabled("subscription");
  const { isFounder } = useAuthExtras();
  const [founderMe, setFounderMe] = useState<FounderMeResponse | null>(null);
  const [founderError, setFounderError] = useState<string | null>(null);
  const [subscriptions, setSubscriptions] = useState<UserSubscriptionWithPlan[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cancelingId, setCancelingId] = useState<string | null>(null);

  useEffect(() => {
    if (!isFounder) return;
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
  }, [isFounder]);

  useEffect(() => {
    if (!subscriptionEnabled) {
      setIsLoading(false);
      return;
    }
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
  }, [subscriptionEnabled]);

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
            />
          )}
        </section>
      )}
    </div>
  );
}
