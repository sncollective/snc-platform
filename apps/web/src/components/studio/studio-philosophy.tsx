import type React from "react";
import { useId } from "react";

import { STUDIO_PHILOSOPHY } from "./studio-page-content.js";
import styles from "./studio-philosophy.module.css";

// ── Public API ──

/**
 * "Audio Production Philosophy", attributed to the lead engineer. The copy is a visibly
 * marked draft until its author supplies the real text, so an editor cannot mistake the
 * placeholder for finished prose. Renders an `h2` beneath the page's `h1`.
 */
export function StudioPhilosophy(): React.ReactElement {
  const headingId = useId();
  const { attribution, statusLabel, statusNote, paragraphs } = STUDIO_PHILOSOPHY;

  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <h2 id={headingId} className={styles.heading}>
        {STUDIO_PHILOSOPHY.heading}
      </h2>

      <div className={styles.block}>
        <div className={styles.attribution}>
          <span className={styles.name}>{attribution.name}</span>
          <span className={styles.role}>{attribution.role}</span>
        </div>

        <p className={styles.status}>
          <span className={styles.statusLabel}>{statusLabel}</span>
          <span className={styles.statusNote}>{statusNote}</span>
        </p>

        <div className={styles.body}>
          {paragraphs.map((paragraph) => (
            <p key={paragraph} className={styles.paragraph}>
              {paragraph}
            </p>
          ))}
        </div>
      </div>
    </section>
  );
}
