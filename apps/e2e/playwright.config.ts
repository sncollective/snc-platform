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
      testIgnore: ["**/helpers/*.test.ts", ...PLAYOUT_RESTART_SPECS],
      dependencies: ["setup"],
    },
    {
      name: "mobile",
      use: { ...devices["Pixel 7"] },
      testIgnore: ["**/helpers/*.test.ts", ...PLAYOUT_RESTART_SPECS],
      dependencies: ["setup"],
    },
    {
      name: "chromium-playout",
      use: { ...devices["Desktop Chrome"] },
      testMatch: PLAYOUT_RESTART_SPECS,
      dependencies: ["chromium", "mobile"],
      fullyParallel: false,
    },
  ],

  webServer: IS_CI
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
    : [],
});
