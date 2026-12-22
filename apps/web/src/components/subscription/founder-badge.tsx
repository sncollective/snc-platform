import { Sparkles } from "lucide-react";
import type React from "react";

import { clsx } from "clsx/lite";

import styles from "./founder-badge.module.css";

// ── Public Types ──

export type FounderBadgeSize = "sm" | "md";

export interface FounderBadgeProps {
  /** `sm` sits inline beside a name in dense chrome; `md` is the default standalone pill. */
  readonly size?: FounderBadgeSize;
  /** Extra class for the owning surface's layout (margin, alignment). */
  readonly className?: string | undefined;
}

// ── Public API ──

/**
 * The Founder Supporter pill: a Sparkles icon plus the word "Founder". The text is real text,
 * so a screen reader announces the status wherever the badge appears; the icon is decorative.
 */
export function FounderBadge({ size = "md", className }: FounderBadgeProps): React.ReactElement {
  return (
    <span className={clsx(styles.badge, size === "sm" && styles.small, className)}>
      <Sparkles className={styles.icon} size={size === "sm" ? 12 : 14} aria-hidden="true" />
      Founder
    </span>
  );
}
