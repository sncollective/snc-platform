import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { nitro } from "nitro/vite";
import tsConfigPaths from "vite-tsconfig-paths";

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
