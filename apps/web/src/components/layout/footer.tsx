import { Link } from "@tanstack/react-router";
import { clsx } from "clsx/lite";

import { isMinimalLaunchMode } from "../../lib/config.js";

import styles from "./footer.module.css";

// ── Public API ──

/**
 * Site footer: tagline, standing-page links and the license lines. The minimal launch surface
 * omits About and Emissions but retains Privacy, Terms, DMCA, and Accessibility, and keeps no clearance for the
 * bottom tab bar, because that bar is not rendered there. The standing pages are router links,
 * so following one keeps the app (and anything playing in it) alive instead of reloading. On a
 * phone every link is a 44px-tall tap target; the dot separators step aside for the gaps there.
 */
export function Footer() {
  const isMinimal = isMinimalLaunchMode();

  return (
    <footer className={clsx(styles.footer, isMinimal && styles.footerMinimal)}>
      <hr className={styles.divider} />
      <div className={styles.content}>
        <span className={styles.tagline}>S/NC - Signal to Noise Collective</span>
      </div>
      <div className={styles.links}>
        {!isMinimal && (
          <>
            <Link to="/about">About</Link>
            <Separator />
            <Link to="/emissions">Emissions</Link>
            <Separator />
          </>
        )}
        <Link to="/privacy">Privacy</Link>
        <Separator />
        <Link to="/terms">Terms</Link>
        <Separator />
        <Link to="/dmca">DMCA</Link>
        <Separator />
        <Link to="/accessibility">Accessibility</Link>
      </div>
      <div className={styles.copyright}>
        &copy; 2026
        <Separator />
        <a href="https://www.gnu.org/licenses/agpl-3.0.html" target="_blank" rel="noopener noreferrer">Code: AGPL-3.0<span className={styles.srOnly}> (opens in new tab)</span></a>
        <Separator />
        <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">Docs: CC-BY-SA-4.0<span className={styles.srOnly}> (opens in new tab)</span></a>
      </div>
    </footer>
  );
}

/** The dot between footer links: read by no one, and hidden on phones where gaps do the separating. */
function Separator() {
  return (
    <span className={styles.separator} aria-hidden="true">
      {" · "}
    </span>
  );
}
