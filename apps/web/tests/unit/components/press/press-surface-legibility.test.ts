import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const PRESS_DIR = resolve(import.meta.dirname, "../../../../src/components/press");

function rule(file: string, selector: string): string {
  const css = readFileSync(resolve(PRESS_DIR, file), "utf-8");
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`))?.[1] ?? "";
}

describe("press kit surface legibility", () => {
  it("treats a linked highlight as one card: no prose underline, an arrow on the title, hover feedback", () => {
    const link = rule("press-sections.module.css", ".highlightLink");
    expect(link).toContain("text-decoration: none;");
    expect(rule("press-sections.module.css", ".highlightLink h3::after")).toMatch(/content: " ↗";/);
    const hover = rule("press-sections.module.css", ".highlightLink:hover .highlight");
    expect(hover).toContain("border-color: var(--color-accent);");
    expect(hover).toContain("box-shadow: var(--shadow-md);");
  });

  it("lines the PDF downloads up with the contact block and stretches them on phones", () => {
    const css = readFileSync(resolve(PRESS_DIR, "press-sections.module.css"), "utf-8");
    const phoneBlock = css.match(/@media \(max-width: 760px\)\s*\{[\s\S]*?\.pdfActions\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(phoneBlock).toContain("flex-direction: column;");
    expect(phoneBlock).toContain("align-items: stretch;");
    expect(phoneBlock).toContain("justify-content: flex-start;");
  });

  it("draws the press photo arrows as opaque surface chips that read over any photo", () => {
    const arrow = rule("press-carousel.module.css", ".arrow");
    expect(arrow).toContain("background: var(--color-bg-elevated);");
    expect(arrow).toContain("color: var(--color-text);");
    expect(arrow).toContain("border: 1px solid var(--color-border-strong);");
    expect(arrow).not.toContain("--color-overlay");
  });
});
