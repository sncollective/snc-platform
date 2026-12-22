import type React from "react";
import { useId } from "react";

import { STUDIO_SESSION_STEPS } from "./studio-page-content.js";
import styles from "./studio-session-steps.module.css";

// ── Public API ──

/**
 * "How a session works": a three-step strip from first inquiry to delivery. Renders an `h2`
 * and one `h3` per step beneath the page's `h1`.
 */
export function StudioSessionSteps(): React.ReactElement {
  const headingId = useId();

  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <h2 id={headingId} className={styles.heading}>
        {STUDIO_SESSION_STEPS.heading}
      </h2>
      <ol className={styles.steps}>
        {STUDIO_SESSION_STEPS.steps.map((step, index) => (
          <li key={step.title} className={styles.step}>
            <span className={styles.number} aria-hidden="true">
              {index + 1}
            </span>
            <h3 className={styles.stepTitle}>{step.title}</h3>
            <p className={styles.stepText}>{step.text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
