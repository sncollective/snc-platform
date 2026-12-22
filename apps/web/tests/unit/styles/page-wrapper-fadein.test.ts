import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Server-rendered page and hero wrappers paint visible on first load. A `fadeIn` animation with
 * `both` fill holds them at `opacity: 0` until hydration runs the keyframes, so a hard load reads
 * as a blank flash and the largest contentful paint is delayed. The keyframes stay in
 * `global.css` for ephemeral overlays (menus, popovers, dialogs), which only mount client-side.
 */
const SOURCE_ROOT = resolve(import.meta.dirname, "../../../src");

/** Top-level wrappers that are part of the server-rendered page, read as CSS source. */
const SSR_PAGE_WRAPPERS = [
  "routes/pricing.module.css",
  "routes/studio.module.css",
  "components/landing/hero-section.module.css",
  "styles/landing-section.module.css",
  "components/landing/coming-up.module.css",
  "routes/feed.module.css",
  "routes/creators/creators.module.css",
  "routes/projects.module.css",
  "routes/calendar.module.css",
] as const;

/** Ephemeral overlays that keep the entrance animation: they are never in the SSR document. */
const OVERLAY_STYLESHEETS = [
  "components/ui/menu.module.css",
  "components/ui/popover.module.css",
  "components/ui/tooltip.module.css",
] as const;

const read = (relativePath: string): string =>
  readFileSync(resolve(SOURCE_ROOT, relativePath), "utf-8");

describe("page wrapper entrance animation", () => {
  it.each(SSR_PAGE_WRAPPERS)("%s declares no fadeIn animation", (relativePath) => {
    const source = read(relativePath);

    expect(source).not.toMatch(/animation(?:-name)?\s*:[^;]*\bfadeIn\b/);
  });

  it("keeps the shared fadeIn keyframes in global.css for ephemeral overlays", () => {
    expect(read("styles/global.css")).toMatch(/@keyframes\s+fadeIn\s*\{/);
  });

  it.each(OVERLAY_STYLESHEETS)("%s still animates its open state", (relativePath) => {
    expect(read(relativePath)).toMatch(/animation\s*:[^;]*\bfadeIn\b/);
  });
});
