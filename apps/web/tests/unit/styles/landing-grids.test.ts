import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

/*
 * Structural contracts for the landing page's responsive grids. Each strip is a scroll-snap row
 * of fixed-width cards on phones and becomes a grid at a standard breakpoint, where it must fill
 * the width edge to edge instead of leaving fixed-width cards hugging the left of the section.
 * Each grid carries its item count as `data-count` (set by the component; its unit test pins
 * that) so a lone item is capped rather than stretched across the page. This file pins how the
 * stylesheets consume the count and where each switch happens.
 */

const WEB_SRC_DIR = resolve(import.meta.dirname, "../../../src");
const LANDING_DIR = "components/landing";

const HERO = `${LANDING_DIR}/hero-section.module.css`;
const WHATS_ON = `${LANDING_DIR}/whats-on.module.css`;
const CHANNEL_CARD = `${LANDING_DIR}/channel-card.module.css`;
const FEATURED_CREATORS = `${LANDING_DIR}/featured-creators.module.css`;
const COMING_UP = `${LANDING_DIR}/coming-up.module.css`;
const EVENT_CARD = `${LANDING_DIR}/event-card.module.css`;

/** The standard mobile-first breakpoints: the only widths a landing media query may name. */
const STANDARD_BREAKPOINTS: readonly string[] = ["640px", "768px", "1024px"];

function read(file: string): string {
  return readFileSync(resolve(WEB_SRC_DIR, file), "utf-8");
}

