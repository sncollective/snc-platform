import type React from "react";
import { Users } from "lucide-react";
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

/** Render the featured creators section on the landing page. */
export function FeaturedCreators({
  creators,
}: FeaturedCreatorsProps): React.ReactElement {
  const ordered = sortCreatorsByPublishedWork(creators);
  return (
    <section className={sectionStyles.section}>
      <h2 className={sectionStyles.heading}>Creators</h2>
      {creators.length === 0 ? (
        <div className={sectionStyles.empty}>
          <Users size={32} aria-hidden="true" />
          <p>No creators listed yet.</p>
        </div>
      ) : (
        <div
          className={styles.scrollContainer}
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
      )}
    </section>
  );
}
