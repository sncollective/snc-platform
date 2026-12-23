import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

const { siteUrl } = await import("../../../src/lib/site-url.js");

// ── Tests ──

describe("siteUrl", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("is the deployment origin from VITE_SITE_URL, read per call, without a trailing slash", () => {
    vi.stubEnv("VITE_SITE_URL", "https://staging.s-nc.org/");

    expect(siteUrl()).toBe("https://staging.s-nc.org");
  });

  it("falls back to the production domain when VITE_SITE_URL is unset, so links stay absolute", () => {
    vi.stubEnv("VITE_SITE_URL", undefined);

    expect(siteUrl()).toBe("https://s-nc.org");
  });

  it("falls back to the production domain when VITE_SITE_URL is blank, never emitting a relative origin", () => {
    vi.stubEnv("VITE_SITE_URL", "");

    expect(siteUrl()).toBe("https://s-nc.org");
  });

  // Canonical and social-share URLs must follow the deployment, never a typed-in domain.
  it("is the only origin a route may give a canonical link", () => {
    const routesDir = resolve(import.meta.dirname, "../../../src/routes");
    const files: string[] = [];
    const walk = (dir: string): void => {
      for (const entry of readdirSync(dir)) {
        const path = join(dir, entry);
        if (statSync(path).isDirectory()) walk(path);
        else if (/\.tsx$/.test(entry)) files.push(path);
      }
    };
    walk(routesDir);

    const hardcoded = files
      .filter((file) => /rel:\s*"canonical",\s*href:\s*"https?:\/\//.test(readFileSync(file, "utf8")))
      .map((file) => file.slice(routesDir.length));

    expect(hardcoded).toEqual([]);
  });
});
