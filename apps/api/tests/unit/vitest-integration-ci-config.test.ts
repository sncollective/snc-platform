import { existsSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { CI_INTEGRATION_EXCLUDES } from "../../vitest.integration-ci.config.js";

const apiRoot = resolve(import.meta.dirname, "../..");

describe("CI integration config", () => {
  it("has no stale exclusion paths", () => {
    for (const excludedPath of CI_INTEGRATION_EXCLUDES) {
      expect(existsSync(resolve(apiRoot, excludedPath)), excludedPath).toBe(true);
    }
  });

  it("keeps core Postgres compliance and security suites in CI", () => {
    const requiredSuites = [
      "account-privacy.test.ts",
      "auth-two-factor.test.ts",
      "consent-log.test.ts",
      "content-captions.test.ts",
      "dmca.test.ts",
      "privacy-maintenance.test.ts",
      "signup-age-eligibility.test.ts",
    ];

    for (const suite of requiredSuites) {
      expect(CI_INTEGRATION_EXCLUDES).not.toContain(`tests/integration/${suite}`);
    }
  });
});
