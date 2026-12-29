import { test, expect } from "@playwright/test";
import type { Page, TestInfo } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

import { waitForHydration } from "./helpers/hydration.js";
import { trackPageHealth } from "./helpers/page-health.js";
import { expectDmcaStandingPage, expectLocalPreferenceReset } from "./helpers/standing-pages.js";

// ── Constants ──

/** Public routes held to the WCAG 2.2 AA bar. Both Playwright projects run the sweep, so each is read at a desktop and at a phone viewport. */
const PUBLIC_ROUTES = ["/", "/privacy", "/terms", "/about", "/studio/inquire", "/login", "/accessibility", "/dmca"] as const;

const APPEARANCES = ["light", "dark"] as const;
type Appearance = (typeof APPEARANCES)[number];

/**
 * WCAG 2.2 Level A and AA. axe tags a rule with the version that introduced its success
 * criterion, so 2.2 is the 2.0, 2.1 and 2.2 tag sets together, not the `wcag22aa` tag alone.
 */
const WCAG_22_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] as const;

/** Impacts that fail the sweep. Lesser impacts are recorded on the test, not failed. */
const BLOCKING_IMPACTS: readonly string[] = ["critical", "serious"];

type AxeResults = Awaited<ReturnType<AxeBuilder["analyze"]>>;
type AxeViolation = AxeResults["violations"][number];

// ── Private Helpers ──

/**
 * Let web fonts resolve and finite animations and transitions reach their end, so contrast is
 * measured on the page a visitor settles on rather than on a mid-fade frame.
 */
const settleRendering = async (page: Page): Promise<void> => {
  await page.evaluate(async () => {
    await document.fonts.ready;
    const finite = document
      .getAnimations()
      .filter((animation) => animation.effect?.getComputedTiming().endTime !== Infinity);
    await Promise.all(finite.map((animation) => animation.finished.catch(() => undefined)));
  });
};

const describeViolation = (violation: AxeViolation): string =>
  [
    `${violation.impact ?? "unknown impact"} ${violation.id}: ${violation.help} (${violation.helpUrl})`,
    ...violation.nodes.map((node) => `  - ${node.target.join(" ")}: ${(node.failureSummary ?? "").replace(/\s+/g, " ")}`),
  ].join("\n");

const isBlocking = (violation: AxeViolation): boolean =>
  typeof violation.impact === "string" && BLOCKING_IMPACTS.includes(violation.impact);

const summarize = (entries: readonly { id: string; nodes: readonly unknown[] }[]): string =>
  entries.map((entry) => `${entry.id} x${entry.nodes.length}`).join(", ");

const recordFindings = (testInfo: TestInfo, results: AxeResults, blocking: readonly AxeViolation[]): void => {
  // Needs-review results are not violations: axe could not decide (a background behind a
  // pseudo element or a translucent overlay). They are recorded for a manual pass.
  if (results.incomplete.length > 0) {
    testInfo.annotations.push({ type: "axe-needs-review", description: summarize(results.incomplete) });
  }
  const lesser = results.violations.filter((violation) => !blocking.includes(violation));
  if (lesser.length > 0) {
    testInfo.annotations.push({ type: "axe-violations-non-blocking", description: lesser.map(describeViolation).join("\n") });
  }
};

// ── Structural accessibility ──

test.describe("Accessibility", () => {
  test("skip-to-content link works", async ({ page }) => {
    await page.goto("/");

    // Press Tab to focus the skip link
    await page.keyboard.press("Tab");

    const skipLink = page.getByRole("link", { name: /skip to main content/i });
    await expect(skipLink).toBeFocused();

    // Activate it
    await page.keyboard.press("Enter");

    // Main content area should exist
    const main = page.locator("#main-content");
    await expect(main).toBeVisible();
  });

  test("login form has proper aria attributes on errors", async ({ page }) => {
    await page.goto("/login");
    // The form is server-rendered; a submit before hydration falls through to a native form post.
    await waitForHydration(page);

    // Submit empty form
    await page.getByRole("button", { name: /log in|sign in/i }).click();

    // Error messages should have role="alert"
    const alerts = page.locator("[role='alert']");
    await expect(alerts.first()).toBeVisible();

    // Email field should have aria-invalid
    const emailInput = page.getByLabel("Email");
    await expect(emailInput).toHaveAttribute("aria-invalid", "true");
  });
});

test.describe("Standing legal and policy pages", () => {
  test("DMCA publishes its notice procedures and standing-page links", async ({ page }) => {
    const health = trackPageHealth(page);
    await expectDmcaStandingPage(page);
    health.assertClean();
  });

  test("Privacy resets local preferences and announces the result", async ({ page }) => {
    const health = trackPageHealth(page);
    await expectLocalPreferenceReset(page);
    health.assertClean();
  });
});

// ── Automated WCAG 2.2 AA sweep ──

test.describe("axe-core WCAG 2.2 AA sweep", () => {
  for (const route of PUBLIC_ROUTES) {
    for (const appearance of APPEARANCES) {
      test(`${route} has no critical or serious violation (${appearance})`, async ({ page }, testInfo) => {
        // The site follows the system appearance and the reduced-motion setting. Reduced motion
        // also keeps transitions from being measured mid-flight.
        await page.emulateMedia({ colorScheme: appearance, reducedMotion: "reduce" });
        const response = await page.goto(route, { waitUntil: "networkidle" });
        expect(response?.status()).toBe(200);
        await waitForHydration(page);
        // The appearance resolves at first paint; confirm it landed, so a dark sweep never
        // re-tests the light page without anyone knowing.
        await expect(page.locator("html")).toHaveAttribute("data-theme", appearance);
        await settleRendering(page);

        const results = await new AxeBuilder({ page })
          .withTags([...WCAG_22_AA_TAGS])
          // axe ships target-size (2.5.8), the one rule under wcag22aa, disabled as experimental.
          // Enabled here so the 2.2 tag means something; it is stable on these pages.
          .options({ rules: { "target-size": { enabled: true } } })
          .analyze();
        const blocking = results.violations.filter(isBlocking);
        recordFindings(testInfo, results, blocking);

        if (blocking.length > 0) {
          await testInfo.attach("axe-results.json", {
            body: JSON.stringify(results, null, 2),
            contentType: "application/json",
          });
        }
        expect(
          blocking.map(describeViolation),
          `${route} in ${appearance} mode (${testInfo.project.name}): axe-core ${WCAG_22_AA_TAGS.join(", ")} violations`,
        ).toEqual([]);
      });
    }
  }
});
