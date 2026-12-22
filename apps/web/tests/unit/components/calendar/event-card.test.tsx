import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";

import { makeMockCalendarEvent } from "../../../helpers/calendar-fixtures.js";

// ── Mock CSS modules ──

vi.mock("../../../../src/components/calendar/event-card.module.css", () => ({
  default: {
    card: "card", header: "header", time: "time", badges: "badges",
    badge: "badge", projectBadge: "projectBadge", creatorBadge: "creatorBadge",
    titleRow: "titleRow", taskCheckbox: "taskCheckbox", taskCompleted: "taskCompleted",
    title: "title", location: "location", description: "description",
    actions: "actions", editButton: "editButton", deleteButton: "deleteButton",
  },
}));

import { EventCard } from "../../../../src/components/calendar/event-card.js";

// ── Tests ──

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

describe("calendar EventCard", () => {
  it("shows the start time as a wall-clock time with an AM/PM marker once the browser's zone applies", () => {
    // After mount the hook reads the browser's zone; pin it so the assertion does not depend on the runner.
    withTimeZone("UTC", () => render(<EventCard event={makeMockCalendarEvent({ startAt: "2026-03-20T14:00:00.000Z" })} />));

    expect(screen.getByRole("heading", { level: 3, name: "Recording Session" })).toBeInTheDocument();
    expect(screen.getByText("2:00 PM")).toBeInTheDocument();
  });

  it("server-renders the start time in the platform timezone, wherever the server runs", () => {
    // 14:00 UTC is 8:00 AM in Colorado and 11:00 PM in Australia; the markup must not depend on it.
    const markup = (timeZone: string): string =>
      withTimeZone(timeZone, () => renderToString(<EventCard event={makeMockCalendarEvent({ startAt: "2026-03-20T14:00:00.000Z" })} />));

    expect(withTimeZone("UTC", () => markup("UTC"))).toContain("8:00 AM");
    expect(markup("America/Denver")).toContain("8:00 AM");
    expect(markup("Australia/Brisbane")).toContain("8:00 AM");
  });

  it("shows 'All day' for an all-day event and reads nothing from the clock", () => {
    render(<EventCard event={makeMockCalendarEvent({ allDay: true, startAt: "not a date" })} />);

    expect(screen.getByText("All day")).toBeInTheDocument();
  });
});
