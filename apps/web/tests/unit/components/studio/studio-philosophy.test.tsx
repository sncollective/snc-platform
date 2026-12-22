import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";

import { STUDIO_PHILOSOPHY } from "../../../../src/components/studio/studio-page-content.js";
import { StudioPhilosophy } from "../../../../src/components/studio/studio-philosophy.js";

describe("StudioPhilosophy", () => {
  it("attributes the section to Doug Wooldridge as lead engineer", () => {
    render(<StudioPhilosophy />);

    expect(
      screen.getByRole("heading", { level: 2, name: STUDIO_PHILOSOPHY.heading }),
    ).toBeInTheDocument();
    expect(screen.getByText(STUDIO_PHILOSOPHY.attribution.name)).toBeInTheDocument();
    expect(screen.getByText(STUDIO_PHILOSOPHY.attribution.role)).toHaveTextContent(
      "Lead Engineer: Recording, Mixing, and Mastering",
    );
  });

  it("marks the copy as a draft until its author supplies the real text", () => {
    render(<StudioPhilosophy />);

    expect(screen.getByText(STUDIO_PHILOSOPHY.statusLabel)).toHaveTextContent("Draft / TBD");
    expect(screen.getByText(STUDIO_PHILOSOPHY.statusNote)).toBeInTheDocument();
    for (const paragraph of STUDIO_PHILOSOPHY.paragraphs) {
      expect(screen.getByText(paragraph)).toBeInTheDocument();
    }
  });

  it("renders no em dash in the section copy", () => {
    const { container } = render(<StudioPhilosophy />);

    expect(container.textContent).not.toContain("\u2014");
  });
});
