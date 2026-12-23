import type React from "react";
import type { CreatorListResponse } from "@snc/shared";

import { CreatorCard } from "../creator/creator-card.js";
import sectionStyles from "../../styles/landing-section.module.css";
import styles from "./featured-creators.module.css";

// ── Public API ──

interface FeaturedCreatorsProps {
  readonly creators: readonly CreatorListResponse["items"][number][];
}

/**
 * Creators with published work first, in the order the API returned them; a profile with nothing
 * to show yet never leads the row. `Array.prototype.sort` is stable, so ties keep that order.
 */
export function sortCreatorsByPublishedWork<
  T extends Pick<CreatorListResponse["items"][number], "contentCount">,
>(creators: readonly T[]): T[] {
  return [...creators].sort((left, right) => right.contentCount - left.contentCount);
}

/**
 * Render the featured creators section on the landing page, or nothing when no creator is
 * listed yet: a landing section with nothing to show is omitted rather than left as an
 * empty box. The /creators route keeps its own empty state. The container carries its count
 * so the grid can cap a lone card.
 */
export function FeaturedCreators({
  creators,
}: FeaturedCreatorsProps): React.ReactElement | null {
  if (creators.length === 0) return null;

  const ordered = sortCreatorsByPublishedWork(creators);
  return (
    <section className={sectionStyles.section}>
      <h2 className={sectionStyles.heading}>Creators</h2>
      <div
        className={styles.scrollContainer}
        data-count={ordered.length}
        role="region"
        aria-label="Creators"
        tabIndex={0}
      >
        {ordered.map((creator) => (
          <div key={creator.id} className={styles.scrollItem}>
            <CreatorCard creator={creator} />
          </div>
        ))}
      </div>
    </section>
  );
}
