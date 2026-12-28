import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";

import { MINIMUM_ACCOUNT_AGE, TERMS_OF_SERVICE_VERSION } from "@snc/shared/account-policy-constants";

import { createRouterMock } from "../../helpers/router-mock.js";
import { extractRoute, extractRouteComponent } from "../../helpers/route-test-utils.js";

const { mockRedirect } = vi.hoisted(() => ({ mockRedirect: vi.fn() }));
vi.mock("@tanstack/react-router", () => createRouterMock({ redirect: mockRedirect }));

const TermsPage = extractRouteComponent(() => import("../../../src/routes/terms.js"));
const { route } = extractRoute(() => import("../../../src/routes/terms.js"));
const source = readFileSync(resolve(import.meta.dirname, "../../../src/routes/terms.tsx"), "utf-8");

describe("TermsPage", () => {
  it("is an article with one h1 and no second main landmark or skipped heading level", () => {
    const { container } = render(<TermsPage />);

    expect(container.querySelector("main")).toBeNull();
    expect(container.querySelectorAll("h1")).toHaveLength(1);
    expect(screen.getAllByRole("heading").map((heading) => heading.tagName)).toEqual([
      "H1",
      ...Array.from({ length: 7 }, () => "H2"),
    ]);
  });

  it("keeps public browsing open while requiring accounts to meet the current 18+ policy", () => {
    render(<TermsPage />);

    const eligibility = screen.getByRole("heading", { name: "Account eligibility" }).closest("section");
    expect(eligibility).toHaveTextContent(`at least ${MINIMUM_ACCOUNT_AGE} years old`);
    expect(eligibility).toHaveTextContent("We do not collect or store your date of birth");
    expect(eligibility).toHaveTextContent("aged 13 or older");
    expect(eligibility).toHaveTextContent("parent or guardian permission and supervision");
    expect(screen.getByRole("heading", { name: "Using S/NC" }).closest("section")).toHaveTextContent(
      "without an account",
    );
  });

  it("gives parents and guardians a reporting contact and promises prompt removal", () => {
    render(<TermsPage />);

    const eligibility = screen.getByRole("heading", { name: "Account eligibility" }).closest("section");
    expect(eligibility).toHaveTextContent("We will promptly remove");
    expect(within(eligibility as HTMLElement).getByRole("link", { name: "admin@s-nc.org" })).toHaveAttribute(
      "href",
      "mailto:admin@s-nc.org",
    );
  });

  it("covers acceptable use and creator rights and responsibility", () => {
    render(<TermsPage />);

    expect(screen.getByRole("heading", { name: "Acceptable use" }).closest("section")).toHaveTextContent(
      "unauthorized access",
    );
    const creator = screen.getByRole("heading", { name: "Creator content and responsibility" }).closest("section");
    expect(creator).toHaveTextContent("Creators retain ownership");
    expect(creator).toHaveTextContent("securing the rights, permissions, and releases");
  });

  it("publishes the copyright notice and repeat-infringer policy with Colorado governing law", () => {
    render(<TermsPage />);

    const copyright = screen.getByRole("heading", { name: "Copyright and repeat infringers" }).closest("section");
    expect(copyright).toHaveTextContent("17 U.S.C. §512");
    expect(copyright).toHaveTextContent("repeat infringers in appropriate circumstances");
    expect(within(copyright as HTMLElement).getByRole("link", { name: "admin@s-nc.org" })).toBeInTheDocument();
    expect(within(copyright as HTMLElement).getByRole("link", { name: "Copyright & DMCA Policy" })).toHaveAttribute("href", "/dmca");
    expect(screen.getByRole("heading", { name: "Governing law" }).closest("section")).toHaveTextContent(
      "Colorado law governs these terms",
    );
  });

  it("uses no em dash and displays the recorded terms version", () => {
    const { container } = render(<TermsPage />);

    expect(container.textContent).not.toContain("—");
    expect(screen.getByText(`Terms version: ${TERMS_OF_SERVICE_VERSION}`)).toBeInTheDocument();
  });
});

describe("terms metadata and launch modes", () => {
  it("carries title, description, Open Graph tags, and a canonical URL", () => {
    const head = route.head as () => { meta: unknown[]; links: unknown[] };
    const title = "Terms of Service - S/NC";

    expect(head().meta).toEqual(expect.arrayContaining([
      { title },
      { name: "description", content: expect.stringContaining("account eligibility") },
      { property: "og:title", content: title },
      { property: "og:description", content: expect.stringContaining("creator responsibility") },
      { property: "og:type", content: "website" },
    ]));
    expect(head().links).toContainEqual({ rel: "canonical", href: "https://s-nc.org/terms" });
  });

  it("has no launch-mode guard, so full and minimal surfaces both serve it", () => {
    expect(route.beforeLoad).toBeUndefined();
    expect(route.loader).toBeUndefined();
    expect(source).not.toContain("isMinimalLaunchMode");
    expect(source).not.toContain("redirect(");
    expect(mockRedirect).not.toHaveBeenCalled();
  });
});
