import { test, expect } from "@playwright/test";
import type { Locator, Page, TestInfo } from "@playwright/test";

import { waitForHydration } from "./helpers/hydration.js";
import { isMobile } from "./helpers/nav.js";
import { trackPageHealth } from "./helpers/page-health.js";
import { PLAYOUT_SPECS_SKIPPED, PLAYOUT_SKIP_REASON } from "./helpers/playout-stack.js";

/**
 * Admin Playout surface (`/admin/playout`) — Content Pool count vs list consistency.
 *
 * Verifies that every active playout channel tab loads cleanly with zero API errors,
 * displays rendered Content Pool rows matching the header's `(N items)` count without
 * contradicting itself with "No content in pool", and populates the "+ Add to Queue"
 * picker when pool items are present.
 */

function contentPool(page: Page, testInfo: TestInfo): Locator {
  return page.getByRole(isMobile(testInfo) ? "list" : "table", {
    name: "Content pool",
  });
}

async function openPicker(
  panel: Locator,
  buttonName: string,
  fieldLabel: string,
): Promise<Locator> {
  const field = panel.getByLabel(fieldLabel);
  await expect(async () => {
    await panel.getByRole("button", { name: buttonName }).click();
    await expect(field).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 10_000 });
  return field;
}

test.describe("Admin playout surface", () => {
  test.use({ storageState: "auth/admin.json" });

  test("Content Pool header count matches rendered pool items and queue picker across channels", async ({
    page,
  }, testInfo) => {
    test.skip(PLAYOUT_SPECS_SKIPPED, PLAYOUT_SKIP_REASON);

    const health = trackPageHealth(page);

    await page.goto("/admin/playout");
    await waitForHydration(page);

    await expect(
      page.getByRole("heading", { level: 1, name: "Playout" }),
    ).toBeVisible();

    const tablist = page.getByRole("tablist", { name: "Playout channels" });
    await expect(tablist).toBeVisible();

    const tabs = tablist.getByRole("tab");
    const tabCount = await tabs.count();
    expect(tabCount).toBeGreaterThan(0);

    for (let i = 0; i < tabCount; i++) {
      const tab = tabs.nth(i);
      if ((await tab.getAttribute("aria-selected")) !== "true") {
        await tab.click();
      }
      await expect(tab).toHaveAttribute("aria-selected", "true");

      const panel = page.getByRole("tabpanel");
      const poolHeading = panel.getByRole("heading", {
        name: /^Content Pool \(\d+ items\)$/,
      });
      await expect(poolHeading).toBeVisible();
      await expect(panel.getByText("Loading…")).toHaveCount(0);
      await expect(panel.getByRole("alert")).toHaveCount(0);

      const headingText = (await poolHeading.textContent()) ?? "";
      const match = /Content Pool \((\d+) items\)/.exec(headingText);
      expect(match).not.toBeNull();
      const expectedCount = Number(match![1]);

      if (expectedCount > 0) {
        await expect(panel.getByText(/No content in pool/i)).toHaveCount(0);

        const pool = contentPool(page, testInfo);
        await expect(pool).toBeVisible();
        if (isMobile(testInfo)) {
          await expect(pool.getByRole("listitem")).toHaveCount(expectedCount);
        } else {
          // Desktop table includes 1 header row plus `expectedCount` body rows.
          await expect(pool.getByRole("row")).toHaveCount(expectedCount + 1);
        }

        // Verify "+ Add to Queue" surfaces the same populated pool items.
        await openPicker(panel, "+ Add to Queue", "Filter pool items");
        const listbox = panel.getByRole("listbox", {
          name: "Content pool results",
        });
        await expect(listbox).toBeVisible();
        await expect(listbox.getByRole("option")).toHaveCount(expectedCount);
        await expect(listbox.getByText(/No items in pool/i)).toHaveCount(0);
        await page.keyboard.press("Escape");
        await expect(listbox).toBeHidden();
      } else {
        await expect(panel.getByText(/No content in pool/i)).toBeVisible();
      }
    }

    health.assertClean();
  });
});
