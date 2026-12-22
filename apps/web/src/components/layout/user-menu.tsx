import { useNavigate, Link } from "@tanstack/react-router";
import { LogOut } from "lucide-react";

import { authClient } from "../../lib/auth-client.js";
import { useSession } from "../../lib/auth.js";
import type { AuthState } from "../../lib/auth.js";
import { useAuthExtras } from "../../contexts/auth-extras-context.js";
import { getAuthMenuItems } from "../../config/auth-menu-items.js";
import { clearFounderDraft } from "../../lib/founder-draft.js";
import { clsx } from "clsx/lite";

import { isMinimalLaunchMode } from "../../lib/config.js";
import { getInitials } from "../../lib/format.js";
import {
  MenuRoot,
  MenuTrigger,
  MenuContent,
  MenuItem,
  MenuSeparator,
} from "../ui/menu.js";
import { FounderBadge } from "../subscription/founder-badge.js";
import styles from "./user-menu.module.css";

// ── Public API ──

/** Avatar button dropdown menu showing user info, role-based nav items, and logout.
 *
 * Logged out, it offers sign-in and sign-up; the minimal launch surface drops the sign-up link
 * and keeps the route itself open. A Founder Supporter sees a ring on the avatar and the
 * Founder badge beside their name in the dropdown header. Logging out also drops any pending
 * Founder checkout draft, which belongs to the session that is ending.
 *
 * The dropdown is lazy-mounted and unmounted on close: a portalled menu renders inline during
 * SSR, so its items would otherwise sit in the server markup inside the header, visible to
 * crawlers and to the accessibility tree before hydration.
 */
export function UserMenu({ serverAuth }: { readonly serverAuth?: AuthState }) {
  const session = useSession();
  const { roles, isPatron, isFounder } = useAuthExtras();
  const navigate = useNavigate();

  const handleLogout = async () => {
    clearFounderDraft();
    try {
      await authClient.signOut();
    } catch {
      // Sign-out failed — navigate to login as fallback
    }
    void navigate({ to: "/login" });
  };

  // Resolve user: prefer live session, fall back to server-prefetched
  const user = session.isPending
    ? serverAuth?.user ?? null
    : session.data?.user ?? null;
  const effectiveRoles = session.isPending
    ? serverAuth?.roles ?? []
    : roles;
  const effectiveIsPatron = session.isPending
    ? serverAuth?.isPatron ?? false
    : isPatron;
  const effectiveIsFounder = session.isPending
    ? serverAuth?.isFounder ?? false
    : isFounder;

  // Still loading and no server data at all — show skeleton
  // (serverAuth undefined = genuinely unknown; serverAuth.user null = confirmed logged out)
  if (!user && session.isPending && !serverAuth) {
    return <div className={styles.avatarSkeleton} aria-hidden="true" />;
  }

  if (!user) {
    return (
      <div className={styles.loggedOut}>
        <Link to="/login" className={styles.loginLink}>
          Log in
        </Link>
        {!isMinimalLaunchMode() && (
          <Link to="/register" className={styles.signupLink}>
            Sign up
          </Link>
        )}
      </div>
    );
  }

  const initials = getInitials(user.name);

  return (
    <MenuRoot lazyMount unmountOnExit>
      <MenuTrigger asChild>
        <button
          className={styles.avatarButton}
          aria-label="User menu"
          type="button"
        >
          <span
            className={clsx(
              styles.avatar,
              effectiveIsFounder
                ? styles.founderAvatar
                : effectiveIsPatron && styles.patronAvatar,
            )}
          >
            {initials}
          </span>
        </button>
      </MenuTrigger>

      <MenuContent>
        <div className={styles.userInfo}>
          <span className={styles.userName}>
            {user.name}
            {effectiveIsFounder && <FounderBadge size="sm" className={styles.founderBadge} />}
            {effectiveIsPatron && (
              <span className={styles.patronBadge} aria-label="Patron">
                patron
              </span>
            )}
          </span>
          <span className={styles.userEmail}>{user.email}</span>
        </div>

        <MenuSeparator />

        {getAuthMenuItems(effectiveRoles, effectiveIsFounder).map((item) =>
          item.external ? (
            <MenuItem key={item.key} value={item.key} asChild>
              <a
                href={item.to}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.menuItem}
              >
                <item.icon size={16} aria-hidden="true" />
                {item.label}
              </a>
            </MenuItem>
          ) : (
            <MenuItem key={item.key} value={item.key} asChild>
              <Link to={item.to} className={styles.menuItem}>
                <item.icon size={16} aria-hidden="true" />
                {item.label}
              </Link>
            </MenuItem>
          )
        )}

        <MenuSeparator />

        <MenuItem value="logout" onSelect={() => void handleLogout()}>
          <LogOut size={16} aria-hidden="true" />
          Log out
        </MenuItem>
      </MenuContent>
    </MenuRoot>
  );
}
