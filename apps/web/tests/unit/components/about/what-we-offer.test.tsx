import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";

import { createRouterMock } from "../../../helpers/router-mock.js";
import { extractRouteComponent } from "../../../helpers/route-test-utils.js";

vi.mock("@tanstack/react-router", () => createRouterMock());

import { WhatWeOffer } from "../../../../src/components/about/what-we-offer.js";

const AboutPage = extractRouteComponent(() => import("../../../../src/routes/about.js"));

// ── Approved copy (2026-12-21) ──

const OFFERS = [
  {
    audience: "For fans",
    body: "An open and honest platform for following artists, a transparent way to support the creative work that S/NC is involved in, events, and content.",
  },
  {
    audience: "For creators",
    body: "Studio and artist services including recording, mixing, and mastering, physical release support, independent publishing, and video and audio production.",
  },
  {
    audience: "For industry professionals",
    body: "Freelance work with a pathway to cooperative membership, collaborators, merch, and events.",
  },
] as const;

describe("WhatWeOffer", () => {
  it('heads the section "What we offer" and names the section by that heading', () => {
    render(<WhatWeOffer />);

    const heading = screen.getByRole("heading", { level: 2, name: "What we offer" });
    expect(heading).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "What we offer" })).toContainElement(heading);
  });

  it("lists one card per audience with the approved copy, in order", () => {
    render(<WhatWeOffer />);

    const items = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(items).toHaveLength(OFFERS.length);
    items.forEach((item, index) => {
      const offer = OFFERS[index]!;
      expect(within(item).getByRole("heading", { level: 3 })).toHaveTextContent(offer.audience);
      expect(item).toHaveTextContent(offer.body);
    });
  });

  it("nests beneath a page's h1 rather than declaring its own", () => {
    render(<WhatWeOffer />);

    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
    expect(screen.getAllByRole("heading", { level: 3 })).toHaveLength(OFFERS.length);
  });

  it("uses no em dash in public copy", () => {
    const { container } = render(<WhatWeOffer />);

    expect(container.textContent).not.toContain("\u2014");
  });
});

describe("AboutPage (full platform)", () => {
  it("renders the shared section first among its sections", () => {
    render(<AboutPage />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("What is S/NC?");
    // The shared section leads the body, ahead of the standing copy, and keeps its h2 level there.
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "What we offer",
      "Philosophy",
      "Cooperative Structure",
      "Personnel",
      "Work with S/NC Studio",
      "Further Reading",
    ]);
    expect(within(screen.getByRole("region", { name: "What we offer" })).getAllByRole("heading", { level: 3 }))
      .toHaveLength(OFFERS.length);
  });

  it("keeps its incorporation copy: the About page is served only where the full platform is", () => {
    render(<AboutPage />);

    expect(screen.getByText(/Limited Cooperative Association/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Cooperative Structure" })).toBeInTheDocument();
  });
});
