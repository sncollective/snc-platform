import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen, within } from "@testing-library/react";

import { createRouterMock } from "../../helpers/router-mock.js";
import { extractRoute, extractRouteComponent } from "../../helpers/route-test-utils.js";

const { mockRedirect } = vi.hoisted(() => ({ mockRedirect: vi.fn() }));

vi.mock("@tanstack/react-router", () => createRouterMock({ redirect: mockRedirect }));

// ── Route under test ──

const AccessibilityPage = extractRouteComponent(() => import("../../../src/routes/accessibility.js"));
const { route } = extractRoute(() => import("../../../src/routes/accessibility.js"));

const source = readFileSync(
  resolve(import.meta.dirname, "../../../src/routes/accessibility.tsx"),
  "utf-8",
);

const FEEDBACK_EMAIL = "info@s-nc.org";

describe("AccessibilityPage", () => {
  it("is an article inside the root layout's <main>, never a second main landmark", () => {
    const { container } = render(<AccessibilityPage />);

    expect(container.querySelector("main")).toBeNull();
    const article = container.querySelector("article");
    expect(article).not.toBeNull();
    expect(screen.getByRole("heading", { level: 1 })).toBe(article?.querySelector("h1") ?? null);
  });

  it("targets WCAG 2.2 Level A and AA and links the standard", () => {
    render(<AccessibilityPage />);

    const target = screen.getByRole("heading", { name: "Our target" }).closest("section");
    expect(target).toHaveTextContent("Level A and Level AA");
    expect(within(target as HTMLElement).getByRole("link", { name: "Web Content Accessibility Guidelines (WCAG) 2.2" }))
      .toHaveAttribute("href", "https://www.w3.org/TR/WCAG22/");
  });

  it("describes the automated check as it runs: axe-core, both appearances, both viewport sizes", () => {
    render(<AccessibilityPage />);

    const checks = screen.getByRole("heading", { name: "How we check" }).closest("section");
    expect(checks).toHaveTextContent("axe-core");
    expect(checks).toHaveTextContent("in light and dark appearance and at desktop and phone sizes");
    expect(checks).toHaveTextContent("A serious or critical finding fails the suite.");
  });

  it("describes optional video captions and the remaining audio transcript limitation", () => {
    render(<AccessibilityPage />);

    const limitations = screen.getByRole("heading", { name: "Known limitations" }).closest("section");
    expect(limitations).toHaveTextContent(/attach WebVTT captions/i);
    expect(limitations).toHaveTextContent(/captions are optional/i);
    expect(limitations).toHaveTextContent(/audio does not yet have transcripts/i);
  });

  it("gives the accessibility feedback address as a mailto link", () => {
    render(<AccessibilityPage />);

    expect(
      screen.getByRole("link", { name: FEEDBACK_EMAIL }),
    ).toHaveAttribute("href", `mailto:${FEEDBACK_EMAIL}`);
  });

  it("does not promise full conformance", () => {
    const { container } = render(<AccessibilityPage />);

    // The statement names a target and known gaps; it never claims the site fully conforms.
    expect(container.textContent).not.toMatch(/fully conformant|fully accessible/i);
  });
});

describe("accessibility page metadata", () => {
  it("carries its own title, description, Open Graph tags and canonical URL", () => {
    const head = route.head as () => { meta: unknown[]; links: unknown[] };
    const title = "Accessibility - S/NC";

    expect(head().meta).toEqual(
      expect.arrayContaining([
        { title },
        { name: "description", content: expect.stringContaining("WCAG 2.2 Level AA") },
        { property: "og:title", content: title },
        { property: "og:description", content: expect.stringContaining("WCAG 2.2 Level AA") },
        { property: "og:type", content: "website" },
      ]),
    );
    expect(head().links).toEqual(
      expect.arrayContaining([{ rel: "canonical", href: "https://s-nc.org/accessibility" }]),
    );
  });
});

describe("accessibility page launch modes", () => {
  it("stays reachable on the minimal launch surface: no launch-mode guard, no redirect", () => {
    // A statement about the site is one of the site's standing pages, so the route carries no
    // `beforeLoad` guard and never consults the launch mode.
    expect(route.beforeLoad).toBeUndefined();
    expect(route.loader).toBeUndefined();
    expect(source).not.toContain("isMinimalLaunchMode");
    expect(source).not.toContain("redirect(");
    expect(mockRedirect).not.toHaveBeenCalled();
  });
});
