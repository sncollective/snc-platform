import { Link } from "@tanstack/react-router";
import type React from "react";
import { useId } from "react";

import { STUDIO_HERO } from "./studio-page-content.js";
import styles from "./studio-hero.module.css";

// ── Public Types ──

export interface StudioHeroProps {
  /** Whether the Studio config currently reports the free demo offer as open. */
  readonly freeDemoEnabled: boolean;
}

// ── Public API ──

/**
 * Page hero for `/studio`. Expects to be the page's only `h1`. Renders the primary inquiry
 * link at the top of the page and, only while the offer is open, a calm free-demo note.
 */
export function StudioHero({ freeDemoEnabled }: StudioHeroProps): React.ReactElement {
  const headingId = useId();

  return (
    <section className={styles.hero} aria-labelledby={headingId}>
      <div className={styles.inner}>
        <h1 id={headingId} className={styles.heading}>
          {STUDIO_HERO.heading}
        </h1>
        <p className={styles.lede}>{STUDIO_HERO.lede}</p>
        <div className={styles.actions}>
          <Link to={STUDIO_HERO.primaryCta.to} className={styles.primaryCta}>
            {STUDIO_HERO.primaryCta.label}
          </Link>
        </div>
        {freeDemoEnabled && (
          <p className={styles.demoNote}>
            <span className={styles.demoNoteLabel}>{STUDIO_HERO.freeDemoNote.label}</span>
            <span className={styles.demoNoteText}>{STUDIO_HERO.freeDemoNote.text}</span>
          </p>
        )}
      </div>
    </section>
  );
}
