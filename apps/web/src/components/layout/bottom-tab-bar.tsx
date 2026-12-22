import { Link, useRouterState } from "@tanstack/react-router";
import { useState } from "react";
import type React from "react";
import { Home, Rss, Radio, Users, MoreHorizontal } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { useNotificationCount } from "../../contexts/notification-context.js";
import { NavOverflowSheet } from "./nav-overflow-sheet.js";
import styles from "./bottom-tab-bar.module.css";

// ── Private Constants ──

interface TabItem {
  readonly to: string;
  readonly label: string;
  readonly icon: LucideIcon;
  readonly exact?: boolean;
}

const TAB_ITEMS: readonly TabItem[] = [
  { to: "/", label: "Home", icon: Home, exact: true },
  { to: "/feed", label: "Feed", icon: Rss },
  { to: "/live", label: "Live", icon: Radio },
  { to: "/creators", label: "Creators", icon: Users },
];

/** Paths covered by the overflow sheet and linked policy pages — used to
 *  highlight the More tab as active when viewing Studio / Merch / About / Emissions / Privacy. */
const OVERFLOW_PATHS = ["/studio", "/merch", "/about", "/emissions", "/privacy"] as const;

// ── Public API ──

/** Fixed bottom tab bar for mobile navigation. Hidden on desktop (≥768px). */
export function BottomTabBar(): React.ReactElement {
  // Only the pathname is read, so a search or hash change alone does not re-render the bar.
  const currentPath = useRouterState({ select: (state) => state.location.pathname });
  const unreadCount = useNotificationCount() ?? 0;
  const [overflowOpen, setOverflowOpen] = useState(false);

  const isOverflowActive = OVERFLOW_PATHS.some(
    (path) => currentPath === path || currentPath.startsWith(`${path}/`),
  );

  return (
    <>
      <nav
        className={styles.tabBar}
        aria-label="Primary navigation"
      >
        {TAB_ITEMS.map((item) => {
          const isActive = item.exact
            ? currentPath === item.to
            : currentPath === item.to || currentPath.startsWith(`${item.to}/`);
          const Icon = item.icon;

          return (
            <Link
              key={item.to}
              to={item.to}
              className={isActive ? styles.tabActive : styles.tab}
              aria-current={isActive ? "page" : undefined}
            >
              <div className={styles.tabIconWrapper}>
                <Icon size={20} aria-hidden="true" />
                {item.exact && unreadCount > 0 && (
                  <span className={styles.badge} aria-label="Unread notifications" />
                )}
              </div>
              <span className={styles.tabLabel}>{item.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          className={isOverflowActive ? styles.tabActive : styles.tab}
          onClick={() => { setOverflowOpen(true); }}
          aria-label="More navigation"
          aria-expanded={overflowOpen}
          aria-haspopup="dialog"
        >
          <div className={styles.tabIconWrapper}>
            <MoreHorizontal size={20} aria-hidden="true" />
          </div>
          <span className={styles.tabLabel}>More</span>
        </button>
      </nav>
      <NavOverflowSheet open={overflowOpen} onOpenChange={setOverflowOpen} />
    </>
  );
}
