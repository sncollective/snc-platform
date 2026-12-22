import { defineConfig, devices } from "@playwright/test";

const IS_CI = !!process.env.CI;
const DEFAULT_TEST_CONTROL_SECRET = "dev-e2e-test-control-secret-minimum-32-chars";
const TEST_CONTROL_SECRET = process.env.TEST_CONTROL_SECRET ?? DEFAULT_TEST_CONTROL_SECRET;

/**
 * Locally: use the staging environment (port 3082 via Caddy); its flag posture
 * is set by the PM2 processes and .env, not here.
 *
 * CI: start fresh servers with explicit feature flag env vars.
 */

/**
 * The CI API server runs with NODE_ENV unset, and the API config refuses to
 * load without this secret anywhere but development. The PM2 dev stack used
 * locally runs under NODE_ENV=development and does not need it here.
 */
const SRS_CALLBACK_SECRET = "e2e-srs-callback-secret-minimum-32-chars";

/** Feature flags for the CI servers: every gated domain off. */
const PROD_FLAGS = {
  FEATURE_SUBSCRIPTION: "false",
  FEATURE_MERCH: "false",
  FEATURE_BOOKING: "false",
  FEATURE_EMISSIONS: "false",
  FEATURE_FEDERATION: "false",
};

/** Vite-prefixed flags for the web server. */
const VITE_FLAGS = Object.fromEntries(
  Object.entries(PROD_FLAGS).map(([k, v]) => [`VITE_${k}`, v]),
);

/**
 * Specs that restart the `snc-liquidsoap` Docker container (via test-control).
 * Container restart tears down and recreates its host veth interface, which causes
 * Linux Chromium's NetworkChangeNotifier to abort in-flight requests in parallel
 * workers with `net::ERR_NETWORK_CHANGED`. Run these serially after the main
 * desktop + mobile suites complete.
 */
const PLAYOUT_RESTART_SPECS = [
  "**/creator-channel-playback.spec.ts",
  "**/creator-channel-browser-playback.spec.ts",
];

/**
 * The minimal launch surface is fixed into the bundle by `VITE_LAUNCH_MODE=minimal` at
 * build time, so neither the staging stack nor CI's main web server can serve it. The
 * `chromium-minimal` project gets one Vite dev server of its own, started here in every
 * environment, which proxies `/api` to the same API as every other project.
 */
const MINIMAL_LAUNCH_SPEC = "**/minimal-launch-mode.spec.ts";
const MINIMAL_LAUNCH_PORT = IS_CI ? 3103 : 3003;
const MINIMAL_LAUNCH_BASE_URL = `http://localhost:${MINIMAL_LAUNCH_PORT}`;

/** The API the e2e web servers proxy to: CI's fresh API, or the PM2 dev API locally. */
const API_URL = IS_CI ? "http://localhost:3100" : "http://localhost:3000";

/**
 * The Founder Supporter journeys need the subscription flag on at runtime and at build time,
 * which neither the staging stack nor CI's flag-off servers provide. `chromium-founder` gets a
 * pair of its own, started here in every environment: an API with Founder mode on and its
 * background workers off, and a Vite dev server with `VITE_FEATURE_SUBSCRIPTION=true`. The
 * API skips pg-boss and Liquidsoap startup (`E2E_DISABLE_WORKERS`, honoured only under the e2e
 * test-control profile) so the auxiliary instance never consumes the shared queues or writes
 * the shared playout config while it runs beside the primary API against the same database.
 */
const FOUNDER_SUPPORTER_SPEC = "**/founder-supporter.spec.ts";
const FOUNDER_API_PORT = IS_CI ? 3104 : 3005;
const FOUNDER_WEB_PORT = IS_CI ? 3105 : 3006;
const FOUNDER_API_URL = `http://localhost:${FOUNDER_API_PORT}`;
const FOUNDER_WEB_URL = `http://localhost:${FOUNDER_WEB_PORT}`;

