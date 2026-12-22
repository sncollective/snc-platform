import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { formatRelativeDate } from "../../../src/lib/format.js";

/**
 * `formatRelativeDate` reads "now" for anything under thirty days old, so its server and browser
 * renderings can legitimately differ by a word. The elements that render it carry
 * `suppressHydrationWarning`, a React-only prop that never reaches the DOM, so the guard is checked
 * on the source. The absolute branch (thirty days and older) is read in UTC and needs no guard.
 */
const SOURCE_ROOT = resolve(import.meta.dirname, "../../../src/components");

const GUARDED_RELATIVE_TIME = /<(?:time|td|span)\b[^>]*suppressHydrationWarning[^>]*>\s*\{formatRelativeDate\(/g;

describe("relative dates in server-rendered markup", () => {
  it.each([
    "content/content-row.tsx",
    "dashboard/pending-bookings-table.tsx",
  ])("%s marks every element that renders formatRelativeDate", (relativePath) => {
    const source = readFileSync(resolve(SOURCE_ROOT, relativePath), "utf-8");

    const calls = source.match(/\{formatRelativeDate\(/g)?.length ?? 0;
    const guarded = [...source.matchAll(GUARDED_RELATIVE_TIME)].length;

    // Every use is guarded, on the desktop table and on the mobile cards alike.
    expect(calls).toBeGreaterThan(0);
    expect(guarded).toBe(calls);
  });

  it("reads the absolute branch in UTC so it renders identically on server and browser", () => {
    const originalTz = process.env.TZ;
    try {
      process.env.TZ = "America/Denver";
      const denver = formatRelativeDate("2020-01-16T00:30:00.000Z");
      process.env.TZ = "Australia/Brisbane";
      expect(formatRelativeDate("2020-01-16T00:30:00.000Z")).toBe(denver);
      expect(denver).toBe("Jan 16, 2020");
    } finally {
      if (originalTz === undefined) delete process.env.TZ;
      else process.env.TZ = originalTz;
    }
  });
});
