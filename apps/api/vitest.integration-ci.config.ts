import { config } from "dotenv";
import { defineConfig } from "vitest/config";

// CI supplies a complete, isolated environment. Loading the developer root
// .env there could reintroduce Garage, imgproxy, or other host-specific config.
if (process.env.CI !== "true") {
  config();
  config({ path: "../../.env" });
}

export const CI_INTEGRATION_EXCLUDES: readonly string[] = [
  // Garage S3 object storage and tusd/S3 multipart operations.
  "tests/integration/tusd-hook-authorization.test.ts",
  "tests/integration/upload-hardening.test.ts",
  "tests/integration/upload-multipart-ownership.test.ts",

  // Playwright/Chromium, live web/imgproxy, and poppler host tooling.
  "tests/integration/content-library-migration.test.ts",
  "tests/integration/library.test.ts",
  "tests/integration/press-primitives-render.test.ts",
  "tests/integration/template-artifact.test.ts",

  // Docker-contained Typst workers or a locally installed Typst CLI.
  "tests/integration/press-primitives-typst.test.ts",
  "tests/integration/template-runtime.test.ts",
  "tests/integration/typst-template-render.test.ts",
  "tests/integration/typst-template-runtime-abi.test.ts",
];

export default defineConfig({
  test: {
    include: ["tests/integration/**/*.test.ts"],
    exclude: [...CI_INTEGRATION_EXCLUDES],
    setupFiles: ["./tests/integration/setup.ts"],
    testTimeout: 30_000,
    fileParallelism: false,
    pool: "forks",
    restoreMocks: true,
    mockReset: true,
    unstubGlobals: true,
  },
});
