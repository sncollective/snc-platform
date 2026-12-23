import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

import { describe, it, expect } from "vitest";

// Contract guard for the content-card badge treatment (operator feedback 2026-08-14):
// badges OVERLAID ON MEDIA must never rely on the mode-aware page-surface pairing
// (--color-text over a transparent category tint), which collapses when imagery shares a
// hue with the badge or lacks contrast. Two opaque treatments satisfy that:
//   - non-showcase overlay badges keep the on-media contract (--color-overlay-strong scrim
//     + --color-on-media ink);
//   - showcase badges (overlay or inline) are solid voice pills: the unit's accent under its
//     paired on-accent ink (--item-unit-accent / --item-unit-on-accent, falling back to the
//     route's --color-accent / --color-on-accent), an opaque pair that clears AA in either mode
//     whatever lies beneath. token-contrast.test.ts verifies every voice's accent/on-accent pair.
// Badges stay in the body face: no mono font, and a crisp --radius-imprint corner.

const here = dirname(fileURLToPath(import.meta.url));
const cssPath = resolve(here, "../../../src/components/content/content-card.module.css");
const css = readFileSync(cssPath, "utf-8");

function rule(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`));
  expect(m, `missing rule ${selector}`).not.toBeNull();
  return m?.[1] ?? "";
}

describe("content-card badge contrast contract", () => {
  it("keeps non-showcase overlay badges on the on-media treatment", () => {
    // :not(.badgeInline) bumps specificity above the single-class per-type rules,
    // so the overlay badge gets scrim + on-media ink regardless of type class.
    const overlay = rule(".badge:not(.badgeInline)");

    expect(overlay).toContain("background: var(--color-overlay-strong)");
    expect(overlay).toContain("color: var(--color-on-media)");
    expect(overlay).not.toContain("--color-text");
    expect(overlay).not.toContain("-tint");
  });

  it.each(["Video", "Audio", "Written"])(
    "keeps non-showcase and inline %s badges on the category treatment",
    (type) => {
      const r = rule(`.badge${type}`);

      expect(r).toContain(`border: 1px solid var(--color-badge-${type.toLowerCase()})`);
      // Surface pairing (inline case): category tint + ordinary text ink.
      expect(r).toContain(`background: var(--color-badge-${type.toLowerCase()}-tint`);
      expect(r).toContain("color: var(--color-text)");
      expect(r).not.toContain("--item-unit-accent");
    },
  );

  it("dresses every showcase badge, overlay or inline, as a solid voice pill", () => {
    // The selector list is written across two lines in the stylesheet.
    const pill = rule(
      ".showcaseItem .badge:not(.badgeInline),\n.showcaseItem .badgeInline",
    );

    expect(pill).toContain("background: var(--item-unit-accent, var(--color-accent))");
    expect(pill).toContain("color: var(--item-unit-on-accent, var(--color-on-accent))");
    expect(pill).toContain("border-color: transparent");
    expect(pill).toContain("border-radius: var(--radius-imprint)");
  });

  it("keeps badges in the body face at the imprint corner", () => {
    const base = rule(".badge");

    expect(base).toContain("font-family: var(--font-body)");
    expect(base).not.toContain("--font-mono");
    expect(css).not.toMatch(/\.badge[\w-]*\s*\{[^}]*--font-mono/);
  });

  it("no per-type rule or overlay base regresses to raw color literals", () => {
    for (const selector of [".badge", ".badgeVideo", ".badgeAudio", ".badgeWritten"]) {
      const r = rule(selector);

      expect(r, `${selector} should not hardcode colors`).not.toMatch(/#[0-9a-f]{3,8}/i);
    }
  });
});
