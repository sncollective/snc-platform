import { useState, useMemo, useEffect } from "react";
import type React from "react";
import type { CalendarEvent } from "@snc/shared";
import { formatInTimeZone } from "date-fns-tz";
import { clsx } from "clsx/lite";

import { useTimeZone } from "../../hooks/use-time-zone.js";
import { toLocalDateKey } from "../../lib/format.js";
import {
  groupEventsByDate,
  buildGridCells,
  buildWeekRows,
  buildSpanBars,
  isMultiDay,
  getDateRange,
} from "./calendar-utils.js";
import type { SpanBar } from "./calendar-utils.js";

import styles from "./calendar-grid.module.css";

// ── Private Constants ──

const WEEKDAY_HEADERS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const MAX_VISIBLE_EVENTS = 3;
const MAX_MOBILE_DOTS = 3;
const NARROW_VIEWPORT_QUERY = "(max-width: 767px)";

// ── Private Helpers ──

function formatAgendaDate(dateKey: string): string {
  const parts = dateKey.split("-").map(Number);
  const year = parts[0] ?? 1970;
  const month = (parts[1] ?? 1) - 1;
  const day = parts[2] ?? 1;
  return new Date(year, month, day).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

function formatMobileDayAriaLabel(dateKey: string, eventCount: number): string {
  const dateLabel = formatAgendaDate(dateKey);
  if (eventCount === 0) return `${dateLabel}, no events`;
  return `${dateLabel}, ${eventCount} ${eventCount === 1 ? "event" : "events"}`;
}

function formatMobileEventMeta(event: CalendarEvent, timeZone: string): string | null {
  if (isMultiDay(event, timeZone)) return "Multi-day";
  if (event.allDay) return "All day";
  if (Number.isNaN(new Date(event.startAt).getTime())) return null;
  return formatInTimeZone(event.startAt, timeZone, "h:mm a");
}

// ── Public Types ──

export interface CalendarGridProps {
  readonly events: readonly CalendarEvent[];
  readonly year: number;
  readonly month: number;
  readonly onEventClick?: (id: string) => void;
}

// ── Public API ──

/**
 * Render a month-view calendar grid with weekday headers, day cells, multi-day span bars, and a
 * mobile tap-to-view day agenda.
 *
 * Events are grouped and "today" is found in the timezone `useTimeZone` resolves, so the server's
 * markup and the first client render agree; the browser's own zone applies after mount.
 */
export function CalendarGrid({
  events,
  year,
  month,
  onEventClick,
}: CalendarGridProps): React.ReactElement {
  const timeZone = useTimeZone();
  const [expandedDayKey, setExpandedDayKey] = useState<string | null>(null);
  const [selectedDay, setSelectedDay] = useState<{
    readonly monthKey: string;
    readonly dateKey: string;
  } | null>(null);
  const [isNarrowViewport, setIsNarrowViewport] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mediaQuery = window.matchMedia(NARROW_VIEWPORT_QUERY);
    setIsNarrowViewport(mediaQuery.matches);
    const handleChange = (event: MediaQueryListEvent): void => {
      setIsNarrowViewport(event.matches);
    };
    mediaQuery.addEventListener("change", handleChange);
    return () => {
      mediaQuery.removeEventListener("change", handleChange);
    };
  }, []);

  const { eventsByDate, allEventsByDate, weekRows, spanBarsByWeek, defaultMobileDayKey } = useMemo(() => {
    const singleDayEvents = events.filter((e) => !isMultiDay(e, timeZone));
    const evByDate = groupEventsByDate(singleDayEvents, timeZone);
    const cells = buildGridCells(year, month);
    const rows = buildWeekRows(cells);
    const bars = buildSpanBars(events, rows, timeZone);

    const byWeek = new Map<number, SpanBar[]>();
    for (const bar of bars) {
      const existing = byWeek.get(bar.weekIndex) ?? [];
      existing.push(bar);
      byWeek.set(bar.weekIndex, existing);
    }

    const allByDate = new Map<string, CalendarEvent[]>();
    for (const [dateKey, dayList] of evByDate.entries()) {
      allByDate.set(dateKey, [...dayList]);
    }
    for (const event of events) {
      if (!isMultiDay(event, timeZone) || !event.endAt) continue;
      for (const dateKey of getDateRange(event.startAt, event.endAt, timeZone)) {
        const existing = allByDate.get(dateKey) ?? [];
        if (!existing.some((e) => e.id === event.id)) {
          existing.push(event);
          allByDate.set(dateKey, existing);
        }
      }
    }

    const todayKey = toLocalDateKey(new Date().toISOString(), timeZone);
    const currentMonthCells = cells.filter((c) => c.isCurrentMonth);
    const todayInMonthWithEvents = currentMonthCells.find(
      (c) => c.dateKey === todayKey && (allByDate.get(c.dateKey)?.length ?? 0) > 0,
    );
    const firstDayWithEvents = currentMonthCells.find(
      (c) => (allByDate.get(c.dateKey)?.length ?? 0) > 0,
    );

    return {
      eventsByDate: evByDate,
      allEventsByDate: allByDate,
      weekRows: rows,
      spanBarsByWeek: byWeek,
      defaultMobileDayKey: todayInMonthWithEvents?.dateKey ?? firstDayWithEvents?.dateKey ?? null,
    };
  }, [events, year, month, timeZone]);

  const monthKey = `${year}-${month}`;
  const activeMobileDayKey =
    selectedDay?.monthKey === monthKey
      ? selectedDay.dateKey
      : isNarrowViewport
        ? defaultMobileDayKey
        : null;
  const activeMobileEvents = activeMobileDayKey ? (allEventsByDate.get(activeMobileDayKey) ?? []) : [];

  const SPAN_BAR_HEIGHT = 20;
  const SPAN_BAR_GAP = 2;
  const DAY_NUMBER_HEIGHT = 24;

  return (
    <div className={styles.wrapper}>
      <div className={styles.grid} role="table" aria-label="Calendar grid">
        {/* Day headers */}
        <div className={styles.headerRow} role="row">
          {WEEKDAY_HEADERS.map((day) => (
            <div key={day} className={styles.dayHeader} role="columnheader">{day}</div>
          ))}
        </div>

        {/* Week rows */}
        {weekRows.map((row) => {
          const rowBars = spanBarsByWeek.get(row.weekIndex) ?? [];
          const maxLane = rowBars.reduce((max, b) => Math.max(max, b.lane), -1);
          const spanBarSpace = maxLane >= 0 ? (maxLane + 1) * (SPAN_BAR_HEIGHT + SPAN_BAR_GAP) : 0;

          return (
            <div key={row.weekIndex} className={styles.weekRow} role="row">
              {/* Span bars (desktop >= 768px) */}
              {rowBars.map((bar) => (
                <button
                  key={`${bar.event.id}-w${bar.weekIndex}`}
                  type="button"
                  className={styles.spanBar}
                  style={{
                    top: `${DAY_NUMBER_HEIGHT + bar.lane * (SPAN_BAR_HEIGHT + SPAN_BAR_GAP)}px`,
                    left: `${(bar.startCol / 7) * 100}%`,
                    width: `${(bar.spanCols / 7) * 100}%`,
                    height: `${SPAN_BAR_HEIGHT}px`,
                  }}
                  onClick={() => onEventClick?.(bar.event.id)}
                  title={bar.event.title}
                  aria-label={bar.event.title}
                >
                  {bar.event.title}
                </button>
              ))}

              {/* Day cells */}
              {row.cells.map((cell) => {
                const dayEvents = eventsByDate.get(cell.dateKey) ?? [];
                const allDayEvents = allEventsByDate.get(cell.dateKey) ?? [];
                const isExpanded = expandedDayKey === cell.dateKey;
                const isSelectedMobileDay = activeMobileDayKey === cell.dateKey;
                const adjustedMax = Math.max(0, MAX_VISIBLE_EVENTS - (maxLane + 1));
                const visible = isExpanded ? dayEvents : dayEvents.slice(0, adjustedMax);
                const overflow = isExpanded ? 0 : dayEvents.length - visible.length;

                return (
                  <div
                    key={cell.dateKey}
                    role="cell"
                    className={clsx(styles.cell, !cell.isCurrentMonth && styles.cellOtherMonth)}
                  >
                    <button
                      type="button"
                      className={clsx(
                        styles.mobileDayButton,
                        isSelectedMobileDay && styles.mobileDayButtonSelected,
                      )}
                      onClick={() => setSelectedDay({ monthKey, dateKey: cell.dateKey })}
                      aria-pressed={isSelectedMobileDay}
                      aria-label={formatMobileDayAriaLabel(cell.dateKey, allDayEvents.length)}
                    >
                      <span className={styles.mobileDayNumber}>{cell.day}</span>
                      {allDayEvents.length > 0 && (
                        <span className={styles.mobileDots} aria-hidden="true">
                          {allDayEvents.slice(0, MAX_MOBILE_DOTS).map((ev) => (
                            <span
                              key={ev.id}
                              className={clsx(styles.eventDot, isMultiDay(ev, timeZone) && styles.eventDotSpan)}
                            />
                          ))}
                          {allDayEvents.length > MAX_MOBILE_DOTS && (
                            <span className={styles.mobileDotOverflow}>+</span>
                          )}
                        </span>
                      )}
                    </button>

                    <span className={styles.cellDay}>{cell.day}</span>
                    <div
                      className={styles.cellEvents}
                      style={spanBarSpace > 0 ? { marginTop: `${spanBarSpace + SPAN_BAR_GAP}px` } : undefined}
                    >
                      {visible.map((ev) => (
                        <button key={ev.id} type="button" className={styles.eventPill}
                          onClick={() => onEventClick?.(ev.id)} title={ev.title} aria-label={ev.title}>
                          {ev.title}
                        </button>
                      ))}
                      {overflow > 0 && (
                        <button
                          type="button"
                          className={styles.overflow}
                          onClick={(e) => {
                            e.stopPropagation();
                            setExpandedDayKey(cell.dateKey);
                          }}
                        >
                          +{overflow} more
                        </button>
                      )}
                      {isExpanded && dayEvents.length > adjustedMax && (
                        <button
                          type="button"
                          className={styles.overflow}
                          onClick={(e) => {
                            e.stopPropagation();
                            setExpandedDayKey(null);
                          }}
                        >
                          Show less
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>

      {/* Selected day event list (mobile < 768px) */}
      <section
        className={styles.mobileAgenda}
        aria-label={
          activeMobileDayKey
            ? `Events for ${formatAgendaDate(activeMobileDayKey)}`
            : "Selected day events"
        }
        aria-live="polite"
      >
        {activeMobileDayKey ? (
          <>
            <p className={styles.mobileAgendaHeading}>{formatAgendaDate(activeMobileDayKey)}</p>
            {activeMobileEvents.length > 0 ? (
              <ul className={styles.mobileAgendaList}>
                {activeMobileEvents.map((ev) => {
                  const meta = formatMobileEventMeta(ev, timeZone);
                  return (
                    <li key={ev.id} className={styles.mobileAgendaListItem}>
                      <button
                        type="button"
                        className={clsx(
                          styles.mobileAgendaItem,
                          isMultiDay(ev, timeZone) && styles.mobileAgendaItemSpan,
                        )}
                        onClick={() => onEventClick?.(ev.id)}
                      >
                        <span className={styles.mobileAgendaTitle}>{ev.title}</span>
                        {meta !== null && (
                          <span className={styles.mobileAgendaBadge}>{meta}</span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className={styles.mobileAgendaEmpty}>No events on this day.</p>
            )}
          </>
        ) : (
          <p className={styles.mobileAgendaEmpty}>
            {events.length > 0 ? "Tap a day to view events." : "No events this month."}
          </p>
        )}
      </section>
    </div>
  );
}
