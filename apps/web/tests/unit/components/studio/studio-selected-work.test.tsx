import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";

import { createRouterMock } from "../../../helpers/router-mock.js";
import { STUDIO_SELECTED_WORK } from "../../../../src/components/studio/studio-page-content.js";
import { StudioSelectedWork } from "../../../../src/components/studio/studio-selected-work.js";

vi.mock("@tanstack/react-router", () => createRouterMock());

const featured = STUDIO_SELECTED_WORK.releases[0];
if (!featured) {
  throw new Error("Expected at least one release in STUDIO_SELECTED_WORK.releases");
}

describe("StudioSelectedWork", () => {
  it("features Animal Future's upcoming release Survived By with cover art and release metadata", () => {
    render(<StudioSelectedWork />);

    expect(
      screen.getByRole("heading", { level: 2, name: STUDIO_SELECTED_WORK.heading }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 3, name: featured.release }),
    ).toBeInTheDocument();
    expect(screen.getByText("Upcoming release")).toBeInTheDocument();
    expect(screen.getByText(/March 2027/)).toBeInTheDocument();
    expect(screen.getByText(/SNCR-007-LP/)).toBeInTheDocument();

    const cover = screen.getByRole("img", { name: featured.cover.alt });
    expect(cover).toHaveAttribute("src", featured.cover.jpg);
  });

  it("links the artist to their creator page", () => {
    render(<StudioSelectedWork />);

    // Name computation may insert whitespace at the inline boundary before the hidden suffix.
    const link = screen.getByRole("link", { name: /^Animal Future\s?: visit the creator page$/ });
    expect(link).toHaveAttribute("href", `/creators/${featured.creatorHandle}`);
    expect(link).toHaveTextContent(featured.artist);
  });

  it("lists the release credits as chips", () => {
    render(<StudioSelectedWork />);

    const credits = within(
      screen.getByRole("list", { name: `Credits for ${featured.release}` }),
    ).getAllByRole("listitem");
    expect(credits.map((credit) => credit.textContent)).toEqual([
      "Recording",
      "Mixing",
      "Mastering",
      "Vinyl Production",
    ]);
  });

  it("shows the brass chip on a release the Studio recorded", () => {
    render(<StudioSelectedWork />);

    expect(featured.recordedAtStudio).toBe(true);
    expect(screen.getByText("Recorded at S/NC")).toBeInTheDocument();
    expect(screen.getByText("Upcoming release")).toBeInTheDocument();
  });
});
