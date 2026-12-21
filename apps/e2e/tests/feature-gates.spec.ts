import { test, expect } from "@playwright/test";

test.describe("Feature gates", () => {
  // These routes have their feature flags OFF in the staging/production config.
  // /feed is NOT here because FEATURE_CONTENT is ON in staging;
  // /emissions is NOT here because the web /emissions page is always-on standing copy.
  const DISABLED_ROUTES = ["/studio", "/merch", "/pricing"];

  for (const route of DISABLED_ROUTES) {
    test(`${route} is gated when feature is disabled`, async ({ page }) => {
      await page.goto(route);

      // Should either redirect to home or show Coming Soon
      const url = new URL(page.url());
      const wasRedirected = url.pathname === "/";
      const hasComingSoon = await page
        .getByText("Coming Soon")
        .isVisible()
        .catch(() => false);

      expect(
        wasRedirected || hasComingSoon,
        `Expected ${route} to redirect or show Coming Soon, got ${url.pathname}`,
      ).toBe(true);
    });
  }

  test("/emissions renders its standing stance page", async ({ page }) => {
    await page.goto("/emissions");
    await expect(
      page.getByRole("heading", { name: "Emissions", exact: true }),
    ).toBeVisible();
  });

  test("/about renders its standing cooperative page", async ({ page }) => {
    await page.goto("/about");
    await expect(
      page.getByRole("heading", { name: "What is S/NC?", exact: true }),
    ).toBeVisible();
  });
});
