import { defineConfig, devices } from "@playwright/test";

const IS_CI = !!process.env.CI;
const USE_BUILT_WEB = IS_CI || process.env.E2E_USE_BUILT_WEB === "true";
const DEFAULT_TEST_CONTROL_SECRET = "dev-e2e-test-control-secret-minimum-32-chars";
const TEST_CONTROL_SECRET = process.env.TEST_CONTROL_SECRET ?? DEFAULT_TEST_CONTROL_SECRET;
const E2E_SUITE_VALUES = ["all", "main", "minimal", "founder"] as const;

type E2eSuite = typeof E2E_SUITE_VALUES[number];

function parseE2eSuite(value: string): E2eSuite {
  if (E2E_SUITE_VALUES.includes(value as E2eSuite)) return value as E2eSuite;
  throw new Error(`E2E_SUITE must be one of ${E2E_SUITE_VALUES.join(", ")}; received ${value}`);
}

const E2E_SUITE = parseE2eSuite(process.env.E2E_SUITE ?? "all");

/**
 * Locally: use the staging environment (port 3082 via Caddy); its flag posture
 * is set by the PM2 processes and .env, not here. CI and explicit built-web
 * verification start fresh, non-watching servers with explicit feature flags.
 */

/**
 * The fresh API server runs with NODE_ENV unset, and the API config refuses to
 * load without this secret anywhere but development. The PM2 dev stack used
 * locally runs under NODE_ENV=development and does not need it here.
 */
const SRS_CALLBACK_SECRET = "e2e-srs-callback-secret-minimum-32-chars";

/** Feature flags for the fresh API servers: every gated domain off. */
const PROD_FLAGS = {
  FEATURE_SUBSCRIPTION: "false",
  FEATURE_MERCH: "false",
  FEATURE_BOOKING: "false",
  FEATURE_EMISSIONS: "false",
  FEATURE_FEDERATION: "false",
};

/** Vite-prefixed flags for local dev servers; built-web flags are set at build time. */
const VITE_FLAGS = Object.fromEntries(
  Object.entries(PROD_FLAGS).map(([key, value]) => [`VITE_${key}`, value]),
);

/** Start tsx directly from the API workspace: env.ts loads .env without a watcher. */
const API_COMMAND = "cd apps/api && bunx tsx --import ./src/env.ts src/index.ts";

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

const MINIMAL_LAUNCH_SPEC = "**/minimal-launch-mode.spec.ts";
const MINIMAL_LAUNCH_PORT = USE_BUILT_WEB ? 3103 : 3003;
const MINIMAL_LAUNCH_BASE_URL = `http://localhost:${MINIMAL_LAUNCH_PORT}`;
const FOUNDER_SUPPORTER_SPEC = "**/founder-supporter.spec.ts";
const FOUNDER_API_PORT = USE_BUILT_WEB ? 3104 : 3005;
const FOUNDER_WEB_PORT = USE_BUILT_WEB ? 3105 : 3006;
const FOUNDER_API_URL = `http://localhost:${FOUNDER_API_PORT}`;
const FOUNDER_WEB_URL = `http://localhost:${FOUNDER_WEB_PORT}`;
const MAIN_API_URL = USE_BUILT_WEB ? "http://localhost:3100" : "http://localhost:3000";
const MAIN_WEB_URL = USE_BUILT_WEB ? "http://localhost:3101" : "http://localhost:3082";
const ACTIVE_BASE_URL = USE_BUILT_WEB && E2E_SUITE === "minimal"
  ? MINIMAL_LAUNCH_BASE_URL
  : E2E_SUITE === "founder"
    ? FOUNDER_WEB_URL
    : MAIN_WEB_URL;

/** Mobile covers high-value responsive and public journeys; desktop retains every general spec. */
const MOBILE_SPECS = [
  "**/responsive/no-horizontal-scroll.spec.ts",
  "**/navigation.spec.ts",
  "**/landing.spec.ts",
  "**/content-detail.spec.ts",
  "**/creator-profile.spec.ts",
  "**/creator-press-kit.spec.ts",
  "**/creator-manage-press-photos.spec.ts",
  "**/join-follower.spec.ts",
  "**/studio-inquiry.spec.ts",
  "**/mailing-list.spec.ts",
  "**/auth-flow.spec.ts",
  "**/accessibility.spec.ts",
];