/**
 * The browser reaches the paired API through the web server's `/api` proxy, so, as for CI's
 * main API, Better Auth's base URL and the CORS whitelist both name the web origin.
 */
const FOUNDER_API_SERVER_ENV = {
  FEATURE_SUBSCRIPTION: "true",
  FOUNDER_SUBSCRIPTION_ENABLED: "true",
  E2E_DISABLE_WORKERS: "true",
  PORT: String(FOUNDER_API_PORT),
  CORS_ORIGIN: FOUNDER_WEB_URL,
  BETTER_AUTH_URL: FOUNDER_WEB_URL,
  FRONTEND_URL: FOUNDER_WEB_URL,
  AUTH_RATE_LIMIT_PROFILE: "e2e",
  TEST_CONTROL_PROFILE: "e2e",
  TEST_CONTROL_SECRET,
  SRS_CALLBACK_SECRET,
};

/** Every other gated domain stays off, as on the other e2e servers; only subscriptions open. */
const FOUNDER_WEB_SERVER_ENV = {
  ...VITE_FLAGS,
  VITE_FEATURE_SUBSCRIPTION: "true",
  VITE_LAUNCH_MODE: "full",
  VITE_API_URL: FOUNDER_API_URL,
  API_INTERNAL_URL: FOUNDER_API_URL,
  VITE_SITE_URL: FOUNDER_WEB_URL,
  VITE_CACHE_DIR: "node_modules/.vite-founder",
};

/**
 * The two catch-all browser projects run every spec that is not claimed by a project of its
 * own: the playout-restart specs, the minimal launch surface and the Founder journeys.
 */
const SHARED_BROWSER_TEST_IGNORE = [
  "**/helpers/*.test.ts",
  ...PLAYOUT_RESTART_SPECS,
  MINIMAL_LAUNCH_SPEC,
  FOUNDER_SUPPORTER_SPEC,
];

/**
 * Environment of the minimal-launch server: the staging flag posture, the mode, the API
 * (for the browser's `/api` proxy and for the server's own fetches) and its own Vite cache,
 * since the staging process (or CI's web server) runs from the same root and keeps the
 * default `node_modules/.vite`.
 */
const MINIMAL_LAUNCH_SERVER_ENV = {
  ...VITE_FLAGS,
  VITE_LAUNCH_MODE: "minimal",
  VITE_API_URL: API_URL,
  API_INTERNAL_URL: API_URL,
  VITE_CACHE_DIR: "node_modules/.vite-minimal",
};

