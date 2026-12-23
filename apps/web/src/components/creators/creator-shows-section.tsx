import type React from "react";
import { clsx } from "clsx/lite";

import type { BandsintownShow } from "@snc/shared";
import { formatBandsintownCity, formatBandsintownDateLabel } from "@snc/shared/bandsintown-display";

import sectionStyles from "../../styles/detail-section.module.css";
import styles from "./creator-shows-section.module.css";

// ── Public Types ──

export interface CreatorShowsSectionProps {
  /** Cached upcoming shows in performance order. */
  readonly shows: readonly BandsintownShow[];
  /** The artist's Bandsintown page, for the attribution link. */
  readonly artistUrl: string | null;
  /** Extra classes for the heading, so it matches the page's sibling section headings. */
  readonly headingClassName?: string | undefined;
}

// ── Private Helpers ──

const SHOW_HEADING_ID = "creator-shows-heading";

/** The safe link for a show: its ticket offer, else its Bandsintown event page. */
const showAction = (show: BandsintownShow): { url: string; cta: string } | null => {
  if (show.ticketUrl !== null) return { url: show.ticketUrl, cta: "Tickets" };
  if (show.eventUrl !== null) return { url: show.eventUrl, cta: "RSVP" };
  return null;
};

// ── Public API ──

/**
 * Render a creator's upcoming shows between Content and Links. Renders nothing when there
 * are no shows, so an unconnected creator's profile is unchanged. Expects to sit under the
 * route's single `h1` with sibling `h2` sections.
 */
export function CreatorShowsSection({
  shows,
  artistUrl,
  headingClassName,
}: CreatorShowsSectionProps): React.ReactElement | null {
  if (shows.length === 0) return null;

  return (
    <section
      className={clsx(sectionStyles.section, styles.section)}
      aria-labelledby={SHOW_HEADING_ID}
    >
      <h2
        className={clsx(sectionStyles.sectionHeading, styles.sectionHeading, headingClassName)}
        id={SHOW_HEADING_ID}
      >
        Upcoming Shows
      </h2>
      <ul className={styles.list}>
        {shows.map((show) => {
          const action = showAction(show);
          return (
            <li key={show.id} className={styles.show}>
              <div className={styles.when}>
                {/* The date is read from the venue-local string, never from `startsAt`. */}
                <time className={styles.date} dateTime={show.localDatetime}>
                  {formatBandsintownDateLabel(show.localDatetime)}
                </time>
              </div>
              <div className={styles.details}>
                <span className={styles.title}>{show.title}</span>
                <span className={styles.venue}>{show.venueName}</span>
                <span className={styles.city}>
                  {formatBandsintownCity(show.venueCity, show.venueRegion, show.venueCountry)}
                </span>
              </div>
              {action && (
                <a
                  className={styles.action}
                  href={action.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`${action.cta} for ${show.title} (opens in new tab)`}
                >
                  {action.cta} ↗
                </a>
              )}
            </li>
          );
        })}
      </ul>
      {artistUrl && (
        <a className={styles.attribution} href={artistUrl} target="_blank" rel="noopener noreferrer">
          More on Bandsintown ↗
        </a>
      )}
    </section>
  );
}
