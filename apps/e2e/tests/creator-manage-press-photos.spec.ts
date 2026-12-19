import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { contextNav } from "./helpers/nav.js";
import { trackPageHealth } from "./helpers/page-health.js";

const CREATOR_HANDLE = "sam-okafor";
const MANAGE_PATH = `/creators/${CREATOR_HANDLE}/manage`;

/** Manage sections reached from the context navigation, each with the landmark that proves it rendered. */
const SECTIONS = [
  {
    navLabel: "Photo studio",
    path: `${MANAGE_PATH}/photos`,
    heading: "Photo Studio",
    landmark: (page: Page) => page.getByRole("heading", { level: 2, name: "Source Photo & Cutout" }),
  },
  {
    navLabel: "Press page",
    path: `${MANAGE_PATH}/press`,
    heading: "Press page",
    landmark: (page: Page) => page.getByRole("tablist", { name: "Press page editor sections" }),
  },
] as const;

test.describe("Creator manage photo studio and press page (admin)", () => {
  test.use({ storageState: "auth/admin.json" });

  test("opens both sections from the manage navigation without errors", async ({ page }, testInfo) => {
    const health = trackPageHealth(page);

    await page.goto(SECTIONS[0].path, { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { level: 1, name: SECTIONS[0].heading })).toBeVisible();
    await expect(SECTIONS[0].landmark(page)).toBeVisible();
    await page.waitForLoadState("networkidle");

    await contextNav(page, testInfo, "Sam Okafor").getByRole("link", { name: SECTIONS[1].navLabel }).click();
    await expect(page).toHaveURL(new RegExp(`${SECTIONS[1].path}$`));
    await expect(page.getByRole("heading", { level: 1, name: SECTIONS[1].heading })).toBeVisible();
    await expect(SECTIONS[1].landmark(page)).toBeVisible();
    await page.waitForLoadState("networkidle");

    health.assertClean();
  });
});

test.describe("Creator manage photo studio and press page (non-member)", () => {
  test.use({ storageState: "auth/subscriber.json" });

  for (const section of SECTIONS) {
    test(`${section.navLabel} refuses a signed-in non-member with Access denied`, async ({ page }) => {
      const health = trackPageHealth(page);

      const response = await page.goto(section.path, { waitUntil: "networkidle" });
      expect(response?.status()).toBe(403);
      await expect(page.getByRole("heading", { name: "Access denied" })).toBeVisible();
      await expect(page.getByText("You don't have permission to view this page.")).toBeVisible();
      await expect(page.getByText("Something went wrong")).toHaveCount(0);
      await expect(page.getByRole("heading", { name: section.heading, exact: true })).toHaveCount(0);

      health.assertClean();
    });
  }
});