export default defineConfig({
  testDir: "./tests",
  // tests/helpers/*.test.ts are vitest-style unit tests of pure helpers,
  // not Playwright browser specs — Playwright can't load them (vitest's
  // describe/it need a vitest runner). Excluded from e2e discovery; they
  // remain typechecked by tsc as contracts. See story
  // e2e-determinism-test-vitest-import.
  testIgnore: ["**/helpers/*.test.ts"],
  fullyParallel: true,
  forbidOnly: IS_CI,
  retries: IS_CI ? 2 : 0,
  // Cap parallel browser workers: CI runs 2, and local runs 4 so single-threaded
  // Vite dev SSR (`web-staging`) is not starved when specs (including Press PDF
  // export) run concurrently across desktop and mobile projects.
  workers: IS_CI ? 2 : 4,
  // Both local (`web-staging`) and CI run unbundled Vite dev ESM, where React
  // hydration + client `useEffect` fetches can take 3-5s under parallel load.
  expect: { timeout: 10_000 },
  reporter: IS_CI
    ? [["html", { open: "never" }], ["github"], ["./tests/helpers/triage.ts"]]
    : [["html", { open: "on-failure" }], ["./tests/helpers/triage.ts"]],

  use: {
    // CI uses ports 3100/3101 to avoid colliding with the host's 3000/3001
    // (the Forgejo runner shares the host network with the dev stack).
    // Local mode hits staging via Caddy on 3082.
    baseURL: IS_CI ? "http://localhost:3101" : "http://localhost:3082",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },

  projects: [
    {
      name: "setup",
      testDir: ".",
      testMatch: /global\.setup\.ts/,
    },
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
      testIgnore: SHARED_BROWSER_TEST_IGNORE,
      dependencies: ["setup"],
    },
    {
      name: "mobile",
      use: { ...devices["Pixel 7"] },
      testIgnore: SHARED_BROWSER_TEST_IGNORE,
      dependencies: ["setup"],
    },
    {
      name: "chromium-playout",
      use: { ...devices["Desktop Chrome"] },
      testMatch: PLAYOUT_RESTART_SPECS,
      dependencies: ["chromium", "mobile"],
      fullyParallel: false,
    },
    {
      name: "chromium-minimal",
      use: { ...devices["Desktop Chrome"], baseURL: MINIMAL_LAUNCH_BASE_URL },
      testMatch: [MINIMAL_LAUNCH_SPEC],
      // One browser at a time against the one minimal-mode server.
      workers: 1,
      // Its pages reach the same API as every other project's, from the same client address,
      // and share the API's per-client general auth bucket (60 session lookups a minute under
      // the strict profile, 1,000 under the e2e profile this suite runs with). Running after
      // the desktop and mobile suites keeps the suite's page loads within it instead of
      // stacking a fifth browser onto their peak.
      dependencies: ["setup", "chromium", "mobile"],
    },
    {
      name: "chromium-founder",
      use: { ...devices["Desktop Chrome"], baseURL: FOUNDER_WEB_URL },
      testMatch: [FOUNDER_SUPPORTER_SPEC],
      // One browser at a time against the one paired API and web server. It runs last so its
      // pages never add a browser to the other suites' peak load on the shared auth bucket.
      workers: 1,
      fullyParallel: false,
      dependencies: ["setup", "chromium", "mobile", "chromium-playout"],
    },
  ],

  webServer: [
    ...(IS_CI
      ? [
          {
            command: "bun run --filter @snc/api dev",
            port: 3100,
            reuseExistingServer: false,
            env: {
              ...PROD_FLAGS,
              PORT: "3100",
              // Web in CI runs on :3101 via Vite; API's default CORS_ORIGIN is
              // :3080 (the prod-like Caddy port). Override so the API trusts
              // requests coming from the CI web origin.
              CORS_ORIGIN: "http://localhost:3101",
              BETTER_AUTH_URL: "http://localhost:3101",
              AUTH_RATE_LIMIT_PROFILE: "e2e",
              TEST_CONTROL_PROFILE: "e2e",
              TEST_CONTROL_SECRET,
              SRS_CALLBACK_SECRET,
            },
            cwd: "../..",
          },
          {
            command: "cd apps/web && bun run vite -- --port 3101",
            port: 3101,
            reuseExistingServer: false,
            env: { ...VITE_FLAGS, VITE_API_URL: "http://localhost:3100" },
            cwd: "../..",
          },
        ]
      : []),
    {
      command: `cd apps/web && bun run vite -- --port ${MINIMAL_LAUNCH_PORT} --strictPort`,
      port: MINIMAL_LAUNCH_PORT,
      // Locally a server an interrupted run left on the port is reused; CI always starts fresh.
      reuseExistingServer: !IS_CI,
      env: MINIMAL_LAUNCH_SERVER_ENV,
      cwd: "../..",
    },
    // The Founder Supporter pair: same conventions as the minimal-launch server above.
    {
      command: "bun run --filter @snc/api dev",
      port: FOUNDER_API_PORT,
      reuseExistingServer: !IS_CI,
      env: FOUNDER_API_SERVER_ENV,
      cwd: "../..",
    },
    {
      command: `cd apps/web && bun run vite -- --port ${FOUNDER_WEB_PORT} --strictPort`,
      port: FOUNDER_WEB_PORT,
      reuseExistingServer: !IS_CI,
      env: FOUNDER_WEB_SERVER_ENV,
      cwd: "../..",
    },
  ],
});
