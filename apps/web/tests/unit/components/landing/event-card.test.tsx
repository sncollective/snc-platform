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

  it("lays its children out in the order the phone grid places them: date badge, details, then the action", () => {
    // On a phone the card is a two-column grid: the badge spans both rows in column one, the
    // details take row one of column two and the action row two. That placement is by order of
    // the children, so the JSX order is part of the layout contract.
    const { rerender } = render(<EventCard event={makeMockUpcomingEvent()} reminded={false} />);

    const [badge, details, action, ...rest] = Array.from(screen.getByRole("article").children);
    expect(rest).toHaveLength(0);
    expect(badge).toHaveTextContent("JUN15");
    expect(details).toHaveTextContent("Test Show");
    expect(action).toBe(screen.getByRole("button", { name: /remind me about/i }));

    // A ticketed Bandsintown show puts its ticket link in the same slot.
    rerender(
      <EventCard
        event={makeMockUpcomingEvent({
          source: "bandsintown",
          localDatetime: "2096-08-15T22:00:00",
          ticketUrl: "https://tickets.example/1",
        })}
        reminded={false}
      />,
    );
    const children = Array.from(screen.getByRole("article").children);
    expect(children).toHaveLength(3);
    expect(children[2]).toBe(
      screen.getByRole("link", { name: "Tickets for Test Show (opens in new tab)" }),
    );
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

  // ── Bandsintown shows ──

  it("reads the date badge from the venue-local datetime with no timezone shift", () => {
    // 2096-08-15T22:00:00 read as UTC is Aug 15; in a browser at UTC-5 the instant would read Aug 15 17:00,
    // and at UTC+10 it would read Aug 16. The card must always say AUG / 15.
    const originalTz = process.env.TZ;
    process.env.TZ = "Australia/Brisbane";
    try {
      const { unmount } = render(
        <EventCard
          event={makeMockUpcomingEvent({ source: "bandsintown", localDatetime: "2096-08-15T22:00:00" })}
          reminded={false}
        />,
      );
      expect(screen.getByText("AUG")).toBeInTheDocument();
      expect(screen.getByText("15")).toBeInTheDocument();
      unmount();

      process.env.TZ = "America/Los_Angeles";
      render(
        <EventCard
          event={makeMockUpcomingEvent({ source: "bandsintown", localDatetime: "2096-08-15T01:00:00" })}
          reminded={false}
        />,
      );
      expect(screen.getByText("AUG")).toBeInTheDocument();
      expect(screen.getByText("15")).toBeInTheDocument();
    } finally {
      if (originalTz === undefined) delete process.env.TZ;
      else process.env.TZ = originalTz;
    }
  });

  it("reads a calendar event's badge in the platform's timezone, so a UTC server and a US browser agree", () => {
    // 2026-06-16T03:30:00Z is 9:30 PM on June 15 in Colorado: an evening show that crosses midnight
    // in UTC. The badge must say JUN / 15 wherever it is rendered, not JUL / 16 on a UTC server.
    const originalTz = process.env.TZ;
    try {
      process.env.TZ = "UTC";
      const { unmount } = render(
        <EventCard event={makeMockUpcomingEvent({ source: "calendar", localDatetime: null, startAt: "2026-06-16T03:30:00.000Z" })} reminded={false} />,
      );
      expect(screen.getByText("JUN")).toBeInTheDocument();
      expect(screen.getByText("15")).toBeInTheDocument();
      unmount();

      process.env.TZ = "America/Denver";
      const second = render(
        <EventCard event={makeMockUpcomingEvent({ source: "calendar", localDatetime: null, startAt: "2026-06-16T03:30:00.000Z" })} reminded={false} />,
      );
      expect(screen.getByText("JUN")).toBeInTheDocument();
      expect(screen.getByText("15")).toBeInTheDocument();
      second.unmount();

      process.env.TZ = "Australia/Brisbane";
      render(
        <EventCard event={makeMockUpcomingEvent({ source: "calendar", localDatetime: null, startAt: "2026-06-16T03:30:00.000Z" })} reminded={false} />,
      );
      expect(screen.getByText("JUN")).toBeInTheDocument();
      expect(screen.getByText("15")).toBeInTheDocument();
    } finally {
      if (originalTz === undefined) delete process.env.TZ;
      else process.env.TZ = originalTz;
    }
  });

  it("keeps reading a calendar event's badge from its instant", () => {
    render(<EventCard event={makeMockUpcomingEvent({ source: "calendar", localDatetime: null })} reminded={false} />);

    expect(screen.getByText("JUN")).toBeInTheDocument();
    expect(screen.getByText("15")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /remind me about/i })).toBeInTheDocument();
  });

  it("links a Bandsintown show to its ticket page instead of offering a reminder", () => {
    const onToggle = vi.fn();
    render(
      <EventCard
        event={makeMockUpcomingEvent({
          source: "bandsintown",
          localDatetime: "2096-08-15T22:00:00",
          ticketUrl: "https://tickets.example/1",
          externalUrl: "https://www.bandsintown.com/e/1",
        })}
        reminded={false}
        onToggleRemind={onToggle}
      />,
    );

    const action = screen.getByRole("link", { name: "Tickets for Test Show (opens in new tab)" });
    expect(action).toHaveAttribute("href", "https://tickets.example/1");
    expect(action).toHaveAttribute("target", "_blank");
    expect(action).toHaveAttribute("rel", "noopener noreferrer");
    expect(action.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(screen.queryByRole("button")).toBeNull();
    expect(onToggle).not.toHaveBeenCalled();
  });

  it("falls back to the Bandsintown event page when there is no ticket offer", () => {
    render(
      <EventCard
        event={makeMockUpcomingEvent({ source: "bandsintown", localDatetime: "2096-08-15T22:00:00", ticketUrl: null, externalUrl: "https://www.bandsintown.com/e/1" })}
        reminded={false}
      />,
    );

    expect(screen.getByRole("link", { name: "Show for Test Show (opens in new tab)" })).toHaveAttribute(
      "href",
      "https://www.bandsintown.com/e/1",
    );
  });

  it("renders no control at all for a Bandsintown show without any safe link", () => {
    render(
      <EventCard
        event={makeMockUpcomingEvent({ source: "bandsintown", localDatetime: "2096-08-15T22:00:00", ticketUrl: null, externalUrl: null, location: "" })}
        reminded={false}
      />,
    );

    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByText("Show")).toBeInTheDocument();
  });

  it("ignores external URLs on a calendar event and keeps the reminder bell", () => {
    render(
      <EventCard
        event={makeMockUpcomingEvent({ source: "calendar", ticketUrl: "https://tickets.example/1", externalUrl: "https://www.bandsintown.com/e/1" })}
        reminded
        onToggleRemind={vi.fn()}
      />,
    );

    expect(screen.queryByRole("link", { name: /Test Show/ })).toBeNull();
    expect(screen.getByRole("button", { name: /remove reminder for test show/i })).toBeInTheDocument();
  });
});
