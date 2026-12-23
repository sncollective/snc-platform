import type React from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { clsx } from "clsx/lite";
import type { FounderConfigResponse, SubscriptionPlan } from "@snc/shared";

import { usePlatformAuth } from "../../hooks/use-platform-auth.js";
import { useCheckout } from "../../hooks/use-checkout.js";
import buttonStyles from "../../styles/button.module.css";
import sectionStyles from "../../styles/landing-section.module.css";
import {
  FIXED_PLAN_SUBHEADING,
  FOUNDER_CTA_LABEL,
  FOUNDER_HIGHLIGHTS,
  FOUNDER_STARTUP_COPY,
} from "../subscription/founder-copy.js";
import { PlanCard } from "../subscription/plan-card.js";
import styles from "./landing-pricing.module.css";

// ── Public API ──

interface LandingPricingProps {
  readonly plans: readonly SubscriptionPlan[];
  /** Runtime Founder config; when on, the fixed plans give way to the Founder offer. */
  readonly founderConfig: FounderConfigResponse;
}

/**
 * Landing pricing section. While Founder mode is on it shows the startup-phase Founder copy
 * with one call to action to `/pricing`, laid out as a horizontal strip (copy on the left; a framed
 * action well holding the call to action and the offer's three highlights on the right) that stacks
 * on phones; otherwise the fixed plans with a checkout CTA or the subscribed state. Expects to sit
 * under the page's `h1`; its own heading is an `h2`.
 */
export function LandingPricing({ plans, founderConfig }: LandingPricingProps): React.ReactElement {
  const navigate = useNavigate();
  const { isAuthenticated, isSubscribed: isSubscribedToPlatform } = usePlatformAuth();

  const { checkoutLoading, handleCheckout } = useCheckout();

  async function handleSubscribe(planId: string): Promise<void> {
    if (!isAuthenticated) {
      void navigate({ to: "/pricing" });
      return;
    }

    await handleCheckout(planId);
  }

  const subscribedBanner = (
    <div className={styles.subscribedBanner}>
      <p className={styles.subscribedText}>You're subscribed!</p>
      <Link to="/feed" className={styles.subscribedLink}>
        Explore content
      </Link>
    </div>
  );

  return (
    <section
      className={clsx(
        sectionStyles.section,
        styles.sectionElevated,
        founderConfig.enabled && styles.split,
      )}
    >
      {founderConfig.enabled ? (
        // Founder startup mode: a horizontal strip. The heading and copy hug the spine on the left
        // at a readable measure under a short accent rule, and a framed action well on the right holds
        // the single call to action over the offer's three factual highlights. A subscriber sees the
        // banner in the well instead: the call to action and highlights would both be redundant.
        <>
          <div className={styles.splitCopy}>
            <h2 className={clsx(sectionStyles.heading, styles.splitHeading)}>Support the Collective</h2>
            <div className={styles.splitRule} aria-hidden="true" />
            <p className={styles.splitText}>{FOUNDER_STARTUP_COPY}</p>
          </div>
          <div className={styles.splitAction}>
            {isSubscribedToPlatform ? (
              subscribedBanner
            ) : (
              <>
                <Link to="/pricing" className={clsx(buttonStyles.primaryButtonLink, styles.splitCta)}>
                  {FOUNDER_CTA_LABEL}
                </Link>
                <ul className={styles.highlights} aria-label="Founder Supporter highlights">
                  {FOUNDER_HIGHLIGHTS.map((highlight) => (
                    <li key={highlight}>{highlight}</li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </>
      ) : (
        <>
          <h2 className={clsx(sectionStyles.heading, styles.headingCenter)}>Support the Collective</h2>
          <p className={styles.subheading}>{FIXED_PLAN_SUBHEADING}</p>
          {plans.length === 0 ? (
            <p className={clsx(sectionStyles.loading, styles.loading)}>Membership plans coming soon.</p>
          ) : isSubscribedToPlatform ? (
            subscribedBanner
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
          <Link to="/pricing" className={styles.learnMore}>
            Learn more about pricing →
          </Link>
        </>
      )}
    </section>
  );
}