/**
 * The browser reaches the paired API through the web server's `/api` proxy, so
 * Better Auth's base URL and the CORS whitelist both name the web origin.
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

/** Every other gated domain stays off; only subscriptions open for Founder journeys. */
const FOUNDER_WEB_SERVER_ENV = {
  ...VITE_FLAGS,
  VITE_FEATURE_SUBSCRIPTION: "true",
  VITE_LAUNCH_MODE: "full",
  VITE_API_URL: FOUNDER_API_URL,
  API_INTERNAL_URL: FOUNDER_API_URL,
  VITE_SITE_URL: FOUNDER_WEB_URL,
  VITE_CACHE_DIR: "node_modules/.vite-founder",
};

/** Local minimal mode uses its own Vite cache beside the staging process. */
const MINIMAL_LAUNCH_SERVER_ENV = {
  ...VITE_FLAGS,
  VITE_LAUNCH_MODE: "minimal",
  VITE_API_URL: MAIN_API_URL,
  API_INTERNAL_URL: MAIN_API_URL,
  VITE_CACHE_DIR: "node_modules/.vite-minimal",
};

/**
 * The catch-all desktop project runs every spec not claimed by a specialized
 * project. Mobile instead opts into the explicit responsive matrix above.
 */
const SHARED_BROWSER_TEST_IGNORE = [
  "**/helpers/*.test.ts",
  ...PLAYOUT_RESTART_SPECS,
  MINIMAL_LAUNCH_SPEC,
  FOUNDER_SUPPORTER_SPEC,
];

function primaryApiServer(webOrigin: string) {
  return {
    command: API_COMMAND,
    port: 3100,
    reuseExistingServer: false,
    env: {
      ...PROD_FLAGS,
      PORT: "3100",
      CORS_ORIGIN: webOrigin,
      BETTER_AUTH_URL: webOrigin,
      FRONTEND_URL: webOrigin,
      AUTH_RATE_LIMIT_PROFILE: "e2e",
      TEST_CONTROL_PROFILE: "e2e",
      TEST_CONTROL_SECRET,
      SRS_CALLBACK_SECRET,
      // Local built-web verification must not consume PM2's queues or playout.
      ...(!IS_CI ? { E2E_DISABLE_WORKERS: "true" } : {}),
    },
    cwd: "../..",
  };
}

function builtWebServer(proxyPort: number, webInternalPort: number, apiUrl: string) {
  return {
    command: "node apps/e2e/scripts/e2e-web-proxy.mjs",
    port: proxyPort,
    reuseExistingServer: false,
    env: {
      E2E_PROXY_PORT: String(proxyPort),
      E2E_WEB_INTERNAL_PORT: String(webInternalPort),
      E2E_API_URL: apiUrl,
    },
    cwd: "../..",
  };
}

const MAIN_PROXY = builtWebServer(3101, 3111, "http://127.0.0.1:3100");
const MINIMAL_PROXY = builtWebServer(3103, 3113, "http://127.0.0.1:3100");
const FOUNDER_PROXY = builtWebServer(3105, 3115, `http://127.0.0.1:${FOUNDER_API_PORT}`);
const FOUNDER_API_SERVER = {
  command: API_COMMAND,
  port: FOUNDER_API_PORT,
  reuseExistingServer: !USE_BUILT_WEB,
  env: FOUNDER_API_SERVER_ENV,
  cwd: "../..",
};
const MINIMAL_VITE_SERVER = {
  command: `cd apps/web && bun run vite -- --port ${MINIMAL_LAUNCH_PORT} --strictPort`,
  port: MINIMAL_LAUNCH_PORT,
  reuseExistingServer: true,
  env: MINIMAL_LAUNCH_SERVER_ENV,
  cwd: "../..",
};
const FOUNDER_VITE_SERVER = {
  command: `cd apps/web && bun run vite -- --port ${FOUNDER_WEB_PORT} --strictPort`,
  port: FOUNDER_WEB_PORT,
  reuseExistingServer: true,
  env: FOUNDER_WEB_SERVER_ENV,
  cwd: "../..",
};

