import type React from "react";
import { Link } from "@tanstack/react-router";
import { clsx } from "clsx/lite";
import type { FeedResponse } from "@snc/shared";

import { ContentCard } from "../content/content-card.js";
import { resolveContentItemVoice } from "../../lib/showcase-item-voice.js";
import sectionStyles from "../../styles/landing-section.module.css";
import styles from "./recent-content.module.css";

/** Cards under the featured one: a row that stays whole at every breakpoint (four, two by two, one). */
const SUPPORTING_CARD_COUNT = 4;

/** What the landing loader asks for: the featured card plus the whole supporting row. */
export const RECENT_CONTENT_LIMIT = 1 + SUPPORTING_CARD_COUNT;

interface RecentContentProps {
  readonly items: readonly FeedResponse["items"][number][];
}

/**
 * Render the "Fresh Drops" section with hero card + supporting grid, or nothing when no
 * content is published yet: a landing section with nothing to show is omitted rather than
 * left as an empty box. The /feed route keeps its own empty state.
 */
export function RecentContent({ items }: RecentContentProps): React.ReactElement | null {
  const featured = items[0];
  if (featured === undefined) return null;

  const supporting = items.slice(1, 1 + SUPPORTING_CARD_COUNT);

  return (
    <section className={sectionStyles.section}>
      <h2 className={sectionStyles.heading}>Fresh Drops</h2>
      <div className={styles.heroSlot}>
        <ContentCard
          item={featured}
          itemVoice={resolveContentItemVoice(featured.type)}
          featured
        />
      </div>
      {supporting.length > 0 && (
        <div className={clsx("content-grid", styles.supportingGrid)}>
          {supporting.map((item) => (
            // Each cell is its own query container, so a card this narrow stacks its
            // thumbnail above the title instead of squeezing the title beside it.
            <div key={item.id} className={styles.supportingCell}>
              <ContentCard item={item} itemVoice={resolveContentItemVoice(item.type)} />
            </div>
          ))}
        </div>
      )}
      <Link to="/feed" className={styles.viewAll}>
        View all content →
      </Link>
    </section>
  );
}
