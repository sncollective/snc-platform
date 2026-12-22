import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";

import { FounderBadge } from "../../../src/components/subscription/founder-badge.js";

describe("FounderBadge", () => {
  it("renders the Founder label with a decorative icon", () => {
    const { container } = render(<FounderBadge />);

    expect(screen.getByText("Founder")).toBeInTheDocument();
    const icon = container.querySelector("svg");
    expect(icon).toHaveAttribute("aria-hidden", "true");
  });

  it("applies the small size class only when asked", () => {
    const { container, rerender } = render(<FounderBadge />);
    const classList = () => container.firstElementChild?.className ?? "";
    expect(classList()).not.toContain("small");

    rerender(<FounderBadge size="sm" />);
    expect(classList()).toContain("small");
  });

  it("accepts an extra class for the owning surface", () => {
    const { container } = render(<FounderBadge className="layout-class" />);

    expect(container.firstElementChild?.className).toContain("layout-class");
  });
});
