import { clsx } from "clsx/lite";

import { isMinimalLaunchMode } from "../../lib/config.js";

import styles from "./footer.module.css";

// ── Public API ──

/**
 * Site footer: tagline, standing-page links and the license lines. The minimal launch surface
 * links Emissions and Privacy only (it has no About page) and keeps no clearance for the
 * bottom tab bar, because that bar is not rendered there.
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
          <>
            <a href="/emissions">Emissions</a>
            {" · "}
            <a href="/privacy">Privacy</a>
          </>
        ) : (
          <>
            <a href="/about">About</a>
            {" · "}
            <a href="/emissions">Emissions</a>
            {" · "}
            <a href="/privacy">Privacy</a>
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
