import { Link } from "@tanstack/react-router";
import { clsx } from "clsx/lite";

import { isMinimalLaunchMode } from "../../lib/config.js";

import styles from "./footer.module.css";

// ── Public API ──

/**
 * Site footer: tagline, standing-page links and the license lines. The minimal launch surface
 * links Privacy only (it has no About or Emissions page) and keeps no clearance for the
 * bottom tab bar, because that bar is not rendered there. The standing pages are router links,
 * so following one keeps the app (and anything playing in it) alive instead of reloading.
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
        {isMinimal ? (
          <Link to="/privacy">Privacy</Link>
        ) : (
          <>
            <Link to="/about">About</Link>
            {" · "}
            <Link to="/emissions">Emissions</Link>
            {" · "}
            <Link to="/privacy">Privacy</Link>
          </>
        )}
      </div>
      <div className={styles.copyright}>
        &copy; 2026{" · "}
        <a href="https://www.gnu.org/licenses/agpl-3.0.html" target="_blank" rel="noopener noreferrer">Code: AGPL-3.0<span className={styles.srOnly}> (opens in new tab)</span></a>
        {" · "}
        <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">Docs: CC-BY-SA-4.0<span className={styles.srOnly}> (opens in new tab)</span></a>
      </div>
    </footer>
  );
}
