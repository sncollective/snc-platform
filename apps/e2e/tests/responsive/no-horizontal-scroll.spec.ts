import { test, expect } from "@playwright/test";

const ROUTES = ["/", "/live", "/creators"];

test.describe("no horizontal scroll at mobile viewport", () => {
  test.use({ viewport: { width: 320, height: 568 } });

  for (const route of ROUTES) {
    test(`${route} has no horizontal overflow`, async ({ page }) => {
      await page.goto(route);
      const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      const clientWidth = await page.evaluate(() => document.documentElement.clientWidth);
      expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
    });
  }
});

const SHORT_MOBILE_ROUTES = ["/studio", "/unsubscribe", "/join/animalfuture"];

test.describe("mobile footer clears fixed bottom tab bar", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  for (const route of SHORT_MOBILE_ROUTES) {
    test(`${route} footer content clears the bottom tab bar`, async ({ page }) => {
      await page.goto(route, { waitUntil: "networkidle" });
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));

      const tabBar = page.locator("nav:has(button[aria-label='More navigation'])");
      await expect(tabBar).toBeVisible();
      const tabBarBox = await tabBar.boundingBox();
      expect(tabBarBox).not.toBeNull();

      const copyright = page.locator("footer").getByText(/©/);
      await expect(copyright).toBeVisible();
      const copyrightBox = await copyright.boundingBox();
      expect(copyrightBox).not.toBeNull();

      expect(copyrightBox!.y + copyrightBox!.height).toBeLessThanOrEqual(tabBarBox!.y);
    });
  }
});
