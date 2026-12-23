import type React from "react";
import type { UpcomingEventsResponse } from "@snc/shared";

import { EventCard } from "./event-card.js";
import sectionStyles from "../../styles/landing-section.module.css";
import styles from "./coming-up.module.css";

// ── Public API ──

export interface ComingUpProps {
  readonly events: UpcomingEventsResponse["items"];
  readonly onToggleRemind?: (eventId: string) => void;
  readonly remindingEventId?: string | null;
}

/**
 * Render the "Coming Up" section with upcoming public events, or nothing when none are
 * scheduled: a landing section with nothing to show is omitted rather than left as an
 * empty box. The list carries its count so the grid can pair the cards by it.
 */
export function ComingUp({ events, onToggleRemind, remindingEventId }: ComingUpProps): React.ReactElement | null {
  if (events.length === 0) return null;

  return (
    <section className={sectionStyles.section}>
      <h2 className={sectionStyles.heading}>Coming Up</h2>
      <div className={styles.eventList} data-count={events.length}>
        {events.map((event) => (
          <EventCard
            key={event.id}
            event={event}
            reminded={event.reminded}
            isToggling={remindingEventId === event.id}
            {...(onToggleRemind && {
              onToggleRemind: () => onToggleRemind(event.id),
            })}
          />
        ))}
      </div>
    </section>
  );
}
