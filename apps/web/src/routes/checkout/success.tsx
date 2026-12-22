import { createFileRoute, redirect, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import type React from "react";

import type { FounderContribution, UserSubscriptionWithPlan } from "@snc/shared";
import { z } from "zod/mini";

import { RouteErrorBoundary } from "../../components/error/route-error-boundary.js";
import { isFeatureEnabled } from "../../lib/config.js";
import { formatPrice } from "../../lib/format.js";
import { fetchMyFounder } from "../../lib/founder.js";
import { buildLoginRedirect } from "../../lib/return-to.js";
import { resolveRouteAuthState } from "../../lib/route-auth.js";
import { fetchMySubscriptions } from "../../lib/subscription.js";
import buttonStyles from "../../styles/button.module.css";
import pageHeadingStyles from "../../styles/page-heading.module.css";
import styles from "./success.module.css";

const MAX_POLL_ATTEMPTS = 5;
const POLL_INTERVAL_MS = 2000;
const FOUNDER_KIND = "founder";
const DESCRIPTION =
  "Your S/NC subscription checkout. This page confirms your payment and shows the plan you have access to.";

// ── Private Helpers ──

/** Whether the raw query string names a Founder checkout; read before `validateSearch` runs. */
const isFounderCheckout = (searchStr: string): boolean =>
  new URLSearchParams(searchStr).get("kind") === FOUNDER_KIND;

// ── Route ──

export const Route = createFileRoute("/checkout/success")({
  validateSearch: z.object({
    kind: z.optional(z.string()),
    cadence: z.optional(z.string()),
    session_id: z.optional(z.string()),
  }),
  beforeLoad: async ({ context, location }) => {
    // A Founder return stays open whatever the subscription flag says, and a Founder always
    // has a page to come back to.
    const founderReturn = isFounderCheckout(location.searchStr);
    const authState = await resolveRouteAuthState(context);
    if (!isFeatureEnabled("subscription") && !authState.isFounder && !founderReturn) {
      throw redirect({ to: "/" });
    }

    if (!authState.user) {
      // The query carries the correlation, so the whole location survives the login round trip.
      throw redirect(buildLoginRedirect(location.pathname + location.searchStr));
    }
  },
  errorComponent: RouteErrorBoundary,
  head: () => ({
    meta: [
      { title: "Checkout — S/NC" },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: "Checkout — S/NC" },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
    ],
  }),
  component: CheckoutSuccessPage,
});

/** Whether the search names a Stripe session to correlate the return against. */
const hasSessionId = (sessionId: string | undefined): boolean => sessionId !== undefined && sessionId !== "";

/** The search decides which confirmation renders; each owns its own polling. */
function CheckoutSuccessPage(): React.ReactElement {
  const search = Route.useSearch();
  if (search.kind === FOUNDER_KIND) {
    return <FounderCheckoutSuccess sessionId={search.session_id} cadence={search.cadence} />;
  }
  return <SubscriptionCheckoutSuccess />;
}

// ── Founder ──

/**
 * Confirms the exact Founder contribution this return came from: `GET /api/me/founder?sessionId=`
 * is polled until the webhook has recorded the payment (or the attempts run out), so both a
 * first-time and a repeat monthly or one-time completion name the right amount. A missing or
 * empty `session_id` has nothing to correlate, so the page skips the poll and shows the calm
 * fallback instead of asking the API for a session it cannot identify.
 */
