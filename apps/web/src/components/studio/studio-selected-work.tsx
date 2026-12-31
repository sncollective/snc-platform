import { Link } from "@tanstack/react-router";
import { clsx } from "clsx/lite";
import { ArrowUpRight } from "lucide-react";
import type React from "react";
import { useId } from "react";

import {
  STUDIO_SELECTED_WORK,
  type StudioSelectedRelease,
} from "./studio-page-content.js";
import styles from "./studio-selected-work.module.css";

// ── Private Helpers ──

const buildReleaseMeta = (item: StudioSelectedRelease): string =>
  [item.releaseDate, item.format, item.catalogNumber]
    .filter((part): part is string => Boolean(part))
    .join(" · ");

function ReleaseCard({
  item,
}: {
  readonly item: StudioSelectedRelease;
}): React.ReactElement {
  const eyebrow =
    item.releaseStatus === "upcoming" ? "Upcoming release" : "Featured credit";
  const metaLine = buildReleaseMeta(item);

  return (
    <article
      className={clsx(styles.card, item.cover && styles.cardWithCover)}
    >
      {item.cover && (
        <div className={styles.coverFrame}>
          <picture>
            <source srcSet={item.cover.webp} type="image/webp" />
            <img
              src={item.cover.jpg}
              alt={item.cover.alt}
              width={640}
              height={640}
              loading="lazy"
              decoding="async"
              className={styles.coverImage}
            />
          </picture>
        </div>
      )}

      <div className={styles.body}>
        <div className={styles.copy}>
          <div className={styles.eyebrowRow}>
            <p className={styles.eyebrow}>{eyebrow}</p>
            {item.recordedAtStudio && (
              <span className={styles.brassChip}>Recorded at S/NC</span>
            )}
          </div>
          <h3 className={styles.release}>{item.release}</h3>
          <Link
            to="/creators/$creatorId"
            params={{ creatorId: item.creatorHandle }}
            className={styles.artistLink}
          >
            {item.artist}
            <ArrowUpRight className={styles.artistIcon} size={16} aria-hidden="true" />
            <span className="sr-only">: visit the creator page</span>
          </Link>
          {metaLine && <p className={styles.meta}>{metaLine}</p>}
          {item.summary && <p className={styles.summary}>{item.summary}</p>}
        </div>

        <ul className={styles.credits} aria-label={`Credits for ${item.release}`}>
          {item.credits.map((credit) => (
            <li key={credit} className={styles.credit}>
              {credit}
            </li>
          ))}
        </ul>
      </div>
    </article>
  );
}

// ── Public API ──

/**
 * Release credits under "Selected Work": album artwork, release status/window, artist creator
 * link, factual summary, and Studio credit chips. Renders an `h2` and `h3`s beneath the page `h1`.
 */
export function StudioSelectedWork(): React.ReactElement | null {
  const headingId = useId();
  const { heading, releases } = STUDIO_SELECTED_WORK;

  if (releases.length === 0) return null;

  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <h2 id={headingId} className={styles.heading}>
        {heading}
      </h2>

      <div className={styles.list}>
        {releases.map((item) => (
          <ReleaseCard key={item.id} item={item} />
        ))}
      </div>
    </section>
  );
}
