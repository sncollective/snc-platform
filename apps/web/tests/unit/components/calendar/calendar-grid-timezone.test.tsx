import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { renderToString } from "react-dom/server";

import { makeMockCalendarEvent } from "../../../helpers/calendar-fixtures.js";

// ── Mock CSS module (stable class names) ──

vi.mock("../../../../src/components/calendar/calendar-grid.module.css", () => ({
  default: {
    wrapper: "wrapper",
    grid: "grid",
    headerRow: "headerRow",
    dayHeader: "dayHeader",
    weekRow: "weekRow",
    cell: "cell",
    cellOtherMonth: "cellOtherMonth",
    mobileDayButton: "mobileDayButton",
    mobileDayButtonSelected: "mobileDayButtonSelected",
    mobileDayNumber: "mobileDayNumber",
    mobileDots: "mobileDots",
    eventDot: "eventDot",
    eventDotSpan: "eventDotSpan",
    mobileDotOverflow: "mobileDotOverflow",
    cellDay: "cellDay",
    cellEvents: "cellEvents",
    eventPill: "eventPill",
    spanBar: "spanBar",
    overflow: "overflow",
    mobileAgenda: "mobileAgenda",
    mobileAgendaHeading: "mobileAgendaHeading",
    mobileAgendaList: "mobileAgendaList",
    mobileAgendaListItem: "mobileAgendaListItem",
    mobileAgendaItem: "mobileAgendaItem",
    mobileAgendaItemSpan: "mobileAgendaItemSpan",
    mobileAgendaTitle: "mobileAgendaTitle",
    mobileAgendaBadge: "mobileAgendaBadge",
    mobileAgendaEmpty: "mobileAgendaEmpty",
  },
}));

import { CalendarGrid } from "../../../../src/components/calendar/calendar-grid.js";

// ── Helpers ──

/** An evening show in Colorado that is already the next day in UTC: 9:30 PM on June 15 in Denver. */
const EVENING_SHOW = makeMockCalendarEvent({
  id: "evt-evening",
  title: "Evening Show",
  startAt: "2026-06-16T03:30:00.000Z",
  endAt: "2026-06-16T05:30:00.000Z",
});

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

/** The day number of the cell holding the event pill, read from markup or a live container. */
const dayHolding = (root: HTMLElement | Document): string | null =>
  Array.from(root.querySelectorAll(".eventPill"))
    .find((pill) => pill.textContent === "Evening Show")
    ?.closest('[role="cell"]')
    ?.querySelector(".cellDay")?.textContent ?? null;

const serverMarkup = (): Document =>
  new DOMParser().parseFromString(
    renderToString(<CalendarGrid events={[EVENING_SHOW]} year={2026} month={5} />),
    "text/html",
  );

// ── Tests ──

describe("CalendarGrid timezone", () => {
  it("server-renders an evening event on its Colorado day, wherever the server runs", () => {
    const utc = withTimeZone("UTC", serverMarkup);
    expect(dayHolding(utc)).toBe("15");

    const denver = withTimeZone("America/Denver", serverMarkup);
    expect(dayHolding(denver)).toBe("15");

    const brisbane = withTimeZone("Australia/Brisbane", serverMarkup);
    expect(dayHolding(brisbane)).toBe("15");
  });

  it("renders the same day it server-rendered when the browser is in the platform's zone", () => {
    const { container } = withTimeZone("America/Denver", () =>
      render(<CalendarGrid events={[EVENING_SHOW]} year={2026} month={5} />),
    );

    expect(dayHolding(container)).toBe("15");
  });

  it("regroups to the browser's own zone after mount", () => {
    // In UTC the show starts on June 16; that regrouping is a post-mount re-render, never a mismatch.
    const { container } = withTimeZone("UTC", () =>
      render(<CalendarGrid events={[EVENING_SHOW]} year={2026} month={5} />),
    );

    expect(dayHolding(container)).toBe("16");
  });
});
