import type React from "react";
import type { UserSubscriptionWithPlan, SubscriptionStatus, PlanType } from "@snc/shared";

import { Link } from "@tanstack/react-router";

import { formatDate, formatPrice } from "../../lib/format.js";

import { clsx } from "clsx/lite";

import listItemStyles from "../../styles/list-items.module.css";
import styles from "./subscription-list.module.css";

// ── Public Types ──

export interface SubscriptionListProps {
  readonly subscriptions: readonly UserSubscriptionWithPlan[];
  readonly onCancel: (subscriptionId: string) => void;
  /** The subscription whose cancellation is in flight, so its Cancel control waits instead of firing again. */
  readonly cancelingId?: string | null | undefined;
}

// ── Private Helpers ──

const STATUS_LABELS: Record<SubscriptionStatus, string> = {
  active: "Active",
  canceled: "Canceled",
  past_due: "Past Due",
  incomplete: "Incomplete",
};

const PLAN_TYPE_LABELS: Record<PlanType, string> = {
  platform: "Platform",
  creator: "Creator",
};

function getStatusLabel(
  status: SubscriptionStatus,
  cancelAtPeriodEnd: boolean,
): string {
  if (status === "active" && cancelAtPeriodEnd) return "Canceling";
  return STATUS_LABELS[status];
}

function getStatusClass(
  status: SubscriptionStatus,
  cancelAtPeriodEnd: boolean,
): string | undefined {
  if (status === "active" && !cancelAtPeriodEnd) return styles.statusActive;
  if (status === "active" && cancelAtPeriodEnd) return styles.statusCanceling;
  return styles.statusInactive;
}

// ── Public API ──

/** Render a user's active and past subscriptions with cancel actions. */
export function SubscriptionList({
  subscriptions,
  onCancel,
  cancelingId = null,
}: SubscriptionListProps): React.ReactElement {
  if (subscriptions.length === 0) {
    return (
      <div className={listItemStyles.empty}>
        <p className={clsx(listItemStyles.emptyText, styles.emptyText)}>No active subscriptions</p>
        <Link to="/pricing" className={styles.browseLink}>
          Browse plans
        </Link>
      </div>
    );
  }

  return (
    <div className={listItemStyles.list}>
      {subscriptions.map((sub) => {
        const isCanceling = sub.cancelAtPeriodEnd && sub.status === "active";
        const isActive = sub.status === "active";
        const isCancelPending = cancelingId === sub.id;
        const isCancelDisabled = sub.cancelAtPeriodEnd || sub.status !== "active" || isCancelPending;
        const planTypeLabel = PLAN_TYPE_LABELS[sub.plan.type];

        return (
          <div key={sub.id} className={listItemStyles.item}>
            <div className={listItemStyles.itemHeader}>
              <h3 className={styles.planName}>{sub.plan.name}</h3>
              <span
                className={clsx(listItemStyles.statusBadge, getStatusClass(sub.status, sub.cancelAtPeriodEnd))}
              >
                {getStatusLabel(sub.status, sub.cancelAtPeriodEnd)}
              </span>
            </div>
            <div className={styles.planType}>{planTypeLabel}</div>
            <div className={styles.priceRow}>
              {formatPrice(sub.plan.price)} / {sub.plan.interval}
            </div>
            {isCanceling && sub.currentPeriodEnd !== null && (
              <div className={styles.cancelingMessage}>
                Canceling — access until {formatDate(sub.currentPeriodEnd)}
              </div>
            )}
            {isActive && !isCanceling && sub.currentPeriodEnd !== null && (
              <div className={styles.billingDate}>
                Next billing: {formatDate(sub.currentPeriodEnd)}
              </div>
            )}
            <button
              type="button"
              className={styles.cancelButton}
              disabled={isCancelDisabled}
              aria-busy={isCancelPending || undefined}
              onClick={() => onCancel(sub.id)}
            >
              {isCancelPending ? "Canceling…" : "Cancel Subscription"}
            </button>
          </div>
        );
      })}
    </div>
  );
}
