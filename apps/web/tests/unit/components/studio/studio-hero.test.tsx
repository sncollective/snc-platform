import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";

import { createRouterMock } from "../../../helpers/router-mock.js";
import { STUDIO_HERO } from "../../../../src/components/studio/studio-page-content.js";
import { StudioHero } from "../../../../src/components/studio/studio-hero.js";

vi.mock("@tanstack/react-router", () => createRouterMock());

describe("StudioHero", () => {
  it("renders the page heading and the Northern Colorado positioning copy", () => {
    render(<StudioHero freeDemoEnabled={false} />);

    expect(
      screen.getByRole("heading", { level: 1, name: "S/NC Studio" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Northern Colorado/)).toHaveTextContent(STUDIO_HERO.lede);
  });

  it("renders the primary inquiry link to the inquiry page at the top of the page", () => {
    render(<StudioHero freeDemoEnabled={false} />);

    const link = screen.getByRole("link", { name: "Submit a Studio inquiry" });
    expect(link).toHaveAttribute("href", "/studio/inquire");
    expect(link).toHaveTextContent(STUDIO_HERO.primaryCta.label);
  });

  it("shows the free demo note while the offer is open", () => {
    render(<StudioHero freeDemoEnabled />);

    expect(screen.getByText(STUDIO_HERO.freeDemoNote.label)).toBeInTheDocument();
    expect(screen.getByText(STUDIO_HERO.freeDemoNote.text)).toBeInTheDocument();
  });

  it("hides the free demo note once the offer is closed", () => {
    render(<StudioHero freeDemoEnabled={false} />);

    expect(screen.queryByText(STUDIO_HERO.freeDemoNote.label)).not.toBeInTheDocument();
    expect(screen.queryByText(STUDIO_HERO.freeDemoNote.text)).not.toBeInTheDocument();
  });

  it("keeps the page's only h1 and never skips a heading level", () => {
    const { container } = render(<StudioHero freeDemoEnabled />);

    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(container.querySelector("h2, h3, h4, h5, h6")).toBeNull();
  });
});
