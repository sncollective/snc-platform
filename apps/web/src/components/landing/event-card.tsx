import type React from "react";
import { Bell, BellRing, ExternalLink, MapPin } from "lucide-react";
import { formatInTimeZone } from "date-fns-tz";
import { clsx } from "clsx/lite";
import type { UpcomingEvent } from "@snc/shared";
import { DEFAULT_EVENT_TYPE_LABELS } from "@snc/shared";
import { extractLocalDateParts } from "@snc/shared/bandsintown-display";
import type { DEFAULT_EVENT_TYPES } from "@snc/shared";

import { DEFAULT_TIMEZONE } from "../../lib/format.js";
import { itemUnitStyle, resolveEventItemVoice } from "../../lib/showcase-item-voice.js";
import styles from "./event-card.module.css";

export interface EventCardProps {
  readonly event: UpcomingEvent;
  readonly reminded: boolean;
  readonly onToggleRemind?: () => void;
  readonly isToggling?: boolean;
}

// ── Private Helpers ──

/**
 * The month and day for the date badge. A Bandsintown show is read from its venue-local
 * string, so the badge shows the date on the ticket in every browser timezone. A calendar event
 * is read from its instant in the platform's own timezone, fixed rather than the runtime's: an
 * evening Colorado show crosses midnight in UTC, so a UTC server and a US browser would otherwise
 * render different days and the hydration would replace one with the other.
 */
const badgeParts = (event: UpcomingEvent): { month: string; day: number } => {
  if (event.localDatetime) {
    const { monthShort, day } = extractLocalDateParts(event.localDatetime);
    return { month: monthShort.toUpperCase(), day };
  }
  return {
    month: formatInTimeZone(event.startAt, DEFAULT_TIMEZONE, "MMM").toUpperCase(),
    day: Number(formatInTimeZone(event.startAt, DEFAULT_TIMEZONE, "d")),
  };
};

/** Where a Bandsintown show's action link goes and what it is called; null when there is no safe link. */
const externalAction = (event: UpcomingEvent): { url: string; cta: string } | null => {
  if (event.ticketUrl) return { url: event.ticketUrl, cta: "Tickets" };
  if (event.externalUrl) return { url: event.externalUrl, cta: "Show" };
  return null;
};

// ── Public API ──

/**
 * Render an upcoming event card with date badge, title, and details. A calendar event carries
 * the reminder bell; a Bandsintown show links out to its ticket or event page instead, since
 * only platform calendar events can carry a reminder.
 */
export function EventCard({ event, reminded, onToggleRemind, isToggling }: EventCardProps): React.ReactElement {
  const { month, day } = badgeParts(event);

  const typeLabel =
    DEFAULT_EVENT_TYPE_LABELS[event.eventType as (typeof DEFAULT_EVENT_TYPES)[number]] ??
    event.eventType;
  const itemVoice = resolveEventItemVoice(event.eventType);
  const isExternal = event.source === "bandsintown";
  const action = isExternal ? externalAction(event) : null;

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
      {isExternal ? (
        // No reminder control for an external show; with no safe link there is no control at all.
        action && (
          <a
            className={styles.actionLink}
            href={action.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${action.cta} for ${event.title} (opens in new tab)`}
          >
            <ExternalLink size={16} aria-hidden="true" />
            <span className={styles.actionLabel}>{action.cta}</span>
          </a>
        )
      ) : (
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
      )}
    </article>
  );
}
