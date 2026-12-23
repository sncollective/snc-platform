import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import type { UpcomingEvent } from "@snc/shared";

// ── Import component under test ──

import { ComingUp } from "../../../../src/components/landing/coming-up.js";

// ── Fixtures ──

function makeMockUpcomingEvent(overrides?: Partial<UpcomingEvent>): UpcomingEvent {
  return {
    id: "event-1",
    title: "Test Show",
    description: "A test event",
    startAt: "2026-06-15T18:00:00.000Z",
    endAt: "2026-06-15T20:00:00.000Z",
    allDay: false,
    eventType: "show",
    location: "Studio A",
    creatorId: "user-1",
    creatorName: "Test Creator",
    reminded: false,
    ...overrides,
  };
}

// ── Tests ──

describe("ComingUp", () => {
  it("renders one card per event inside the list that carries the count", () => {
    const events = [
      makeMockUpcomingEvent({ id: "ev-1", title: "First Event" }),
      makeMockUpcomingEvent({ id: "ev-2", title: "Second Event" }),
    ];

    render(<ComingUp events={events} />);

    const cards = screen.getAllByRole("article");
    expect(cards).toHaveLength(2);
    expect(cards[0]).toHaveTextContent("First Event");
    expect(cards[1]).toHaveTextContent("Second Event");
    // Both cards sit in the one list that carries the count.
    expect(cards[0]?.parentElement).toBe(cards[1]?.parentElement);
    expect(cards[0]?.parentElement).toHaveAttribute("data-count", "2");
  });

  it("counts a single event as one, so the grid keeps it in a lone column", () => {
    render(<ComingUp events={[makeMockUpcomingEvent()]} />);

    expect(screen.getByRole("article").parentElement).toHaveAttribute("data-count", "1");
  });

  it("renders nothing when no event is scheduled", () => {
    // A landing section with nothing to show is omitted, not left as an empty box.
    const { container } = render(<ComingUp events={[]} />);

    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByRole("heading", { name: "Coming Up" })).toBeNull();
  });
});
