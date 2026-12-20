import type React from "react";
import type { ReactNode } from "react";
import { useRef, useEffect } from "react";

import { Link, useRouterState } from "@tanstack/react-router";
import { clsx } from "clsx/lite";

import type { ContextNavConfig, ContextNavItem } from "../../config/context-nav.js";
import { isFeatureEnabled } from "../../lib/config.js";
import { useContextAnnouncer } from "../../hooks/use-context-announcer.js";

import styles from "./context-shell.module.css";

// ── Public Types ──

export interface ContextShellProps {
  readonly config: ContextNavConfig;
  /** Optional header slot rendered above the nav items (e.g. creator switcher). */
  readonly headerSlot?: ReactNode;
  /** Content to render in the main area. */
  readonly children: ReactNode;
  /** Optional filter for nav items (e.g. permission-based). Return false to hide. */
  readonly itemFilter?: (item: ContextNavItem) => boolean;
}

// ── Private Types ──

interface RenderedItem {
  readonly item: ContextNavItem;
  readonly itemPath: string;
  readonly isActive: boolean;
}

// ── Private Helpers ──

function stripTrailingSlash(path: string): string {
  return path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path;
}

function matchesItemPath(currentPath: string, itemPath: string, isRoot: boolean): boolean {
  const normalizedCurrent = stripTrailingSlash(currentPath);
  const normalizedItem = stripTrailingSlash(itemPath);
  if (isRoot) {
    return normalizedCurrent === normalizedItem;
  }
  return (
    normalizedCurrent === normalizedItem ||
    normalizedCurrent.startsWith(`${normalizedItem}/`)
  );
}

/**
 * Single source of truth for nav item visibility and active-state.
 *
 * Applies feature-flag filtering, itemFilter, and active-state computation
 * so that both the sidebar nav and the mobile chip bar share identical output
 * without duplicating conditional logic.
 */
function useRenderedItems(
  config: ContextNavConfig,
  itemFilter: ((item: ContextNavItem) => boolean) | undefined,
  currentPath: string,
): readonly RenderedItem[] {
  const basePaths = [config.basePath, ...(config.alternateBasePaths ?? [])];
  const visibleItems = config.items
    .filter((item) => !item.featureFlag || isFeatureEnabled(item.featureFlag))
    .filter((item) => !itemFilter || itemFilter(item));

  // Match the single most-specific nav item (longest `to` wins) so only one link is active.
  let activeTo: string | null = null;
  let activeLength = -1;
  for (const item of visibleItems) {
    const isRoot = item.to === "";
    const matched = basePaths.some((base) =>
      matchesItemPath(currentPath, `${base}${item.to}`, isRoot),
    );
    if (matched && item.to.length > activeLength) {
      activeTo = item.to;
      activeLength = item.to.length;
    }
  }

  return visibleItems.map((item) => ({
    item,
    itemPath: `${config.basePath}${item.to}`,
    isActive: activeTo === item.to,
  }));
}

/** Scroll the horizontal mobile chip bar so the active chip sits centered inside its viewport. */
function scrollActiveChipIntoView(chipBar: HTMLElement | null): void {
  if (!chipBar) return;
  const active = chipBar.querySelector('[aria-current="page"]');
  if (!(active instanceof HTMLElement)) return;

  if (chipBar.scrollWidth > chipBar.clientWidth) {
    const maxScrollLeft = chipBar.scrollWidth - chipBar.clientWidth;
    const targetLeft = active.offsetLeft - (chipBar.clientWidth - active.offsetWidth) / 2;
    const clampedLeft = Math.max(0, Math.min(maxScrollLeft, Math.round(targetLeft)));
    if (typeof chipBar.scrollTo === "function") {
      chipBar.scrollTo({ left: clampedLeft, behavior: "auto" });
    } else {
      chipBar.scrollLeft = clampedLeft;
    }
  }
}

// ── Public API ──

/** Sidebar layout shell for internal contexts. Replaces the public nav. */
export function ContextShell({
  config,
  headerSlot,
  children,
  itemFilter,
}: ContextShellProps): React.ReactElement {
  const currentPath = useRouterState({ select: (s) => s.location.pathname });
  useContextAnnouncer(config.label);

  const chipBarRef = useRef<HTMLElement | null>(null);
  const renderedItems = useRenderedItems(config, itemFilter, currentPath);

  useEffect(() => {
    const chipBar = chipBarRef.current;
    scrollActiveChipIntoView(chipBar);
    const frameId = requestAnimationFrame(() => scrollActiveChipIntoView(chipBar));
    return () => cancelAnimationFrame(frameId);
  }, [currentPath, config.basePath]);

  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar} role="navigation" aria-label={`${config.label} navigation`}>
        <div className={styles.sidebarHeader}>
          <Link
            to={config.backTo}
            className={styles.backLink}
            activeOptions={{ exact: true }}
          >
            &larr; {config.backLabel}
          </Link>
          <span className={styles.contextLabel}>{config.label}</span>
        </div>

        {headerSlot && <div className={styles.headerSlot}>{headerSlot}</div>}

        <nav className={styles.nav}>
          {renderedItems.map(({ item, itemPath, isActive }) => (
            <Link
              key={item.to}
              to={itemPath}
              className={clsx(styles.navItem, isActive && styles.navItemActive)}
              activeOptions={{ exact: item.to === "" }}
              aria-current={isActive ? "page" : undefined}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </aside>

      <nav
        ref={chipBarRef}
        className={styles.chipBar}
        aria-label={`${config.label} mobile navigation`}
      >
        {renderedItems.map(({ item, itemPath, isActive }) => (
          <Link
            key={item.to}
            to={itemPath}
            className={clsx(styles.chip, isActive && styles.chipActive)}
            activeOptions={{ exact: item.to === "" }}
            aria-current={isActive ? "page" : undefined}
          >
            {item.label}
          </Link>
        ))}
      </nav>

      <div className={styles.content}>
        {children}
      </div>
    </div>
  );
}
