import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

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
    expect(source).toContain("Kevin Cook");
    expect(source).toContain("https://www.audiodromevinyl.com/our-philosophy");
    expect(source).not.toContain("Draft copy");
  });

  it("keeps canonical + og meta", () => {
    expect(source).toContain("canonical");
    expect(source).toContain("og:title");
  });
});
