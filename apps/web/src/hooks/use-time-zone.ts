import { useEffect, useState } from "react";

import { DEFAULT_TIMEZONE, getUserTimezone } from "../lib/format.js";

// ── Public API ──

/**
 * The timezone calendar views read dates in: the platform default during server rendering and the
 * first client render, then the browser's own.
 *
 * Both sides start from the same fixed zone, so the hydrated markup matches the server's exactly;
 * the regrouping to the browser's "today" happens after mount, as a plain re-render.
 */
export function useTimeZone(): string {
  const [timeZone, setTimeZone] = useState(DEFAULT_TIMEZONE);

  useEffect(() => {
    setTimeZone(getUserTimezone());
  }, []);

  return timeZone;
}
