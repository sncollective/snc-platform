import type React from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { clsx } from "clsx/lite";

import type { FounderConfigResponse, SubscriptionPlan } from "@snc/shared";

import { usePlatformAuth } from "../../hooks/use-platform-auth.js";
import { useCheckout } from "../../hooks/use-checkout.js";
import { isFeatureEnabled } from "../../lib/config.js";

import buttonStyles from "../../styles/button.module.css";
import { LANDING_COPY } from "./landing-copy.js";
import styles from "./hero-section.module.css";

interface HeroSectionProps {
  readonly plans: readonly SubscriptionPlan[];
  /** Runtime Founder config; when Founder mode is on the CTA leads to `/pricing`, never to a fixed plan. */
  readonly founderConfig: FounderConfigResponse;
}

/**
 * Landing page hero with a CTA that adapts to auth/subscription state and enabled feature flags.
 * Logged out, the CTA is Flow 1: straight to `/pricing`, where the visitor picks a plan and is
 * then sent to `/register` with a return path. Logged in, it starts checkout for the first
 * platform plan unless Founder mode is on or no plan loaded, in which case it goes to `/pricing`.
 */
export function HeroSection({ plans, founderConfig }: HeroSectionProps): React.ReactElement {
  const navigate = useNavigate();
  const { isAuthenticated, isSubscribed } = usePlatformAuth();
  const platformPlanId: string | undefined = plans[0]?.id;

  const subscriptionEnabled = isFeatureEnabled("subscription");

  const { checkoutLoading, handleCheckout } = useCheckout({
    onError: () => void navigate({ to: "/pricing" }),
  });

  async function handlePrimaryCta(): Promise<void> {
    if (isSubscribed) {
      void navigate({ to: "/feed" });
      return;
    }

    if (!isAuthenticated) {
      void navigate({ to: "/pricing" });
      return;
    }

    // Authenticated but not subscribed: Founder mode has no fixed plan to check out, and
    // neither does an empty plan list, so both land on the pricing page.
    if (founderConfig.enabled || platformPlanId === undefined) {
      void navigate({ to: "/pricing" });
      return;
    }

    await handleCheckout(platformPlanId);
  }

  const underConstruction = !subscriptionEnabled;

  const primaryAction = subscriptionEnabled
    ? isSubscribed
      ? (
        <Link to="/feed" className={clsx(buttonStyles.primaryButton, styles.primaryCta)}>
          {LANDING_COPY.hero.primaryCta.explore}
        </Link>
      )
      : (
        <button
          type="button"
          className={clsx(buttonStyles.primaryButton, styles.primaryCta)}
          disabled={checkoutLoading}
          onClick={() => void handlePrimaryCta()}
        >
          {checkoutLoading
            ? LANDING_COPY.hero.primaryCta.loading
            : LANDING_COPY.hero.primaryCta.subscribe}
        </button>
      )
    : null;

  const secondaryAction = (
    <Link to="/feed" className={styles.secondaryCta}>
      {LANDING_COPY.hero.secondaryCta}
    </Link>
  );

  return (
    <section className={styles.hero}>
      <div className={styles.inner}>
        <h1 className={styles.heading}>{LANDING_COPY.hero.heading}</h1>
        <div className={styles.rule} aria-hidden="true" />
        {underConstruction ? (
          <>
            <p className={styles.constructionNote}>
              {LANDING_COPY.hero.constructionNote}
            </p>
            <div className={styles.actions}>
              <span className={styles.comingSoonBadge}>
                {LANDING_COPY.hero.comingSoonBadge}
              </span>
            </div>
          </>
        ) : (
          <>
            <p className={styles.subheading}>
              {LANDING_COPY.hero.subheading}
            </p>
            <div className={styles.actions}>
              {primaryAction}
              {secondaryAction}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
