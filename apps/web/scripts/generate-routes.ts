import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

import { Generator, getConfig } from "@tanstack/router-generator";

// Standalone route-tree generator for CI typecheck.
// The Vite plugin runs this on dev/build/test; this script does the
// same work once, so `tsc` has `src/routeTree.gen.ts` available in
// environments that don't run Vite.
//
// Skip rewriting when `src/routeTree.gen.ts` already exists and is newer than
// every file/directory under `src/routes/`, so running `bun run typecheck`
// alongside a live Vite dev server (`web` / `web-staging`) does not clobber
// Vite's generated route tree and trigger spurious SSR reloads mid-test.

function newestMtimeMs(dir: string): number {
  let latest = statSync(dir).mtimeMs;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      latest = Math.max(latest, newestMtimeMs(full));
    } else {
      latest = Math.max(latest, statSync(full).mtimeMs);
    }
  }
  return latest;
}

const root = process.cwd();
const force = process.argv.includes("--force");
const routesDir = path.join(root, "src", "routes");
const routeTreePath = path.join(root, "src", "routeTree.gen.ts");

if (
  !force &&
  existsSync(routeTreePath) &&
  existsSync(routesDir) &&
  statSync(routeTreePath).mtimeMs >= newestMtimeMs(routesDir)
) {
  // eslint-disable-next-line no-console
  console.log("routeTree.gen.ts is up to date");
  process.exit(0);
}

const config = getConfig({}, root);
const generator = new Generator({ config, root });

await generator.run();

// eslint-disable-next-line no-console
console.log("Generated routeTree.gen.ts");
