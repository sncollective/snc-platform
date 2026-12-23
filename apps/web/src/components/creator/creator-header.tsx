import { useState } from "react";
import type React from "react";
import type { CreatorProfileResponse, SubscriptionPlan } from "@snc/shared";
import { FEDERATION_DOMAIN } from "@snc/shared";
import { Link } from "@tanstack/react-router";

import { formatPrice, formatIntervalShort } from "../../lib/format.js";
import { useSession } from "../../lib/auth.js";
import { useCheckout } from "../../hooks/use-checkout.js";
import { apiMutate } from "../../lib/fetch-utils.js";
import { isFeatureEnabled } from "../../lib/config.js";
import { FediverseAddress } from "../federation/fediverse-address.js";
import { FollowFediverseDialog } from "../federation/follow-fediverse-dialog.js";
import { FollowButton } from "./follow-button.js";
import { OptionalImage } from "../ui/optional-image.js";
import { clsx } from "clsx/lite";

import buttonStyles from "../../styles/button.module.css";
import styles from "./creator-header.module.css";

// ── Public Types ──

export interface CreatorHeaderProps {
  readonly creator: CreatorProfileResponse;
  readonly plans?: readonly SubscriptionPlan[];
  readonly isSubscribed?: boolean;
  readonly canManage?: boolean;
}

// ── Public API ──

/**
 * Render a creator's profile header: banner, avatar, display name, fediverse address, bio, and
 * one wrapping row of actions (manage, press kit, subscribe, follow, follow on Fediverse) that
 * share a control height. A signed-out visitor's Follow control is `aria-disabled`, not a 401.
 */
