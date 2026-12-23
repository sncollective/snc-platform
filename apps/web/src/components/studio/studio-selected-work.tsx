import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import type React from "react";
import { useId } from "react";

import { STUDIO_SELECTED_WORK } from "./studio-page-content.js";
import styles from "./studio-selected-work.module.css";

// ── Public API ──

/**
 * Compact featured-credit card under "Selected Work": one release, its credits, and a link to
 * the artist's creator page. Renders an `h2` and an `h3` beneath the page's `h1`.
 */
export function StudioSelectedWork(): React.ReactElement {
  const headingId = useId();
  const { artist, release, credits, creatorHandle, recordedAtStudio } = STUDIO_SELECTED_WORK;

  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <h2 id={headingId} className={styles.heading}>
        {STUDIO_SELECTED_WORK.heading}
      </h2>

      <article className={styles.card}>
        <div className={styles.copy}>
          <div className={styles.eyebrowRow}>
            <p className={styles.eyebrow}>Featured credit</p>
            {recordedAtStudio && <span className={styles.brassChip}>Recorded at S/NC</span>}
          </div>
          <h3 className={styles.release}>{release}</h3>
          <Link
            to="/creators/$creatorId"
            params={{ creatorId: creatorHandle }}
            className={styles.artistLink}
          >
            {artist}
            <ArrowUpRight className={styles.artistIcon} size={16} aria-hidden="true" />
            <span className="sr-only">: visit the creator page</span>
          </Link>
        </div>
        <ul className={styles.credits} aria-label="Credits">
          {credits.map((credit) => (
            <li key={credit} className={styles.credit}>
              {credit}
            </li>
          ))}
        </ul>
      </article>
    </section>
  );
}