function FounderCheckoutSuccess({
  sessionId,
  cadence,
}: {
  readonly sessionId: string | undefined;
  readonly cadence: string | undefined;
}): React.ReactElement {
  const [contribution, setContribution] = useState<FounderContribution | null>(null);
  // Nothing to correlate means nothing to wait for: the calm fallback renders from the first frame
  // instead of a spinner that the effect below immediately replaces.
  const [isLoading, setIsLoading] = useState(hasSessionId(sessionId));
  const pollCountRef = useRef(0);

  useEffect(() => {
    if (!hasSessionId(sessionId)) return;
    let cancelled = false;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    async function poll(): Promise<void> {
      try {
        const me = await fetchMyFounder(sessionId);
        if (cancelled) return;
        const matched = me.matchedContribution ?? null;
        if (matched !== null || pollCountRef.current >= MAX_POLL_ATTEMPTS) {
          setContribution(matched);
          setIsLoading(false);
          return;
        }

        pollCountRef.current += 1;
        timeoutId = setTimeout(() => {
          if (!cancelled) void poll();
        }, POLL_INTERVAL_MS);
      } catch {
        if (!cancelled) setIsLoading(false);
      }
    }

    void poll();
    return () => {
      cancelled = true;
      if (timeoutId !== null) clearTimeout(timeoutId);
    };
  }, [sessionId]);

  const settingsLink = (
    <Link to="/settings/subscriptions" className={buttonStyles.primaryButtonLink}>
      View or change your preference
    </Link>
  );

  if (isLoading) {
    return (
      <div className={styles.successPage}>
        <h1 className={pageHeadingStyles.heading}>Processing your contribution...</h1>
        <p className={styles.message}>
          This may take a moment. Please wait while we confirm your support.
        </p>
        <div className={styles.spinner} aria-label="Loading" />
      </div>
    );
  }

  if (contribution !== null) {
    return (
      <div className={styles.successPage}>
        <h1 className={pageHeadingStyles.heading}>Thank you, Founder!</h1>
        <p className={styles.message}>
          Your {contribution.cadence === "monthly" ? "monthly" : "one-time"} contribution of{" "}
          <strong>{formatPrice(contribution.amountCents)}</strong> is confirmed.
        </p>
        <div className={styles.links}>
          {settingsLink}
          <Link to="/feed" className={styles.secondaryLink}>
            Browse Feed
          </Link>
        </div>
      </div>
    );
  }

  const cadenceLabel =
    cadence === "monthly" ? "monthly" : cadence === "one_time" ? "one-time" : "";

  return (
    <div className={styles.successPage}>
      <h1 className={pageHeadingStyles.heading}>Thank you for your support!</h1>
      <p className={styles.message}>
        Your {cadenceLabel !== "" ? `${cadenceLabel} contribution` : "contribution"} is being
        processed. It may take a minute to appear. Please check back shortly.
      </p>
      <div className={styles.links}>
        {settingsLink}
        <Link to="/feed" className={styles.secondaryLink}>
          Go to Feed
        </Link>
      </div>
    </div>
  );
}

// ── Fixed plans ──

function SubscriptionCheckoutSuccess(): React.ReactElement {
  const [subscriptions, setSubscriptions] = useState<UserSubscriptionWithPlan[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const pollCountRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    async function poll(): Promise<void> {
      try {
        const subs = await fetchMySubscriptions();
        if (cancelled) return;
        setSubscriptions(subs);

        const hasActive = subs.some((s) => s.status === "active");
        if (hasActive || pollCountRef.current >= MAX_POLL_ATTEMPTS) {
          setIsLoading(false);
          return;
        }

        pollCountRef.current += 1;
        timeoutId = setTimeout(() => {
          if (!cancelled) void poll();
        }, POLL_INTERVAL_MS);
      } catch {
        if (!cancelled) setIsLoading(false);
      }
    }

    void poll();
    return () => {
      cancelled = true;
      if (timeoutId !== null) clearTimeout(timeoutId);
    };
  }, []);

  const activeSubscription = subscriptions.find((s) => s.status === "active") ?? null;
  const isProcessing = isLoading;

  return (
    <div className={styles.successPage}>
      {isProcessing ? (
        <>
          <h1 className={pageHeadingStyles.heading}>Processing your payment...</h1>
          <p className={styles.message}>
            This may take a moment. Please wait while we confirm your subscription.
          </p>
          <div className={styles.spinner} aria-label="Loading" />
        </>
      ) : activeSubscription !== null ? (
        <>
          <h1 className={pageHeadingStyles.heading}>Welcome!</h1>
          <p className={styles.message}>
            You now have access to{" "}
            <strong>{activeSubscription.plan.name}</strong>.
          </p>
          <div className={styles.links}>
            <Link to="/feed" className={buttonStyles.primaryButtonLink}>
              Browse Feed
            </Link>
            <Link to="/creators" className={styles.secondaryLink}>
              Explore Creators
            </Link>
          </div>
        </>
      ) : (
        <>
          <h1 className={pageHeadingStyles.heading}>Almost there!</h1>
          <p className={styles.message}>
            Your payment is being processed. It may take a minute for your
            subscription to activate. Please check back shortly.
          </p>
          <div className={styles.links}>
            <Link to="/feed" className={buttonStyles.primaryButtonLink}>
              Go to Feed
            </Link>
            <Link to="/pricing" className={styles.secondaryLink}>
              Back to Pricing
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