function escape(selector: string): string {
  return selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

/** Every body declared for exactly this selector, media queries included (comments removed). */
function ruleBodies(css: string, selector: string): string[] {
  return [
    ...stripComments(css).matchAll(
      new RegExp(`(?:^|[}\\s])${escape(selector)}\\s*\\{([^}]*)\\}`, "g"),
    ),
  ].map((match) => match[1] ?? "");
}

/**
 * The rules of every `@media (<query>)` block, comments removed. The block is read by brace
 * depth, so the nested rule bodies do not end it early.
 */
function mediaBlock(css: string, query: string): string {
  const opening = `@media (${query})`;
  const blocks: string[] = [];
  let from = css.indexOf(opening);
  while (from !== -1) {
    let depth = 0;
    let end = from;
    for (; end < css.length; end++) {
      if (css[end] === "{") depth += 1;
      else if (css[end] === "}" && (depth -= 1) === 0) break;
    }
    blocks.push(stripComments(css.slice(from, end + 1)));
    from = css.indexOf(opening, end + 1);
  }
  return blocks.join("\n");
}

describe("landing responsive grids", () => {
  it("names only the standard mobile-first breakpoints", () => {
    const files = [
      ...readdirSync(resolve(WEB_SRC_DIR, LANDING_DIR))
        .filter((file) => file.endsWith(".module.css"))
        .map((file) => `${LANDING_DIR}/${file}`),
      "styles/landing-section.module.css",
    ];

    for (const file of files) {
      const queries = [...stripComments(read(file)).matchAll(/@media\s*([^{]+)\{/g)].map(
        (match) => (match[1] ?? "").trim(),
      );
      for (const query of queries.filter((condition) => /width/.test(condition))) {
        // Mobile-first: every width query is a min-width at a standard breakpoint.
        expect(query, file).toMatch(/^\(min-width:\s*\d+px\)$/);
        expect(STANDARD_BREAKPOINTS, `${file} @media ${query}`).toContain(
          query.match(/\d+px/)?.[0] ?? "",
        );
      }
    }
  });

  it("puts the hero's calls to action side by side from 640px", () => {
    const css = read(HERO);

    expect(ruleBodies(css, ".actions")[0]).toContain("flex-direction: column");
    const tablet = mediaBlock(css, "min-width: 640px");
    expect(tablet).toMatch(/\.actions\s*\{[^}]*flex-direction: row;/);
    for (const selector of [".primaryCta", ".secondaryCta"]) {
      expect(ruleBodies(css, selector)[0], selector).toContain("width: 100%");
      expect(tablet, selector).toMatch(
        new RegExp(`${escape(selector)}\\s*\\{[^}]*width: auto;[^}]*max-width: none;`),
      );
    }
    // Nothing at another breakpoint restacks the row or re-narrows the buttons.
    expect(ruleBodies(css, ".actions")).toHaveLength(2);
    expect(ruleBodies(css, ".primaryCta")).toHaveLength(2);
    expect(ruleBodies(css, ".secondaryCta")).toHaveLength(2);
  });

  it("turns the channel strip into an auto-fit grid from 640px and caps a lone channel", () => {
    const strip = read(WHATS_ON);

    // Phones keep the horizontal scrollport.
    const phoneStrip = ruleBodies(strip, ".channelStrip")[0] ?? "";
    expect(phoneStrip).toContain("display: flex");
    expect(phoneStrip).toContain("overflow-x: auto");

    const tablet = mediaBlock(strip, "min-width: 640px");
    expect(tablet).toMatch(
      /\.channelStrip\s*\{[^}]*display: grid;[^}]*grid-template-columns: repeat\(auto-fit, minmax\(15rem, 1fr\)\);/,
    );
    expect(tablet).toMatch(/\.channelStrip\s*\{[^}]*overflow: visible;/);
    expect(tablet).toMatch(/\.channelStrip\s*\{[^}]*padding-bottom: 0;/);
    // A single channel fills at most 560px instead of the whole section.
    expect(tablet).toMatch(
      /\.channelStrip\[data-count="1"\]\s*\{\s*grid-template-columns: minmax\(0, 560px\);/,
    );
    expect(ruleBodies(strip, '.channelStrip[data-count="1"]')).toHaveLength(1);

    // The card gives up its scroll-item width and takes the card depth at the same breakpoint.
    const card = read(CHANNEL_CARD);
    const cardBodies = ruleBodies(card, ".card");
    expect(cardBodies[0]).toContain("max-width: 280px");
    expect(cardBodies).toHaveLength(2);
    expect(cardBodies[1]).toContain("max-width: none");
    expect(cardBodies[1]).toContain("box-shadow: var(--surface-depth-card-barred)");
    expect(mediaBlock(card, "min-width: 640px")).toMatch(
      /\.cardLive\s*\{\s*box-shadow: var\(--surface-depth-card-barred\), 0 0 0 1px var\(--color-error\);/,
    );
  });

  it("grids the creators two-up from 640px and edge to edge from 1024px, capping a lone creator", () => {
    const css = read(FEATURED_CREATORS);

    // Phones keep the fixed-width scroll-snap cards.
    const phoneItem = ruleBodies(css, ".scrollItem")[0] ?? "";
    expect(phoneItem).toContain("flex: 0 0 232px");
    expect(phoneItem).toContain("width: 232px");
    expect(ruleBodies(css, ".scrollContainer")[0]).toContain("overflow-x: auto");

    const tablet = mediaBlock(css, "min-width: 640px");
    expect(tablet).toMatch(
      /\.scrollContainer\s*\{[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/,
    );
    expect(tablet).toMatch(/\.scrollContainer\s*\{[^}]*overflow: visible;/);
    expect(tablet).toMatch(/\.scrollContainer\s*\{[^}]*padding-bottom: 0;/);
    // A single creator fills at most 360px.
    expect(tablet).toMatch(
      /\.scrollContainer\[data-count="1"\]\s*\{\s*grid-template-columns: minmax\(0, 360px\);/,
    );
    const tabletItem = tablet.match(/\.scrollItem\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(tabletItem).toContain("width: auto");
    expect(tabletItem).toContain("min-width: 0");
    expect(tabletItem).toMatch(/flex:\s*(?:none|initial);/);

    // From 1024px two to four creators each take a column and five or more wrap cleanly; the
    // lone creator is left out so its cap survives. No uncapped 1024px rule can override it.
    const desktop = mediaBlock(css, "min-width: 1024px");
    expect(desktop).toMatch(
      /\.scrollContainer:not\(\[data-count="1"\]\)\s*\{\s*grid-template-columns: repeat\(auto-fit, minmax\(220px, 1fr\)\);/,
    );
    expect(ruleBodies(css, ".scrollContainer")).toHaveLength(2);
  });

  it("grids the events two-up from 768px and spotlights the first of an odd row", () => {
    const css = read(COMING_UP);

    // Phones and a single event keep one full-width column.
    const base = ruleBodies(css, ".eventList");
    expect(base).toHaveLength(1);
    expect(base[0]).toContain("display: grid");
    expect(base[0]).toContain("grid-template-columns: minmax(0, 1fr)");
    expect(base[0]).toContain("gap: var(--space-md)");

    const tablet = mediaBlock(css, "min-width: 768px");
    expect(tablet).toMatch(
      /\.eventList:not\(\[data-count="1"\]\)\s*\{\s*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/,
    );
    // Three or five events: the soonest spans both columns, so the rest pair without an orphan.
    expect(tablet).toMatch(
      /\.eventList\[data-count="3"\] > :first-child,\s*\.eventList\[data-count="5"\] > :first-child\s*\{\s*grid-column: 1 \/ -1;/,
    );
  });

  it("lays the event card out as a two-column grid on phones and a flex row from 640px", () => {
    const css = read(EVENT_CARD);

    // Base (phone) grid: a badge column and a text column. The badge spans the detail row and
    // the action row beside it, and the action takes the text column under the details, so the
    // title and location get the whole column instead of being squeezed beside the badge.
    const baseCard = ruleBodies(css, ".card")[0] ?? "";
    expect(baseCard).toContain("display: grid");
    expect(baseCard).toContain("grid-template-columns: auto minmax(0, 1fr)");
    expect(baseCard).toContain("gap: var(--space-sm) var(--space-md)");
    expect(ruleBodies(css, ".dateBadge").join("\n")).toContain("grid-row: 1 / span 2");
    expect(stripComments(css)).toMatch(
      /\.remindButton,\s*\.actionLink\s*\{\s*grid-column: 2;\s*justify-self: start;/,
    );
    // The type badge and the creator name wrap rather than overflow a narrow text column.
    expect(ruleBodies(css, ".meta")[0]).toContain("flex-wrap: wrap");

    // From 640px the card is a flex row again with the action on the right, and the phone
    // placement is released. Each release is declared after the placement it overrides.
    const tablet = mediaBlock(css, "min-width: 640px");
    expect(tablet).toMatch(/\.card\s*\{[^}]*display: flex;/);
    expect(tablet).toMatch(/\.card\s*\{[^}]*align-items: flex-start;/);
    expect(tablet).toMatch(/\.dateBadge\s*\{\s*grid-row: auto;/);
    expect(tablet).toMatch(/\.remindButton,\s*\.actionLink\s*\{\s*grid-column: auto;\s*justify-self: auto;/);
    expect(css.indexOf("grid-row: 1 / span 2")).toBeLessThan(css.indexOf("grid-row: auto"));
    expect(css.indexOf("grid-column: 2;")).toBeLessThan(css.indexOf("grid-column: auto;"));
    // The card switches once; no wider breakpoint lays it out again.
    expect(mediaBlock(css, "min-width: 768px")).toBe("");
    expect(mediaBlock(css, "min-width: 1024px")).toBe("");
  });
});
