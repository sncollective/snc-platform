import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";

import { createRouterMock } from "../../../helpers/router-mock.js";

vi.mock("@tanstack/react-router", () => createRouterMock());

import { Footer } from "../../../../src/components/layout/footer.js";

describe("Footer", () => {
  it("renders AGPL-3.0 license link", () => {
    render(<Footer />);
    const link = screen.getByRole("link", { name: /AGPL-3\.0/ });
    expect(link).toHaveAttribute(
      "href",
      "https://www.gnu.org/licenses/agpl-3.0.html",
    );
  });

  it("renders CC-BY-SA-4.0 license link", () => {
    render(<Footer />);
    const link = screen.getByRole("link", { name: /CC-BY-SA-4\.0/ });
    expect(link).toHaveAttribute(
      "href",
      "https://creativecommons.org/licenses/by-sa/4.0/",
    );
  });

  it("renders About, Emissions, and Privacy as in-app links with no reload attributes", () => {
    render(<Footer />);
    for (const [name, href] of [["About", "/about"], ["Emissions", "/emissions"], ["Privacy", "/privacy"]] as const) {
      const link = screen.getByRole("link", { name });
      expect(link).toHaveAttribute("href", href);
      // Router links keep the app (and anything playing in it) mounted; only the external
      // license links open a new context.
      expect(link).not.toHaveAttribute("target");
      expect(link).not.toHaveAttribute("rel");
    }
  });

  it("renders copyright year", () => {
    render(<Footer />);
    expect(screen.getByText(/© 2026/)).toBeInTheDocument();
  });
});
