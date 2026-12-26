import { createRouter as createTanStackRouter } from "@tanstack/react-router";

import { routeTree } from "./routeTree.gen";

export function getRouter() {
  // A router is created per SSR request. Development gets no nonce and therefore no CSP,
  // keeping Vite's eval-based HMR and websocket client outside the production policy.
  const nonce = typeof window === "undefined" && process.env.NODE_ENV === "production"
    ? globalThis.crypto.randomUUID()
    : undefined;
  const router = createTanStackRouter({
    routeTree,
    scrollRestoration: true,
    ssr: nonce === undefined ? {} : { nonce },
  });
  return router;
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
