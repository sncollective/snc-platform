import { createFileRoute, redirect, useNavigate, Link } from "@tanstack/react-router";
import { useState } from "react";
import type React from "react";

import type { FounderConfigResponse, SubscriptionPlan, SubscriptionStatus } from "@snc/shared";
import { FounderConfigResponseSchema } from "@snc/shared";

import { ComingSoon } from "../components/coming-soon/coming-soon.js";
import { useAuthExtras } from "../contexts/auth-extras-context.js";
import { RouteErrorBoundary } from "../components/error/route-error-boundary.js";
import { MailingListSignupForm } from "../components/landing/mailing-list-signup-form.js";
import {
  FIXED_PLAN_SUBHEADING,
  FOUNDER_BADGE_NOTE,
  FOUNDER_STARTUP_COPY,
} from "../components/subscription/founder-copy.js";
import { FounderCheckoutCard } from "../components/subscription/founder-checkout-card.js";
import { PlanCard } from "../components/subscription/plan-card.js";
import { fetchApiServer } from "../lib/api-server.js";
import { isFeatureEnabled, isMinimalLaunchMode } from "../lib/config.js";
import { DISABLED_FOUNDER_CONFIG } from "../lib/founder.js";
import { useCheckout } from "../hooks/use-checkout.js";
import { usePlatformAuth } from "../hooks/use-platform-auth.js";
import { useSubscriptions } from "../hooks/use-subscriptions.js";
import errorStyles from "../styles/error-alert.module.css";
import pageHeadingStyles from "../styles/page-heading.module.css";
import styles from "./pricing.module.css";

// ── Private Constants ──

const DESCRIPTION =
  "Support Signal to Noise Collective and help build an independent creator cooperative.";

/** A platform subscription in one of these states refuses a second monthly subscription. */
const BLOCKING_PLATFORM_STATUSES: ReadonlySet<SubscriptionStatus> = new Set([
  "active",
  "past_due",
  "incomplete",
]);

// ── Types ──

interface PricingLoaderData {
  readonly plans: SubscriptionPlan[];
  readonly founderConfig: FounderConfigResponse;
}

// ── Private Helpers ──

/** Each source degrades on its own, so a failing one never takes the page down with it. */
const loadPlans = async (): Promise<SubscriptionPlan[]> => {
  try {
    const data = (await fetchApiServer({ data: "/api/subscriptions/plans?type=platform" })) as {
      plans: SubscriptionPlan[];
    };
    return data.plans;
  } catch {
    return [];
  }
};

const loadFounderConfig = async (): Promise<FounderConfigResponse> => {
  try {
    const data = await fetchApiServer({ data: "/api/subscriptions/founder/config" });
    const parsed = FounderConfigResponseSchema.safeParse(data);
    return parsed.success ? parsed.data : DISABLED_FOUNDER_CONFIG;
  } catch {
    return DISABLED_FOUNDER_CONFIG;
  }
};

// ── Route ──

export const Route = createFileRoute("/pricing")({
  beforeLoad: () => {
    if (isMinimalLaunchMode()) throw redirect({ to: "/" });
  },
  errorComponent: RouteErrorBoundary,
  loader: async (): Promise<PricingLoaderData> => {
    if (!isFeatureEnabled("subscription")) {
      return { plans: [], founderConfig: DISABLED_FOUNDER_CONFIG };
    }
    const [plans, founderConfig] = await Promise.all([loadPlans(), loadFounderConfig()]);
    return { plans, founderConfig };
  },
  head: () => ({
    meta: [
      { title: "Support & Pricing - S/NC" },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: "Support & Pricing - S/NC" },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
    ],
    links: [{ rel: "canonical", href: "https://s-nc.org/pricing" }],
  }),
  component: PricingPage,
});

/**
 * The flag decides between two static views before any hook runs, so each view owns its own
 * hooks and neither can violate the Rules of Hooks.
 */
function PricingPage(): React.ReactElement {
  if (!isFeatureEnabled("subscription")) return <PricingFlagOffView />;
  return <PricingActiveView />;
}

/**
 * Rendered when `VITE_FEATURE_SUBSCRIPTION` is off: the standard Coming Soon page, then the
 * mailing-list signup so a direct visitor can still hear when subscriptions open. This view
 * adds no "Coming Soon" wording of its own; the feature-gate e2e spec matches that string.
 */
function PricingFlagOffView(): React.ReactElement {
  return (
    <div className={styles.pricingPage}>
      <ComingSoon feature="subscription" />
      <section className={styles.mailingListSection} aria-labelledby="pricing-stay-in-the-loop">
        <h2 id="pricing-stay-in-the-loop" className={styles.sectionHeading}>
          Stay in the loop
        </h2>
        <p className={styles.sectionText}>
          Subscriptions are not open yet. Leave your name and email and we will let you know
          when they are.
        </p>
        <MailingListSignupForm />
      </section>
    </div>
  );
}

/**
 * Rendered when the subscription flag is on. The runtime Founder config decides between the
 * pay-what-you-want Founder card (fixed plans hidden) and the fixed platform plans; the
 * mailing-list fallback follows in both modes.
 */
function PricingActiveView(): React.ReactElement {
  const { plans, founderConfig } = Route.useLoaderData();
  const navigate = useNavigate();
  // Both hooks read subscriptions; the shared request behind the hook keeps that to one fetch.
  const { isAuthenticated, isSubscribed: isSubscribedToPlatform } = usePlatformAuth();
  const subscriptions = useSubscriptions();
  const { isFounder } = useAuthExtras();
  const [error, setError] = useState<string | null>(null);

  const { checkoutLoading, handleCheckout } = useCheckout({
    onError: (message) => setError(message),
  });

  const monthlyBlocked = subscriptions.some(
    (sub) => sub.plan.type === "platform" && BLOCKING_PLATFORM_STATUSES.has(sub.status),
  );

  async function handleSubscribe(planId: string): Promise<void> {
    if (!isAuthenticated) {
      void navigate({ to: "/register", search: { returnTo: "/pricing" } });
      return;
    }

    setError(null);
    await handleCheckout(planId);
  }

  return (
    <div className={styles.pricingPage}>
      <h1 className={pageHeadingStyles.heading}>Support the Collective</h1>

      {founderConfig.enabled ? (
        <>
          <p className={styles.subheading}>{FOUNDER_STARTUP_COPY}</p>
          <p className={styles.badgeNote}>{FOUNDER_BADGE_NOTE}</p>
          <FounderCheckoutCard
            config={founderConfig}
            isAuthenticated={isAuthenticated}
            isFounder={isFounder}
            monthlyBlocked={monthlyBlocked}
          />
        </>
      ) : (
        <>
          <p className={styles.subheading}>{FIXED_PLAN_SUBHEADING}</p>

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
        </>
      )}

      <section className={styles.mailingListSection} aria-labelledby="pricing-not-ready">
        <h2 id="pricing-not-ready" className={styles.sectionHeading}>
          Not ready to subscribe?
        </h2>
        <p className={styles.sectionText}>
          That&apos;s fine. Join our mailing list and we&apos;ll keep you posted as the
          collective grows.
        </p>
        <MailingListSignupForm />
      </section>
    </div>
  );
}
