import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { UpcomingEvent } from "@snc/shared";

// ── Import component under test ──

import { EventCard } from "../../../../src/components/landing/event-card.js";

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

describe("EventCard", () => {
  it("renders date badge, title, type tag, location, and creator", () => {
    render(<EventCard event={makeMockUpcomingEvent()} reminded={false} />);

    expect(screen.getByText("Test Show")).toBeInTheDocument();
    expect(screen.getByText("Show")).toBeInTheDocument();
    expect(screen.getByText("Studio A")).toBeInTheDocument();
    expect(screen.getByText("Test Creator")).toBeInTheDocument();
    // Date badge — June 15
    expect(screen.getByText("JUN")).toBeInTheDocument();
    expect(screen.getByText("15")).toBeInTheDocument();
    expect(screen.getByRole("article")).toHaveAttribute("data-item-voice", "tv");
  });

  it("links the location to an encoded map search that opens in a new tab", () => {
    const location = "The Whiskey, 123 Main St & 5th Ave";
    render(<EventCard event={makeMockUpcomingEvent({ location })} reminded={false} />);

    const locationLink = screen.getByRole("link", { name: location });
    expect(locationLink).toHaveAttribute(
      "href",
      "https://www.google.com/maps/search/?api=1&query=The%20Whiskey%2C%20123%20Main%20St%20%26%205th%20Ave",
    );
    expect(locationLink).toHaveAttribute("target", "_blank");
    expect(locationLink).toHaveAttribute("rel", "noopener noreferrer");
    expect(locationLink.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });

  it("maps recording sessions to the studio unit and unknown types to parent", () => {
    const { rerender } = render(
      <EventCard
        event={makeMockUpcomingEvent({ eventType: "recording-session" })}
        reminded={false}
      />,
    );
    expect(screen.getByRole("article")).toHaveAttribute("data-item-voice", "studio");
    expect(screen.getByRole("article").getAttribute("style")).toContain(
      "--item-unit-accent: var(--voice-studio-accent)",
    );

    rerender(
      <EventCard event={makeMockUpcomingEvent({ eventType: "custom-type" })} reminded={false} />,
    );
    expect(screen.getByRole("article")).toHaveAttribute("data-item-voice", "parent");
    expect(screen.getByRole("article").getAttribute("style") ?? "").not.toContain("--item-unit");
  });

  it("hides the location link when location is empty or null", () => {
    const { rerender } = render(
      <EventCard event={makeMockUpcomingEvent({ location: "" })} reminded={false} />,
    );
    expect(screen.queryByRole("link")).not.toBeInTheDocument();

    rerender(
      <EventCard
        event={makeMockUpcomingEvent({ location: null as unknown as string })}
        reminded={false}
      />,
    );
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("shows raw string for custom event type not in DEFAULT_EVENT_TYPE_LABELS", () => {
    render(<EventCard event={makeMockUpcomingEvent({ eventType: "custom-type" })} reminded={false} />);

    expect(screen.getByText("custom-type")).toBeInTheDocument();
  });

  it("remind button calls onToggleRemind when clicked", async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    render(<EventCard event={makeMockUpcomingEvent()} reminded={false} onToggleRemind={onToggle} />);

    await user.click(screen.getByRole("button", { name: /remind me about/i }));
    expect(onToggle).toHaveBeenCalledOnce();
  });

  it("remind button is disabled when isToggling is true", () => {
    render(<EventCard event={makeMockUpcomingEvent()} reminded={false} isToggling />);

    const remindButton = screen.getByRole("button", { name: /remind me about/i });
    expect(remindButton).toBeDisabled();
  });

  it("shows 'Remove reminder' aria-label when reminded is true", () => {
    render(<EventCard event={makeMockUpcomingEvent()} reminded />);

    expect(screen.getByRole("button", { name: /remove reminder for test show/i })).toBeInTheDocument();
  });

  it("shows 'Remind me about' aria-label when reminded is false", () => {
    render(<EventCard event={makeMockUpcomingEvent()} reminded={false} />);

    expect(screen.getByRole("button", { name: /remind me about test show/i })).toBeInTheDocument();
  });
});
