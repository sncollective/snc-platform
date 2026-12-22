import { useState, useCallback } from "react";
import { formatInTimeZone } from "date-fns-tz";

import { useTimeZone } from "./use-time-zone.js";
import type { CalendarViewMode } from "../components/calendar/view-toggle.js";

// ── Public Types ──

export interface UseCalendarNavigationReturn {
  readonly viewMode: CalendarViewMode;
  readonly setViewMode: (mode: CalendarViewMode) => void;
  readonly monthOffset: number;
  readonly monthLabel: string;
  readonly currentYear: number;
  readonly currentMonthIndex: number;
  readonly handlePrev: () => void;
  readonly handleNext: () => void;
}

// ── Public API ──

/**
 * Manage calendar view mode and month navigation state.
 *
 * "Now" is read in the timezone `useTimeZone` resolves: a server in UTC and a browser behind it
 * can sit in different months around a boundary, which would render a different grid on each side.
 */
export function useCalendarNavigation(): UseCalendarNavigationReturn {
  const timeZone = useTimeZone();
  const [viewMode, setViewMode] = useState<CalendarViewMode>("month");
  const [monthOffset, setMonthOffset] = useState(0);

  const now = new Date();
  // Month arithmetic on an absolute month index, so stepping from December lands in January.
  const absoluteMonth =
    Number(formatInTimeZone(now, timeZone, "yyyy")) * 12 +
    Number(formatInTimeZone(now, timeZone, "MM")) - 1 +
    monthOffset;
  const currentYear = Math.floor(absoluteMonth / 12);
  const currentMonthIndex = ((absoluteMonth % 12) + 12) % 12;
  const monthLabel = new Date(currentYear, currentMonthIndex, 1).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });

  const handlePrev = useCallback(() => {
    setMonthOffset((o) => o - 1);
  }, []);

  const handleNext = useCallback(() => {
    setMonthOffset((o) => o + 1);
  }, []);

  return {
    viewMode,
    setViewMode,
    monthOffset,
    monthLabel,
    currentYear,
    currentMonthIndex,
    handlePrev,
    handleNext,
  };
}
