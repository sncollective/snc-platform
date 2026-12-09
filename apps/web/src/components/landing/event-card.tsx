import type React from "react";
import { Bell, BellRing, MapPin } from "lucide-react";
import { clsx } from "clsx/lite";
import type { UpcomingEvent } from "@snc/shared";
import { DEFAULT_EVENT_TYPE_LABELS } from "@snc/shared";
import type { DEFAULT_EVENT_TYPES } from "@snc/shared";

import { itemUnitStyle, resolveEventItemVoice } from "../../lib/showcase-item-voice.js";
import styles from "./event-card.module.css";

export interface EventCardProps {
  readonly event: UpcomingEvent;
  readonly reminded: boolean;
  readonly onToggleRemind?: () => void;
  readonly isToggling?: boolean;
}

/** Render an upcoming event card with date badge, title, and details. */
export function EventCard({ event, reminded, onToggleRemind, isToggling }: EventCardProps): React.ReactElement {
  const startDate = new Date(event.startAt);
  const month = startDate.toLocaleString("en-US", { month: "short" }).toUpperCase();
  const day = startDate.getDate();

  const typeLabel =
    DEFAULT_EVENT_TYPE_LABELS[event.eventType as (typeof DEFAULT_EVENT_TYPES)[number]] ??
    event.eventType;
  const itemVoice = resolveEventItemVoice(event.eventType);

  return (
    <article
      className={styles.card}
      data-item-voice={itemVoice}
      style={itemUnitStyle(itemVoice)}
    >
      <div className={styles.dateBadge}>
        <span className={styles.month}>{month}</span>
        <span className={styles.day}>{day}</span>
      </div>
      <div className={styles.info}>
        <div className={styles.meta}>
          <span className={styles.typeTag}>{typeLabel}</span>
          {event.creatorName && (
            <span className={styles.creator}>{event.creatorName}</span>
          )}
        </div>
        <h3 className={styles.title}>{event.title}</h3>
        {event.location && (
          <a
            className={styles.location}
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(event.location)}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            <MapPin size={14} aria-hidden="true" />
            {event.location}
          </a>
        )}
      </div>
      <button
        type="button"
        className={clsx(styles.remindButton, reminded && styles.reminded)}
        disabled={isToggling}
        onClick={onToggleRemind}
        aria-label={reminded ? `Remove reminder for ${event.title}` : `Remind me about ${event.title}`}
      >
        {reminded
          ? <BellRing size={16} aria-hidden="true" />
          : <Bell size={16} aria-hidden="true" />}
      </button>
    </article>
  );
}
