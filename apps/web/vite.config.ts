import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { nitro } from "nitro/vite";
import tsConfigPaths from "vite-tsconfig-paths";

/**
 * `simple-icons` ships all 3,300+ brand icons in one 5.2 MB ESM barrel (`index.mjs`).
 * Letting Rollup parse that barrel across client + SSR + Nitro builds adds >1 GB of AST
 * heap per build. In production builds, emit a tiny virtual module containing only the
 * icons actually imported under `src/`.
 */
function slimSimpleIcons(): Plugin {
  const VIRTUAL_ID = "\0virtual:simple-icons-slim";
  const SRC_DIR = resolve(import.meta.dirname, "src");
  const IMPORT_BLOCK = /import\s*\{([^}]+)\}\s*from\s*["']simple-icons["']/g;
  let cachedCode: string | null = null;

  function collectImportedIcons(dir: string, found: Set<string>): void {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const fullPath = resolve(dir, entry.name);
      if (entry.isDirectory()) {
        collectImportedIcons(fullPath, found);
        continue;
      }
      if (!entry.isFile() || (!entry.name.endsWith(".ts") && !entry.name.endsWith(".tsx"))) {
        continue;
      }
      const source = readFileSync(fullPath, "utf8");
      if (!source.includes("simple-icons")) continue;
      for (const match of source.matchAll(IMPORT_BLOCK)) {
        const specifiers = match[1] ?? "";
        for (const raw of specifiers.split(",")) {
          const cleaned = raw.trim().replace(/^type\s+/, "");
          if (!cleaned) continue;
          const exportedName = cleaned.split(/\s+as\s+/)[0]?.trim();
          if (exportedName) found.add(exportedName);
        }
      }
    }
  }

  return {
    name: "slim-simple-icons",
    apply: "build",
    enforce: "pre",
    resolveId(id) {
      return id === "simple-icons" ? VIRTUAL_ID : null;
    },
    load(id) {
      if (id !== VIRTUAL_ID) return null;
      if (cachedCode === null) {
        const names = new Set<string>();
        collectImportedIcons(SRC_DIR, names);
        const require = createRequire(import.meta.url);
        const allIcons = require("simple-icons") as Record<
          string,
          { readonly title: string; readonly slug: string; readonly hex: string; readonly path: string } | undefined
        >;
        const lines: string[] = [];
        for (const name of [...names].sort()) {
          const icon = allIcons[name];
          if (!icon) {
            throw new Error(`slim-simple-icons: icon "${name}" not found in simple-icons`);
          }
          lines.push(
            `export const ${name} = ${JSON.stringify({
              title: icon.title,
              slug: icon.slug,
              hex: icon.hex,
              path: icon.path,
            })};`,
          );
        }
        cachedCode = lines.join("\n");
      }
      return cachedCode;
    },
  };
}

export default defineConfig({
  build: {
    // Computing gzip sizes across all font + route chunks adds noticeable CPU/memory
    // overhead during production builds without affecting emitted assets.
    reportCompressedSize: false,
  },
  // A second dev server from this root (the e2e suite's minimal-launch server) names its
  // own dependency cache, so two servers never write the same node_modules/.vite. Unset, Vite
  // keeps its default. Vite's CLI has no flag for this, hence the environment variable.
  ...(process.env["VITE_CACHE_DIR"] && { cacheDir: process.env["VITE_CACHE_DIR"] }),
  plugins: [
    slimSimpleIcons(),
    tsConfigPaths({
      projects: ["./tsconfig.json"],
    }),
    tanstackStart(),
    react({
      babel: {
        plugins: [["babel-plugin-react-compiler", {}]],
      },
    }),
    nitro(),
  ],
  server: {
    port: 3001,
    host: "0.0.0.0",
    hmr: {
      clientPort: 3001,
    },
    // WebSocket upgrades never reach nitro's devProxy (it serves HTTP requests
    // only), so the chat socket rides Vite's own proxy: same VITE_API_URL guard
    // and no-op conditions as the devProxy below. Locally Caddy carries it.
    ...(process.env["VITE_API_URL"] && {
      proxy: {
        "/api/chat/ws": { target: process.env["VITE_API_URL"], ws: true, changeOrigin: true },
      },
    }),
  },
  nitro: {
    preset: "node-server",
    // When VITE_API_URL is set (e.g., in CI's e2e setup), proxy /api/** +
    // /uploads/** to the API. Nitro owns the dev server via nitro/vite, so for
    // requests Vite's server.proxy is ignored — devProxy is the correct hook
    // (WebSocket upgrades are the exception; see server.proxy above).
    // Locally Caddy on :3080/:3082 does the same routing; VITE_API_URL stays
    // unset so this block is a no-op.
    ...(process.env["VITE_API_URL"] && {
      devProxy: {
        "/api/**": {
          target: process.env["VITE_API_URL"],
          changeOrigin: true,
        },
        "/uploads/**": {
          target: process.env["VITE_API_URL"],
          changeOrigin: true,
        },
      },
    }),
  },
});
