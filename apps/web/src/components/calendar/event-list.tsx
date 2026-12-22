import type React from "react";
import { Calendar } from "lucide-react";
import type { CalendarEvent } from "@snc/shared";

import { useTimeZone } from "../../hooks/use-time-zone.js";
import { formatLocalDate } from "../../lib/format.js";
import { groupEventsByDate } from "./calendar-utils.js";
import { EventCard } from "./event-card.js";
import styles from "./event-list.module.css";

// ── Public Types ──

export interface EventListProps {
  readonly events: readonly CalendarEvent[];
  readonly onEdit?: ((id: string) => void) | undefined;
  readonly onDelete?: ((id: string) => void) | undefined;
  readonly onToggleComplete?: ((id: string) => void) | undefined;
}

// ── Public API ──

/**
 * Render events grouped by date, each date section containing EventCard items. Shows an empty
 * message when no events are provided. Dates are read in the timezone `useTimeZone` resolves.
 */
export function EventList({
  events,
  onEdit,
  onDelete,
  onToggleComplete,
}: EventListProps): React.ReactElement {
  const timeZone = useTimeZone();

  if (events.length === 0) {
    return (
      <div className={styles.empty}>
        <Calendar size={32} aria-hidden="true" />
        <p>No events found.</p>
      </div>
    );
  }

  const grouped = groupEventsByDate(events, timeZone);

  return (
    <div className={styles.list}>
      {[...grouped.entries()].map(([dateKey, dayEvents]) => (
        <div key={dateKey} className={styles.dateGroup}>
          <h3 className={styles.dateHeading}>
            {formatLocalDate(dateKey, timeZone)}
          </h3>
          <div className={styles.dayEvents}>
            {dayEvents.map((event) => (
              <EventCard
                key={event.id}
                event={event}
                onEdit={onEdit}
                onDelete={onDelete}
                onToggleComplete={onToggleComplete}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
