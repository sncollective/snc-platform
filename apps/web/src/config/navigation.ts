import type { FeatureFlag, Role } from "@snc/shared";

import { Rss, Users, Radio, Mic, Leaf, ShoppingBag, Info } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { isFeatureEnabled, isMinimalLaunchMode } from "../lib/config.js";

// ── Public Types ──

export interface NavLink {
  readonly to: string;
  readonly label: string;
  readonly icon?: LucideIcon;
  readonly feature?: FeatureFlag;
  readonly disabled?: boolean;
  readonly external?: boolean;
  readonly role?: Role;
}

// ── Private Constants ──

const ALL_NAV_LINKS: readonly Omit<NavLink, "disabled">[] = [
  { to: "/feed", label: "Feed", icon: Rss },
  { to: "/creators", label: "Creators", icon: Users },
  { to: "/live", label: "Live", icon: Radio },
  { to: "/studio", label: "Studio", icon: Mic }, // client inquiry intake is live; Phase 2 self-serve booking stays gated on /studio
  { to: "/merch", label: "Merch", feature: "merch", icon: ShoppingBag },
  { to: "/about", label: "About", icon: Info }, // standing-copy page linking out to /emissions and /privacy
];

/**
 * The minimal launch surface's public links. They stand in for the whole link list and for the
 * mobile overflow sheet, because the bottom tab bar that opens it is not rendered.
 */
const MINIMAL_NAV_LINKS: readonly NavLink[] = [
  { to: "/studio/inquire", label: "Studio Inquiry", icon: Mic, disabled: false },
  { to: "/emissions", label: "Emissions", icon: Leaf, disabled: false },
];

// ── Public API ──

export const NAV_LINKS: readonly NavLink[] = isMinimalLaunchMode()
  ? MINIMAL_NAV_LINKS
  : ALL_NAV_LINKS.map((link) => ({
      ...link,
      disabled: link.feature !== undefined && !isFeatureEnabled(link.feature),
    }));

/**
 * Determines whether a nav link is "active" using a most-specific-match algorithm.
 * A link is active only if its path matches the current path AND no longer (more specific)
 * link in `allLinks` also matches.
 */
export function isNavLinkActive(
  link: NavLink,
  currentPath: string,
  allLinks: readonly NavLink[],
): boolean {
  const pathMatches = !link.external && !link.disabled &&
    (currentPath === link.to || currentPath.startsWith(`${link.to}/`));
  return pathMatches && !allLinks.some(
    (other) => other !== link && !other.external && other.to.startsWith(link.to) &&
      other.to.length > link.to.length &&
      (currentPath === other.to || currentPath.startsWith(`${other.to}/`)),
  );
}