export function CreatorHeader({
  creator,
  plans,
  isSubscribed,
  canManage,
}: CreatorHeaderProps): React.ReactElement {
  const session = useSession();
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [followDialogOpen, setFollowDialogOpen] = useState(false);
  const [alsoFollow, setAlsoFollow] = useState(true);
  const { checkoutLoading, handleCheckout } = useCheckout();

  const showFediverseUI =
    isFeatureEnabled("federation") && creator.handle !== null && creator.handle !== undefined;

  const bannerSrc = creator.banner?.src ?? creator.bannerUrl;
  const bannerSrcSet = creator.banner?.srcSet ?? null;
  const bannerSizes = creator.banner?.sizes ?? null;
  const avatarSrc = creator.avatar?.src ?? creator.avatarUrl;
  const avatarSrcSet = creator.avatar?.srcSet ?? null;

  const isAuthenticated = session.data !== null && session.data !== undefined;

  // A validated preset scopes the sleeve to the creator: the header carries the brand so the ring,
  // halo and top rule re-resolve against it (see --creator-brand-ring); without one the route accent stands in.
  const hasBrand = creator.brandColor !== null;

  return (
    <header
      className={styles.header}
      data-creator-brand={hasBrand ? "" : undefined}
      style={
        hasBrand
          ? ({ "--creator-brand": creator.brandColor } as React.CSSProperties)
          : undefined
      }
    >
      {/* Banner */}
      <div className={styles.bannerWrapper}>
        <OptionalImage
          src={bannerSrc}
          alt={`${creator.displayName} banner`}
          className={styles.banner!}
          placeholderClassName={styles.bannerPlaceholder!}
          width={800}
          height={200}
          srcSet={bannerSrcSet}
          sizes={bannerSizes}
        />
      </div>

      {/* Profile Info */}
      <div className={styles.profileSection}>
        <div className={styles.avatarWrapper}>
          <OptionalImage
            src={avatarSrc}
            alt={`${creator.displayName} avatar`}
            className={styles.avatar!}
            placeholderClassName={styles.avatarPlaceholder!}
            width={96}
            height={96}
            srcSet={avatarSrcSet}
          />
        </div>

        <h1 className={styles.displayName}>{creator.displayName}</h1>

        {isSubscribed && (
          <span className={styles.subscribedBadge} aria-label="You are subscribed to this creator">
            ★ Subscribed
          </span>
        )}

        {showFediverseUI && (
          <FediverseAddress
            handle={creator.handle!}
            domain={FEDERATION_DOMAIN}
            size="sm"
          />
        )}

        {creator.bio && (
          <div className={styles.bio}>
            {creator.bio.split("\n\n").map((paragraph, index) => (
              <p key={index} className={styles.bioParagraph}>
                {paragraph}
              </p>
            ))}
          </div>
        )}

        {/* Actions: one wrapping row, one control height per action. */}
        <div className={styles.actionRow}>
          {canManage && (
            <Link
              to="/creators/$creatorId/manage"
              params={{ creatorId: creator.handle ?? creator.id }}
              className={buttonStyles.outlineButton}
            >
              Manage
            </Link>
          )}

          {creator.hasPressKit === true && (
            <Link
              to="/creators/$creatorId/press"
              params={{ creatorId: creator.handle ?? creator.id }}
              className={buttonStyles.outlineButton}
            >
              Press Kit
            </Link>
          )}

          {/* Subscribe Action */}
          {plans && plans.length > 0 && isSubscribed && (
            <button
              type="button"
              className={clsx(buttonStyles.primaryButton, styles.subscribeButton, styles.subscribedButton)}
              disabled
              aria-label="Already subscribed to this creator"
            >
              Subscribed
            </button>
          )}

          {plans && plans.length > 0 && !isSubscribed && !isAuthenticated && (
            <Link to="/login" className={clsx(buttonStyles.primaryButton, styles.loginLink)}>
              Subscribe
            </Link>
          )}

          {plans && plans.length > 0 && !isSubscribed && isAuthenticated && plans.length === 1 && (
            <div className={styles.subscribeGroup}>
              <label className={styles.alsoFollowLabel}>
                <input
                  type="checkbox"
                  checked={alsoFollow}
                  onChange={(e) => { setAlsoFollow(e.target.checked); }}
                />
                {" "}Also follow for notifications?
              </label>
              <button
                type="button"
                className={clsx(buttonStyles.primaryButton, styles.subscribeButton)}
                onClick={() => {
                  const run = async () => {
                    if (alsoFollow) {
                      await apiMutate(`/api/creators/${creator.id}/follow`, { method: "POST" });
                    }
                    await handleCheckout(plans[0]!.id);
                  };
                  void run();
                }}
                disabled={checkoutLoading}
              >
                {checkoutLoading
                  ? "Subscribing..."
                  : `Subscribe · ${formatPrice(plans[0]!.price)}/${formatIntervalShort(plans[0]!.interval)}`}
              </button>
            </div>
          )}

          {plans && plans.length > 1 && !isSubscribed && isAuthenticated && (
            <div className={styles.tierSelector}>
              <select
                className={styles.planSelect}
                aria-label="Select subscription tier"
                value={selectedPlanId ?? plans[0]!.id}
                onChange={(e) => {
                  setSelectedPlanId(e.target.value);
                }}
              >
                {plans.map((plan) => (
                  <option key={plan.id} value={plan.id}>
                    {plan.name} · {formatPrice(plan.price)}/{formatIntervalShort(plan.interval)}
                  </option>
                ))}
              </select>
              <label className={styles.alsoFollowLabel}>
                <input
                  type="checkbox"
                  checked={alsoFollow}
                  onChange={(e) => { setAlsoFollow(e.target.checked); }}
                />
                {" "}Also follow for notifications?
              </label>
              <button
                type="button"
                className={clsx(buttonStyles.primaryButton, styles.subscribeButton)}
                onClick={() => {
                  const run = async () => {
                    if (alsoFollow) {
                      await apiMutate(`/api/creators/${creator.id}/follow`, { method: "POST" });
                    }
                    await handleCheckout(selectedPlanId ?? plans[0]!.id);
                  };
                  void run();
                }}
                disabled={checkoutLoading}
              >
                {checkoutLoading ? "Subscribing..." : "Subscribe"}
              </button>
            </div>
          )}
          <FollowButton
            creatorId={creator.id}
            isAuthenticated={isAuthenticated}
          />

          {showFediverseUI && (
            <>
              <button
                type="button"
                className={buttonStyles.outlineButton}
                onClick={() => setFollowDialogOpen(true)}
              >
                Follow on Fediverse
              </button>
              <FollowFediverseDialog
                handle={creator.handle!}
                domain={FEDERATION_DOMAIN}
                open={followDialogOpen}
                onClose={() => setFollowDialogOpen(false)}
              />
            </>
          )}
        </div>
      </div>
    </header>
  );
}
