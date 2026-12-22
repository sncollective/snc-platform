import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render } from "@testing-library/react";
import { renderToString } from "react-dom/server";

import { DEFAULT_TIMEZONE } from "../../../src/lib/format.js";

// ── Hook under test ──

import { useCalendarNavigation } from "../../../src/hooks/use-calendar-navigation.js";

// ── Probe ──

type NavState = {
  viewMode: string;
  monthOffset: number;
  monthLabel: string;
  currentYear: number;
  currentMonthIndex: number;
};

/**
 * Renders the navigation state as one span per field, so server markup (which runs no effects) and
 * the mounted view can both be read back as plain text.
 */
function Probe(): React.ReactElement {
  const nav = useCalendarNavigation();
  const state: NavState = {
    viewMode: nav.viewMode,
    monthOffset: nav.monthOffset,
    monthLabel: nav.monthLabel,
    currentYear: nav.currentYear,
    currentMonthIndex: nav.currentMonthIndex,
  };
  return (
    <>
      <span data-testid="nav" data-state={JSON.stringify(state)} />
      <button type="button" onClick={nav.handleNext}>next</button>
      <button type="button" onClick={nav.handlePrev}>prev</button>
      <button type="button" onClick={() => nav.setViewMode("timeline")}>timeline</button>
    </>
  );
}

// ── Lifecycle ──

/** 03:30 UTC on January 1 is still the evening of December 31 in Colorado. */
const MONTH_BOUNDARY = new Date("2027-01-01T03:30:00.000Z");

const withTimeZone = <T,>(timeZone: string, run: () => T): T => {
  const original = process.env.TZ;
  process.env.TZ = timeZone;
  try {
    return run();
  } finally {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  }
};

const stateOf = (element: Element | null): NavState =>
  JSON.parse(element?.getAttribute("data-state") ?? "{}") as NavState;

/** What the server renders: markup only, so no effect has switched to the browser's zone yet. */
const serverState = (): NavState =>
  stateOf(new DOMParser().parseFromString(renderToString(<Probe />), "text/html").querySelector('[data-testid="nav"]'));

const mountedState = (container: HTMLElement): NavState => stateOf(container.querySelector('[data-testid="nav"]'));

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(MONTH_BOUNDARY);
});

afterEach(() => {
  vi.useRealTimers();
});

// ── Tests ──

describe("useCalendarNavigation", () => {
  it("server-renders the current month in the platform timezone, wherever the server runs", () => {
    // A UTC server would otherwise say January.
    expect(withTimeZone("UTC", serverState)).toMatchObject({
      monthLabel: "December 2026",
      currentYear: 2026,
      currentMonthIndex: 11,
      monthOffset: 0,
      viewMode: "month",
    });
    expect(withTimeZone("America/Denver", serverState)).toMatchObject({ monthLabel: "December 2026", currentYear: 2026 });
  });

  it("hydrates with the server's month, then follows the browser's zone after mount", () => {
    // The first client render equals the server markup above; only after mount does the browser's
    // own zone apply (UTC here, where it is already January).
    const { container } = withTimeZone("UTC", () => render(<Probe />));

    expect(mountedState(container)).toMatchObject({ monthLabel: "January 2027", currentYear: 2027, currentMonthIndex: 0 });
  });

  it("keeps the same month after mount when the browser is in the platform's zone", () => {
    const { container } = withTimeZone(DEFAULT_TIMEZONE, () => render(<Probe />));

    expect(mountedState(container)).toMatchObject({ monthLabel: "December 2026", currentYear: 2026, currentMonthIndex: 11 });
  });

  it("steps across the year boundary in both directions", () => {
    const { container } = withTimeZone(DEFAULT_TIMEZONE, () => render(<Probe />));
    const button = (label: string): HTMLButtonElement =>
      Array.from(container.querySelectorAll("button")).find((b) => b.textContent === label) as HTMLButtonElement;

    act(() => button("next").click());
    expect(mountedState(container)).toMatchObject({ monthOffset: 1, monthLabel: "January 2027", currentYear: 2027, currentMonthIndex: 0 });

    act(() => button("prev").click());
    act(() => button("prev").click());
    expect(mountedState(container)).toMatchObject({ monthOffset: -1, monthLabel: "November 2026", currentYear: 2026, currentMonthIndex: 10 });
  });

  it("switches the view mode without touching the month", () => {
    const { container } = render(<Probe />);
    const timeline = Array.from(container.querySelectorAll("button")).find((b) => b.textContent === "timeline");

    act(() => timeline?.click());

    expect(mountedState(container)).toMatchObject({ viewMode: "timeline", monthOffset: 0 });
  });
});
