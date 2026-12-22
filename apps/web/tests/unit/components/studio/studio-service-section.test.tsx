import { describe, it, expect } from "vitest";
import { render, screen, within } from "@testing-library/react";

import { STUDIO_SERVICES_SECTION } from "../../../../src/components/studio/studio-page-content.js";
import { StudioServiceSection } from "../../../../src/components/studio/studio-service-section.js";

const SERVICE_TITLES = [
  "Recording, Mixing & Mastering",
  "Audio & Podcast Production",
  "Live Field Recording",
  "Video, Photography & Release Support",
] as const;

describe("StudioServiceSection", () => {
  it("renders one section heading and exactly four service cards", () => {
    render(<StudioServiceSection />);

    expect(
      screen.getByRole("heading", { level: 2, name: STUDIO_SERVICES_SECTION.heading }),
    ).toBeInTheDocument();
    const headings = screen.getAllByRole("heading", { level: 3 });
    expect(headings.map((heading) => heading.textContent)).toEqual(
      expect.arrayContaining([...SERVICE_TITLES, STUDIO_SERVICES_SECTION.pricingApproach.label]),
    );
    expect(
      SERVICE_TITLES.map((title) => screen.getByRole("heading", { level: 3, name: title })),
    ).toHaveLength(4);
    const highlightCount = STUDIO_SERVICES_SECTION.cards.reduce(
      (sum, card) => sum + card.highlights.length,
      0,
    );
    // Four card items plus one list item per highlight.
    expect(screen.getAllByRole("listitem")).toHaveLength(4 + highlightCount);
  });

  it("carries no hourly rates or dollar figures on any card", () => {
    const { container } = render(<StudioServiceSection />);

    expect(container.textContent).not.toMatch(/\$\s?\d/);
    expect(screen.queryByText("From $30/hr")).not.toBeInTheDocument();
    expect(screen.queryByText("From $25/hr")).not.toBeInTheDocument();
    expect(screen.queryByText("Custom quote")).not.toBeInTheDocument();
  });

  it("renders the calm pricing-approach callout below the cards", () => {
    const { container } = render(<StudioServiceSection />);

    const callout = screen.getByRole("complementary", {
      name: STUDIO_SERVICES_SECTION.pricingApproach.label,
    });
    expect(within(callout).getByText(/quoted individually/)).toBeInTheDocument();
    expect(within(callout).getByText(/sliding-scale/)).toBeInTheDocument();
    expect(within(callout).getByText(/subject to availability/)).toBeInTheDocument();

    const cards = container.querySelector("ul");
    expect(cards).not.toBeNull();
    expect(
      cards!.compareDocumentPosition(callout) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("gives each card a stable anchor id", () => {
    const { container } = render(<StudioServiceSection />);

    for (const card of STUDIO_SERVICES_SECTION.cards) {
      const anchor = container.querySelector(`#service-${card.id}`);
      expect(anchor, `#service-${card.id}`).not.toBeNull();
      expect(anchor).toHaveTextContent(card.title);
    }
  });

  it("lists every highlight for a card", () => {
    render(<StudioServiceSection />);

    const recording = screen.getByRole("heading", { level: 3, name: SERVICE_TITLES[0] }).closest("li");
    expect(recording).not.toBeNull();
    for (const highlight of STUDIO_SERVICES_SECTION.cards[0]?.highlights ?? []) {
      expect(within(recording as HTMLElement).getByText(highlight)).toBeInTheDocument();
    }
  });
});
