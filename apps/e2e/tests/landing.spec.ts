import { test, expect } from "@playwright/test";

import { mainNav } from "./helpers/nav.js";

test.describe("Landing page", () => {
  test("loads with hero section and featured creators", async ({ page }, testInfo) => {
    await page.goto("/");

    // Page title
    await expect(page).toHaveTitle(/S\/NC/);

    // Hero section renders
    const hero = page.getByRole("heading", { level: 1 });
    await expect(hero).toBeVisible();

    // Featured creators section (heading + region both labeled "Creators"
    // since the 0.2.7 landing redesign).
    const creatorsHeading = page.getByRole("heading", {
      name: "Creators",
      exact: true,
    });
    await expect(creatorsHeading).toBeVisible();

    // At least one creator card is visible (Maya is seeded)
    const creatorsRegion = page.getByRole("region", {
      name: "Creators",
      exact: true,
    });
    await expect(creatorsRegion).toBeVisible();

    // Every creator card in the horizontal row should share uniform width and height
    // regardless of whether a creator has a bio or not.
    const cardLinks = creatorsRegion.getByRole("link");
    const cardCount = await cardLinks.count();
    expect(cardCount).toBeGreaterThanOrEqual(2);
    const boxes = await Promise.all(
      Array.from({ length: cardCount }, (_, i) => cardLinks.nth(i).boundingBox()),
    );
    const firstBox = boxes[0];
    expect(firstBox).not.toBeNull();
    for (const box of boxes) {
      expect(box).not.toBeNull();
      expect(Math.abs(box!.width - firstBox!.width)).toBeLessThanOrEqual(1);
      expect(Math.abs(box!.height - firstBox!.height)).toBeLessThanOrEqual(1);
    }

    // Navigation present with Creators and Live links (viewport-aware surface)
    const nav = mainNav(page, testInfo);
    await expect(nav).toBeVisible();
    await expect(nav.getByRole("link", { name: "Creators" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Live" })).toBeVisible();
  });

  test("Coming Up section renders — visible with heading regardless of event count", async ({ page }) => {
    await page.goto("/");

    // The ComingUp section renders its heading in both populated and empty
    // states, so the heading itself is the stable assertion.
    const heading = page.getByRole("heading", { name: "Coming Up" });
    await expect(heading).toBeVisible();
  });
});
