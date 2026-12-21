import { createFileRoute, redirect, useNavigate, Link } from "@tanstack/react-router";
import { useState } from "react";
import type React from "react";
import type { SubscriptionPlan } from "@snc/shared";

import { RouteErrorBoundary } from "../components/error/route-error-boundary.js";
import { ComingSoon } from "../components/coming-soon/coming-soon.js";
import { PlanCard } from "../components/subscription/plan-card.js";
import { fetchApiServer } from "../lib/api-server.js";
import { isFeatureEnabled, isMinimalLaunchMode } from "../lib/config.js";
import { usePlatformAuth } from "../hooks/use-platform-auth.js";
import { useCheckout } from "../hooks/use-checkout.js";
import errorStyles from "../styles/error-alert.module.css";
import pageHeadingStyles from "../styles/page-heading.module.css";
import styles from "./pricing.module.css";

export const Route = createFileRoute("/pricing")({
  beforeLoad: () => {
    if (isMinimalLaunchMode()) throw redirect({ to: "/" });
  },
  errorComponent: RouteErrorBoundary,
  loader: async (): Promise<SubscriptionPlan[]> => {
    if (!isFeatureEnabled("subscription")) return [];
    try {
      const data = (await fetchApiServer({
        data: "/api/subscriptions/plans?type=platform",
      })) as { plans: SubscriptionPlan[] };
      return data.plans;
    } catch {
      return [];
    }
  },
  head: () => ({
    meta: [
      { title: "Support & Pricing - S/NC" },
      { name: "description", content: "Support Signal to Noise Collective and help build an independent creator cooperative." },
      { property: "og:title", content: "Support & Pricing - S/NC" },
      { property: "og:description", content: "Support Signal to Noise Collective and help build an independent creator cooperative." },
      { property: "og:type", content: "website" },
    ],
    links: [{ rel: "canonical", href: "https://s-nc.org/pricing" }],
  }),
  component: PricingPage,
});

function PricingPage(): React.ReactElement {
  if (!isFeatureEnabled("subscription")) return <ComingSoon feature="subscription" />;

  const navigate = useNavigate();
  const plans = Route.useLoaderData();
  const { isAuthenticated, isSubscribed: isSubscribedToPlatform } = usePlatformAuth();
  const [error, setError] = useState<string | null>(null);

  const { checkoutLoading, handleCheckout } = useCheckout({
    onError: (message) => setError(message),
  });

  async function handleSubscribe(planId: string): Promise<void> {
    if (!isAuthenticated) {
      void navigate({ to: "/login" });
      return;
    }

    setError(null);
    await handleCheckout(planId);
  }

  return (
    <div className={styles.pricingPage}>
      <h1 className={pageHeadingStyles.heading}>Support the Collective</h1>
      <p className={styles.subheading}>
        We intend to grow a catalogue of interesting content like behind-the-scenes
        access and fan interactions as well as early access to events, releases,
        products, and promotions. In our startup phase, any support offered helps us
        build a solid foundation so that we can make the dream of an independent
        creator cooperative a reality.
      </p>

      {error !== null && (
        <div className={errorStyles.error} role="alert">
          {error}
        </div>
      )}

      {isSubscribedToPlatform ? (
        <div className={styles.subscribedBanner}>
          <p className={styles.subscribedText}>You're subscribed!</p>
          <Link to="/settings/subscriptions" className={styles.manageLink}>
            Manage subscriptions
          </Link>
        </div>
      ) : null}

      {plans.length === 0 ? (
        <p className={styles.status}>No plans available.</p>
      ) : (
        <div className={styles.planGrid}>
          {plans.map((plan) => (
            <PlanCard
              key={plan.id}
              plan={plan}
              onSubscribe={(planId) => void handleSubscribe(planId)}
              isSubscribed={isSubscribedToPlatform}
              isLoading={checkoutLoading}
            />
          ))}
        </div>
      )}

      <p className={styles.creatorNote}>
        Want to support a specific creator? Visit their page to subscribe.
      </p>
    </div>
  );
}
