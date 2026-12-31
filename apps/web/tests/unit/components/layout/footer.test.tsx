import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";

import { createRouterMock } from "../../../helpers/router-mock.js";

vi.mock("@tanstack/react-router", () => createRouterMock());

import { Footer } from "../../../../src/components/layout/footer.js";

describe("Footer", () => {
  it("renders every full-surface standing page as in-app links with no reload attributes", () => {
    render(<Footer />);
    for (const [name, href] of [
      ["About", "/about"],
      ["Emissions", "/emissions"],
      ["Privacy", "/privacy"],
      ["Terms", "/terms"],
      ["DMCA", "/dmca"],
      ["Accessibility", "/accessibility"],
    ] as const) {
      const link = screen.getByRole("link", { name });
      expect(link).toHaveAttribute("href", href);
      // Router links keep the app (and anything playing in it) mounted.
      expect(link).not.toHaveAttribute("target");
      expect(link).not.toHaveAttribute("rel");
    }
  });

  it("renders copyright line without external code/docs license links", () => {
    render(<Footer />);
    expect(screen.getByText("© 2026 Signal to Noise Collective")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /AGPL-3\.0/ })).toBeNull();
    expect(screen.queryByRole("link", { name: /CC-BY-SA-4\.0/ })).toBeNull();
  });

  it("keeps the tagline text as the mark stand-in and the dot separators out of the link names", () => {
    render(<Footer />);

    expect(screen.getByText("S/NC - Signal to Noise Collective")).toBeInTheDocument();
    for (const link of screen.getAllByRole("link")) {
      expect(link.textContent).not.toContain("·");
    }
    // Desktop still reads the dots between the links.
    expect(screen.getAllByText("·").length).toBeGreaterThan(0);
  });

  it("makes every footer link a 44px tap target on phones, where the dot separators step aside", () => {
    const css = readFileSync(
      resolve(import.meta.dirname, "../../../../src/components/layout/footer.module.css"),
      "utf-8",
    );
    const phoneBlock = css.match(/@media \(max-width: 767px\)\s*\{([\s\S]*)\}\s*$/)?.[1] ?? "";
    expect(phoneBlock).toMatch(/\.links a,\s*\.copyright a\s*\{[^}]*min-height: 44px;/);
    expect(phoneBlock).toMatch(/\.separator\s*\{\s*display: none;/);
  });
});
