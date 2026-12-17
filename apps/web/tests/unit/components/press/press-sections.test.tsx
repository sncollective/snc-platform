import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import {
  AboutSection,
  HighlightsSection,
  LiveDatesSection,
  MembersSection,
  PressFooter,
  QuotesSection,
} from "../../../../src/components/press/press-sections.js";
import { StreamingServices } from "../../../../src/components/press/streaming-services.js";
import {
  makeDeliveredPressContent,
  makeDeliveredPressImage,
} from "../../../helpers/press-fixtures.js";

describe("press shared sections", () => {
  it("renders semantic biography paragraphs, credits, member options, and highlight limits", () => {
    const content = makeDeliveredPressContent();
    const { rerender } = render(<AboutSection content={content} />);

    expect(screen.getByRole("heading", { name: "About" })).toBeInTheDocument();
    expect(screen.getByText("First biography paragraph.")).toBeInTheDocument();
    expect(screen.getByText("Second biography paragraph.")).toBeInTheDocument();
    expect(screen.getByText("about credit")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "about alt" })).toHaveAttribute("srcset");

    rerender(<MembersSection members={content.members} showBio />);
    expect(screen.getByText("LeAnna biography")).toBeInTheDocument();

    rerender(<MembersSection members={content.members} showBio={false} />);
    expect(screen.queryByText("LeAnna biography")).not.toBeInTheDocument();

    rerender(<HighlightsSection highlights={content.highlights} limit={2} />);
    expect(screen.getByText("The Illusionist")).toBeInTheDocument();
    expect(screen.getByText("Get to You")).toBeInTheDocument();
    expect(screen.queryByText("Survived By")).not.toBeInTheDocument();
  });

  it("infers services, keeps creator labels, and secures outbound links", () => {
    const links = makeDeliveredPressContent().streamingLinks;
    render(<StreamingServices links={links} />);

    for (const label of ["Spotify", "Bandcamp", "Official site"]) {
      const link = screen.getByRole("link", { name: `Listen on ${label}` });
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
      expect(within(link).getByText(label)).toBeInTheDocument();
      expect(link.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    }
  });

  it("renders live rows and exact press contact without inventing content", () => {
    render(
      <>
        <LiveDatesSection
          dates={[{ id: "1", dateTime: "2026-09-12", dateLabel: "Sep 12, 2026", venue: "The Mishawaka", city: "Bellvue, CO", ticketUrl: "https://tickets.example/1" }]}
          liveDatesUrl="https://www.bandsintown.com/a/animal-future"
        />
        <PressFooter email="press@s-nc.org" fullPressPdfUrl="/press.pdf" oneSheetUrl="/one-sheet.pdf" />
      </>,
    );

    expect(screen.getByRole("heading", { name: "Live dates" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Tickets ↗" })).toHaveAttribute("rel", "noopener noreferrer");
    expect(screen.getByRole("link", { name: "press@s-nc.org" })).toHaveAttribute("href", "mailto:press@s-nc.org");
  });

  it("labels each live date with its own CTA and renders no link for a row without a safe URL", () => {
    const { container } = render(
      <LiveDatesSection
        dates={[
          { id: "1", dateTime: "2026-08-15T22:00:00", dateLabel: "Aug 15, 2026", venue: "The Mishawaka", city: "Bellvue, CO", ticketUrl: "https://tickets.example/1", ctaLabel: "Tickets" },
          { id: "2", dateTime: "2026-09-02T19:00:00", dateLabel: "Sep 2, 2026", venue: "The Aggie", city: "Fort Collins, CO", ticketUrl: "https://www.bandsintown.com/e/2", ctaLabel: "RSVP" },
          { id: "3", dateTime: "2026-10-10T20:00:00", dateLabel: "Oct 10, 2026", venue: "Nowhere", city: "", ticketUrl: null },
        ]}
      />,
    );

    expect(screen.getByRole("link", { name: "Tickets ↗" })).toHaveAttribute("href", "https://tickets.example/1");
    expect(screen.getByRole("link", { name: "RSVP ↗" })).toHaveAttribute("href", "https://www.bandsintown.com/e/2");
    expect(screen.getByText("Oct 10, 2026")).toBeInTheDocument();
    expect(container.querySelectorAll("a")).toHaveLength(2);
    expect(screen.queryByRole("link", { name: /Nowhere/ })).toBeNull();
  });

  it("falls back to the default CTA label and keeps the time element machine-readable", () => {
    render(
      <LiveDatesSection
        dates={[{ id: "1", dateTime: "2026-08-15T22:00:00", dateLabel: "Aug 15, 2026", venue: "V", city: "C", ticketUrl: "https://tickets.example/1" }]}
      />,
    );
    expect(screen.getByRole("link", { name: "Tickets ↗" })).toBeInTheDocument();
    expect(screen.getByText("Aug 15, 2026")).toHaveAttribute("dateTime", "2026-08-15T22:00:00");
  });

  it("renders the photography credits line in the press footer", () => {
    render(
      <PressFooter
        email="press@s-nc.org"
        photographyCredits="Daniel Melchior"
        fullPressPdfUrl="/press.pdf"
        oneSheetUrl="/one-sheet.pdf"
      />,
    );
    expect(screen.getByText("Photography: Daniel Melchior")).toBeInTheDocument();
  });

  it("renders attributed press quotes with an optional source link", () => {
    const { container } = render(
      <QuotesSection quotes={[
        { text: "Electric stage energy.", source: "Fort Collins Music Association", url: "https://focoma.org/artist/65/animal-future" },
        { text: "Raw and unpredictable.", source: "Scene Zine" },
      ]} />,
    );

    expect(container.querySelectorAll("blockquote")).toHaveLength(2);
    expect(screen.getByText(/Electric stage energy/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Fort Collins Music Association" })).toHaveAttribute(
      "href",
      "https://focoma.org/artist/65/animal-future",
    );
    expect(screen.getByText(/Scene Zine/)).toBeInTheDocument();
  });

  it("renders the booking contact alongside the press contact when present", () => {
    render(
      <PressFooter
        email="press@s-nc.org"
        bookingEmail="booking@s-nc.org"
        fullPressPdfUrl="/press.pdf"
        oneSheetUrl="/one-sheet.pdf"
      />,
    );

    expect(screen.getByRole("link", { name: "press@s-nc.org" })).toHaveAttribute("href", "mailto:press@s-nc.org");
    expect(screen.getByRole("link", { name: "booking@s-nc.org" })).toHaveAttribute("href", "mailto:booking@s-nc.org");
  });

  it("omits empty sections and never renders broken image sources", () => {
    const sparse = makeDeliveredPressContent({
      shortBio: null,
      longBio: null,
      forFansOf: [],
      aboutPhoto: null,
      members: [],
      highlights: [],
      streamingLinks: [],
      liveDatesUrl: null,
    });
    const { container } = render(
      <>
        <AboutSection content={sparse} />
        <MembersSection members={sparse.members} showBio />
        <HighlightsSection highlights={sparse.highlights} limit={2} />
        <LiveDatesSection />
        <StreamingServices links={sparse.streamingLinks} />
      </>,
    );

    expect(container).toBeEmptyDOMElement();
    expect(container.querySelector('img[src=""]')).not.toBeInTheDocument();
  });

  it("preserves image alt text and overlay credit verbatim", () => {
    const image = makeDeliveredPressImage("cover", { alt: "Specific cover description", credit: "© Exact Credit" });
    render(<HighlightsSection highlights={[{ eyebrow: "New", title: "Record", coverArt: image }]} limit={2} />);
    expect(screen.getByRole("img", { name: "Specific cover description" })).toBeInTheDocument();
    expect(screen.getByText("© Exact Credit")).toBeInTheDocument();
  });
});