const webServer = (() => {
  if (USE_BUILT_WEB) {
    if (E2E_SUITE === "main") {
      return [primaryApiServer("http://localhost:3101"), MAIN_PROXY];
    }
    if (E2E_SUITE === "minimal") {
      return [primaryApiServer("http://localhost:3103"), MINIMAL_PROXY];
    }
    if (E2E_SUITE === "founder") return [FOUNDER_API_SERVER, FOUNDER_PROXY];
    return [
      primaryApiServer("http://localhost:3101"),
      MAIN_PROXY,
      MINIMAL_PROXY,
      FOUNDER_API_SERVER,
      FOUNDER_PROXY,
    ];
  }

  if (E2E_SUITE === "main") return [];
  if (E2E_SUITE === "minimal") return [MINIMAL_VITE_SERVER];
  if (E2E_SUITE === "founder") return [FOUNDER_API_SERVER, FOUNDER_VITE_SERVER];
  return [MINIMAL_VITE_SERVER, FOUNDER_API_SERVER, FOUNDER_VITE_SERVER];
})();

const SETUP_PROJECT = {
  name: "setup",
  testDir: ".",
  testMatch: /global\.setup\.ts/,
};
const CHROMIUM_PROJECT = {
  name: "chromium",
  use: { ...devices["Desktop Chrome"] },
  testIgnore: SHARED_BROWSER_TEST_IGNORE,
  dependencies: ["setup"],
};
const MOBILE_PROJECT = {
  name: "mobile",
  use: { ...devices["Pixel 7"] },
  testMatch: MOBILE_SPECS,
  dependencies: ["setup"],
};
const PLAYOUT_PROJECT = {
  name: "chromium-playout",
  use: { ...devices["Desktop Chrome"] },
  testMatch: PLAYOUT_RESTART_SPECS,
  dependencies: ["chromium", "mobile"],
  fullyParallel: false,
};
const MINIMAL_PROJECT = {
  name: "chromium-minimal",
  use: { ...devices["Desktop Chrome"], baseURL: MINIMAL_LAUNCH_BASE_URL },
  testMatch: [MINIMAL_LAUNCH_SPEC],
  workers: 1,
  dependencies: ["setup", "chromium", "mobile"],
};
const FOUNDER_PROJECT = {
  name: "chromium-founder",
  use: { ...devices["Desktop Chrome"], baseURL: FOUNDER_WEB_URL },
  testMatch: [FOUNDER_SUPPORTER_SPEC],
  workers: 1,
  fullyParallel: false,
  dependencies: ["setup", "chromium", "mobile", "chromium-playout"],
};

const projects = (() => {
  if (E2E_SUITE === "main") {
    return [SETUP_PROJECT, CHROMIUM_PROJECT, MOBILE_PROJECT, PLAYOUT_PROJECT];
  }
  if (E2E_SUITE === "minimal") {
    return [SETUP_PROJECT, { ...MINIMAL_PROJECT, dependencies: ["setup"] }];
  }
  if (E2E_SUITE === "founder") {
    // Founder journeys register/sign in directly against their own paired origin.
    return [{ ...FOUNDER_PROJECT, dependencies: [] }];
  }
  return [
    SETUP_PROJECT,
    CHROMIUM_PROJECT,
    MOBILE_PROJECT,
    PLAYOUT_PROJECT,
    MINIMAL_PROJECT,
    FOUNDER_PROJECT,
  ];
})();

export default defineConfig({
  testDir: "./tests",
  // Vitest-style helper unit tests cannot be loaded by the Playwright runner.
  testIgnore: ["**/helpers/*.test.ts"],
  fullyParallel: true,
  forbidOnly: IS_CI,
  retries: IS_CI ? 2 : 0,
  // Cap parallel browser workers to avoid starving SSR/Press PDF export and to keep CI
  // comfortably inside the 4 GB Forgejo runner host alongside Postgres and Nitro.
  workers: IS_CI ? 1 : 4,
  expect: { timeout: 10_000 },
  reporter: IS_CI
    ? [
      ["html", {
        open: "never",
        outputFolder: process.env.PLAYWRIGHT_HTML_REPORT ?? "playwright-report",
      }],
      ["github"],
      ["./tests/helpers/triage.ts"],
    ]
    : [
      ["html", {
        open: "on-failure",
        outputFolder: process.env.PLAYWRIGHT_HTML_REPORT ?? "playwright-report",
      }],
      ["./tests/helpers/triage.ts"],
    ],

  use: {
    baseURL: ACTIVE_BASE_URL,
    trace: IS_CI ? "on-first-retry" : "retain-on-failure",
    screenshot: "only-on-failure",
    video: IS_CI ? "on-first-retry" : "retain-on-failure",
  },

  projects,
  webServer,
});
