import { defineConfig } from "vitest/config";

const parsedMaxWorkers = Number.parseInt(process.env.VITEST_MAX_WORKERS ?? "", 10);
const maxWorkers =
  Number.isInteger(parsedMaxWorkers) && parsedMaxWorkers > 0 ? parsedMaxWorkers : undefined;

export default defineConfig({
  test: {
    ...(maxWorkers !== undefined ? { maxWorkers } : {}),
    exclude: ["tests/integration/**", "node_modules/**"],
    restoreMocks: true,
    mockReset: true,
    unstubGlobals: true,
    // Raised from defaults (5s/10s) because concurrent dynamic imports across
    // the fork pool push heavy route-test beforeEach hooks past the default
    // hookTimeout under load. Real hangs still fail, just slower.
    testTimeout: 20_000,
    hookTimeout: 30_000,
    env: {
      DATABASE_URL: "postgres://test:test@localhost:5432/test",
      BETTER_AUTH_SECRET: "test-secret-that-is-at-least-thirty-two-characters",
      BETTER_AUTH_URL: "http://localhost:3000",
      STRIPE_SECRET_KEY: "sk_test_mock_key_for_testing_only",
      STRIPE_WEBHOOK_SECRET: "whsec_mock_webhook_secret_for_testing",
      // Vitest runs under NODE_ENV=test, and config refuses to load without
      // this secret anywhere but development.
      SRS_CALLBACK_SECRET: "test-srs-callback-secret-minimum-32-chars",
    },
  },
});
