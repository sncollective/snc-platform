import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const REPO_ROOT = resolve(import.meta.dirname, "../../../..");
const APP_SOURCE = readFileSync(resolve(REPO_ROOT, "apps/api/src/app.ts"), "utf8");
const CADDY_SOURCE = readFileSync(resolve(REPO_ROOT, "deploy/Caddyfile.prod.example"), "utf8");
const SURFACE_MAP = readFileSync(resolve(REPO_ROOT, "docs/external-surface-map.md"), "utf8");

const mounts = [...APP_SOURCE.matchAll(
  /\bapp\.route\(\s*"([^"]+)"\s*,\s*([A-Za-z_$][\w$]*)\s*\)/g,
)].map((match) => ({ prefix: match[1]!, router: match[2]! }));
const directGetPaths = [...APP_SOURCE.matchAll(/\bapp\.get\(\s*"([^"]+)"/g)]
  .map((match) => match[1]!);

describe("external surface map drift guard", () => {
  it("documents every router registration and its actual mount counts", () => {
    expect(mounts.length).toBeGreaterThan(0);
    const distinctPrefixes = new Set(mounts.map((mount) => mount.prefix));

    expect(mounts).toHaveLength(58);
    expect(distinctPrefixes.size).toBe(43);
    for (const mount of mounts) {
      expect(SURFACE_MAP, `missing documented prefix ${mount.prefix}`).toContain(mount.prefix);
      expect(SURFACE_MAP, `missing documented router ${mount.router}`).toContain(mount.router);
    }

    const documentedCounts = SURFACE_MAP.match(
      /contains \*\*(\d+) `app\.route\(\)` router registrations at (\d+) distinct mount\s+prefixes\*\*, plus \*\*(\d+) direct `app\.get\(\)` paths\*\*/,
    );
    expect(documentedCounts).not.toBeNull();
    const [, routeCount, prefixCount, directGetCount] = documentedCounts!;
    expect({
      routes: Number(routeCount),
      prefixes: Number(prefixCount),
      directGets: Number(directGetCount),
    }).toStrictEqual({
      routes: mounts.length,
      prefixes: distinctPrefixes.size,
      directGets: directGetPaths.length,
    });
  });

  it("documents every direct GET path, including conditional registrations", () => {
    expect(directGetPaths.length).toBeGreaterThan(0);
    expect(directGetPaths).toHaveLength(7);

    for (const path of directGetPaths) {
      expect(SURFACE_MAP, `missing documented direct GET path ${path}`).toContain(path);
    }
  });

  it("documents every production site block and hard-blocked tusd edge", () => {
    const siteNames = [...CADDY_SOURCE.matchAll(/^([a-z0-9.-]+)\s*\{$/gm)]
      .map((match) => match[1]!);
    const tusdBlocks = [...CADDY_SOURCE.matchAll(/^\s*handle (\/api\/tusd\/\*) \{\s*$/gm)]
      .map((match) => match[1]!);

    expect(siteNames.length).toBeGreaterThan(0);
    expect(tusdBlocks.length).toBeGreaterThan(0);
    for (const siteName of siteNames) {
      expect(SURFACE_MAP, `missing documented site ${siteName}`).toContain(siteName);
    }
    for (const path of tusdBlocks) {
      expect(SURFACE_MAP, `missing documented hard block ${path}`).toContain(path);
    }
  });
});
