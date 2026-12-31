import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen } from "@testing-library/react";

import { createRouterMock } from "../../helpers/router-mock.js";
import { extractRouteComponent } from "../../helpers/route-test-utils.js";

vi.mock("@tanstack/react-router", () => createRouterMock());

const EmissionsPage = extractRouteComponent(() => import("../../../src/routes/emissions.js"));

// Standing-copy contract (operator 2026-08-15): /emissions is a prose page with no
// feature-flag gate and no API/loader dependency. The minimal launch surface sends it home
// like every other page outside the launch footprint; that guard is covered with the other
// launch-mode route guards in minimal-launch-mode.test.tsx.
describe("emissions standing-copy page", () => {
  const source = readFileSync(
    resolve(import.meta.dirname, "../../../src/routes/emissions.tsx"),
    "utf-8",
  );

  it("has no loader or feature-flag dependency", () => {
    expect(source).not.toContain("loader:");
    expect(source).not.toContain("isFeatureEnabled");
    expect(source).not.toContain("fetchApiServer");
  });

  it("carries the human-authored attribution and Audiodrome Vinyl reference", () => {
    const { container } = render(<EmissionsPage />);

    expect(screen.getByText("Kevin Cook")).toBeInTheDocument();
    const audiodromeLink = screen.getByRole("link", { name: "Audiodrome Vinyl" });
    expect(audiodromeLink).toHaveAttribute(
      "href",
      "https://www.audiodromevinyl.com/our-philosophy",
    );
    expect(container.textContent).not.toContain("Draft copy");
  });

  it("keeps canonical + og meta", () => {
    expect(source).toContain("canonical");
    expect(source).toContain("og:title");
  });

  it("is an article inside the root layout's <main>, never a second main landmark", () => {
    const { container } = render(<EmissionsPage />);

    expect(container.querySelector("main")).toBeNull();
    expect(container.querySelector("article")).not.toBeNull();
  });
});
