import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const STUDIO_DIR = resolve(import.meta.dirname, "../../../../src/components/studio");

/**
 * `/studio` and `/studio/inquire` share one display face: the Studio voice's own Newsreader alias.
 * A heading rule copied over from a Parent page would silently reintroduce the Fraunces showcase
 * face, so every Studio display heading is pinned to the route-resolved alias.
 */
const STUDIO_DISPLAY_MODULES = [
  "studio-hero.module.css",
  "studio-service-section.module.css",
  "studio-philosophy.module.css",
  "studio-session-steps.module.css",
  "studio-selected-work.module.css",
  "studio-equipment.module.css",
  "studio-team.module.css",
] as const;

describe("Studio display typography", () => {
  it.each(STUDIO_DISPLAY_MODULES)("%s resolves display headings through the Studio voice alias", (file) => {
    const css = readFileSync(resolve(STUDIO_DIR, file), "utf-8");

    expect(css).not.toContain("--font-display-showcase");
    expect(css).toMatch(/font-family: var\(--font-display\);/);
  });

  it("keeps the showcase face out of both Studio route stylesheets", () => {
    for (const file of ["studio.module.css", "studio-inquire.module.css"] as const) {
      const css = readFileSync(resolve(STUDIO_DIR, "../../routes", file), "utf-8");
      expect(css, file).not.toContain("--font-display-showcase");
      expect(css, file).toMatch(/font-family: var\(--font-display\);/);
    }
  });
});
