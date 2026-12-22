import { AudioLines, Clapperboard, Mic, Podcast } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type React from "react";
import { useId } from "react";

import type { StudioServiceCardId } from "./studio-page-content.js";
import { STUDIO_SERVICES_SECTION } from "./studio-page-content.js";
import styles from "./studio-service-section.module.css";

// ── Private Constants ──

const SERVICE_ICONS: Readonly<Record<StudioServiceCardId, LucideIcon>> = {
  recording: Mic,
  podcast: Podcast,
  "live-field": AudioLines,
  "video-release": Clapperboard,
};

// ── Public API ──

/**
 * Studio services, one card per offering, followed by a single pricing-approach note. The
 * cards never show hourly rates or dollar figures; every project is quoted individually.
 * Expects to sit beneath the page's `h1`: it renders an `h2` and `h3`s, never an `h1`.
 */
export function StudioServiceSection(): React.ReactElement {
  const headingId = useId();
  const pricingId = useId();
  const { cards, pricingApproach } = STUDIO_SERVICES_SECTION;

  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <div className={styles.header}>
        <h2 id={headingId} className={styles.heading}>
          {STUDIO_SERVICES_SECTION.heading}
        </h2>
        <p className={styles.intro}>{STUDIO_SERVICES_SECTION.intro}</p>
      </div>

      <ul className={styles.cards}>
        {cards.map((card) => {
          const Icon = SERVICE_ICONS[card.id];
          return (
            <li key={card.id} id={`service-${card.id}`} className={styles.card}>
              <span className={styles.iconWrap} aria-hidden="true">
                <Icon className={styles.icon} size={22} strokeWidth={1.75} />
              </span>
              <h3 className={styles.cardHeading}>{card.title}</h3>
              <p className={styles.summary}>{card.summary}</p>
              <ul className={styles.highlights}>
                {card.highlights.map((highlight) => (
                  <li key={highlight} className={styles.highlight}>
                    {highlight}
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>

      <aside className={styles.pricing} aria-labelledby={pricingId}>
        <h3 id={pricingId} className={styles.pricingLabel}>
          {pricingApproach.label}
        </h3>
        <p className={styles.pricingText}>{pricingApproach.text}</p>
      </aside>
    </section>
  );
}
