import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import type { BandsintownShow } from "@snc/shared";

import { CreatorShowsSection } from "../../../../src/components/creators/creator-shows-section.js";

vi.mock("../../../../src/styles/detail-section.module.css", () => ({
  default: { section: "section", sectionHeading: "sectionHeading" },
}));

const makeShow = (overrides: Partial<BandsintownShow> = {}): BandsintownShow => ({
  id: "show-1",
  title: "Live at the Mishawaka",
  description: "",
  localDatetime: "2096-08-15T22:00:00",
  startsAt: "2096-08-15T22:00:00.000Z",
  venueName: "The Mishawaka",
  venueCity: "Bellvue",
  venueRegion: "CO",
  venueCountry: "United States",
  venueType: "Venue",
  eventUrl: "https://www.bandsintown.com/e/139838659",
  ticketUrl: "https://tickets.example/139838659",
  lineup: [],
  ...overrides,
});

describe("CreatorShowsSection", () => {
  it("renders nothing when there are no shows", () => {
    const { container } = render(<CreatorShowsSection shows={[]} artistUrl="https://www.bandsintown.com/a/1" />);

    expect(container).toBeEmptyDOMElement();
  });

  it("carries the page's heading class so Upcoming Shows matches its sibling sections", () => {
    render(
      <CreatorShowsSection
        shows={[makeShow()]}
        artistUrl="https://www.bandsintown.com/a/1"
        headingClassName="page-section-heading"
      />,
    );

    expect(screen.getByRole("heading", { level: 2, name: "Upcoming Shows" })).toHaveClass(
      "page-section-heading",
    );
  });

  it("renders a level-two heading and one row per show with venue-local date, venue and location", () => {
    render(
      <CreatorShowsSection
        shows={[makeShow(), makeShow({ id: "show-2", title: "Acoustic set", localDatetime: "2096-09-02T19:00:00", venueName: "The Aggie", venueCity: "Fort Collins", ticketUrl: null })]}
        artistUrl="https://www.bandsintown.com/a/15532000-animal-future"
      />,
    );

    const heading = screen.getByRole("heading", { level: 2, name: "Upcoming Shows" });
    const section = heading.closest("section");
    expect(section).not.toBeNull();
    const rows = within(section as HTMLElement).getAllByRole("listitem");
    expect(rows).toHaveLength(2);

    expect(screen.getByText("Aug 15, 2096")).toHaveAttribute("dateTime", "2096-08-15T22:00:00");
    expect(screen.getByText("Live at the Mishawaka")).toBeInTheDocument();
    expect(screen.getByText("The Mishawaka")).toBeInTheDocument();
    expect(screen.getByText("Bellvue, CO, United States")).toBeInTheDocument();
    expect(screen.getByText("Sep 2, 2096")).toHaveAttribute("dateTime", "2096-09-02T19:00:00");
  });

  it("links the ticket offer, falls back to the Bandsintown event page, and names the new tab", () => {
    render(
      <CreatorShowsSection
        shows={[
          makeShow(),
          makeShow({ id: "show-2", title: "Acoustic set", ticketUrl: null, eventUrl: "https://www.bandsintown.com/e/2" }),
          makeShow({ id: "show-3", title: "Secret show", ticketUrl: null, eventUrl: null }),
        ]}
        artistUrl={null}
      />,
    );

    const tickets = screen.getByRole("link", { name: "Tickets for Live at the Mishawaka (opens in new tab)" });
    expect(tickets).toHaveAttribute("href", "https://tickets.example/139838659");
    expect(tickets).toHaveAttribute("target", "_blank");
    expect(tickets).toHaveAttribute("rel", "noopener noreferrer");

    const rsvp = screen.getByRole("link", { name: "RSVP for Acoustic set (opens in new tab)" });
    expect(rsvp).toHaveAttribute("href", "https://www.bandsintown.com/e/2");

    expect(screen.queryByRole("link", { name: /Secret show/ })).toBeNull();
    expect(screen.getByText("Secret show")).toBeInTheDocument();
  });

  it("adds the Bandsintown attribution only when an artist page is known", () => {
    const { rerender } = render(<CreatorShowsSection shows={[makeShow()]} artistUrl={null} />);
    expect(screen.queryByRole("link", { name: "More on Bandsintown ↗" })).toBeNull();

    rerender(<CreatorShowsSection shows={[makeShow()]} artistUrl="https://www.bandsintown.com/a/15532000-animal-future" />);
    const attribution = screen.getByRole("link", { name: "More on Bandsintown ↗" });
    expect(attribution).toHaveAttribute("href", "https://www.bandsintown.com/a/15532000-animal-future");
    expect(attribution).toHaveAttribute("rel", "noopener noreferrer");
  });
});
