import { Link, useRouterState } from "@tanstack/react-router";
import { clsx } from "clsx/lite";

import { useSession } from "../../lib/auth.js";
import type { AuthState } from "../../lib/auth.js";
import { useAuthExtras } from "../../contexts/auth-extras-context.js";
import { NAV_LINKS } from "../../config/navigation.js";
import { isMinimalLaunchMode } from "../../lib/config.js";
import { resolveRouteVoice } from "../../lib/route-voice/route-voice.js";
import { NotificationBell } from "../notification-bell.js";
import { UserMenu } from "./user-menu.js";
import { NavLinkItem } from "./nav-link-item.js";

import styles from "./nav-bar.module.css";

// ── Public API ──

/** Top-level navigation header with desktop link list and user menu.
 *
 * In the minimal launch surface the link list stays visible at every width: the bottom tab
 * bar that otherwise carries navigation on small screens is not rendered.
 */
export function NavBar({ serverAuth }: { readonly serverAuth?: AuthState }) {
  // Only the pathname is read, so a search or hash change alone does not re-render the header.
  const currentPath = useRouterState({ select: (state) => state.location.pathname });
  const activeRouteVoice = resolveRouteVoice(currentPath);
  const session = useSession();
  const { roles } = useAuthExtras();

  const effectiveRoles = session.isPending
    ? serverAuth?.roles ?? []
    : roles;

  const user = session.isPending
    ? serverAuth?.user ?? null
    : session.data?.user ?? null;

  return (
    <header className={styles.header}>
      <nav className={styles.nav} aria-label="Main navigation">
        <Link to="/" className={styles.logo} aria-label="S/NC — home">
          <span className={styles.logoMark} aria-hidden="true" />
        </Link>

        <ul
          className={clsx(styles.links, isMinimalLaunchMode() && styles.linksAlwaysVisible)}
          data-route={activeRouteVoice}
        >
          {NAV_LINKS.map((link) => (
            <NavLinkItem
              key={link.to}
              link={link}
              currentPath={currentPath}
              effectiveRoles={effectiveRoles}
              linkClass={styles.navLink}
              activeClass={styles.navLinkActive}
              disabledClass={styles.navLinkDisabled}
            />
          ))}
        </ul>

        <div className={styles.right}>
          {user && <NotificationBell />}
          <UserMenu {...(serverAuth !== undefined ? { serverAuth } : {})} />
        </div>
      </nav>
    </header>
  );
}
