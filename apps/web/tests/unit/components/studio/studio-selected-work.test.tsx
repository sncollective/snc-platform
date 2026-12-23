import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";

import { createRouterMock } from "../../../helpers/router-mock.js";
import { STUDIO_SELECTED_WORK } from "../../../../src/components/studio/studio-page-content.js";
import { StudioSelectedWork } from "../../../../src/components/studio/studio-selected-work.js";

vi.mock("@tanstack/react-router", () => createRouterMock());

describe("StudioSelectedWork", () => {
  it("features the Animal Future release Survived By", () => {
    render(<StudioSelectedWork />);

    expect(
      screen.getByRole("heading", { level: 2, name: STUDIO_SELECTED_WORK.heading }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 3, name: STUDIO_SELECTED_WORK.release }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(`Featured credit`, { exact: false }),
    ).toBeInTheDocument();
  });

  it("links the artist to their creator page", () => {
    render(<StudioSelectedWork />);

    // Name computation may insert whitespace at the inline boundary before the hidden suffix.
    const link = screen.getByRole("link", { name: /^Animal Future\s?: visit the creator page$/ });
    expect(link).toHaveAttribute("href", `/creators/${STUDIO_SELECTED_WORK.creatorHandle}`);
    expect(link).toHaveTextContent(STUDIO_SELECTED_WORK.artist);
  });

  it("lists the release credits as chips", () => {
    render(<StudioSelectedWork />);

    const credits = within(screen.getByRole("list", { name: "Credits" })).getAllByRole("listitem");
    expect(credits.map((credit) => credit.textContent)).toEqual([
      "Recording",
      "Mixing",
      "Mastering",
      "Vinyl Production",
    ]);
  });

  it("shows the brass chip on a release the Studio recorded", () => {
    render(<StudioSelectedWork />);

    expect(STUDIO_SELECTED_WORK.recordedAtStudio).toBe(true);
    expect(screen.getByText("Recorded at S/NC")).toBeInTheDocument();
    // The chip joins the eyebrow row; it replaces no other copy.
    expect(screen.getByText(`Featured credit`, { exact: false })).toBeInTheDocument();
  });
});
