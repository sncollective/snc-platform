import { test, expect } from "@playwright/test";

test.describe("Auth guards", () => {
  test("governance calendar redirects unauthenticated users to login", async ({
    page,
  }) => {
    await page.goto("/governance/calendar");
    await expect(page).toHaveURL(/\/login/);
  });

  test("admin redirects unauthenticated users to login", async ({ page }) => {
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/login/);
  });

  test("settings redirects unauthenticated users to login", async ({
    page,
  }) => {
    await page.goto("/settings");
    await expect(page).toHaveURL(/\/login/);
  });

  test("login preserves returnTo parameter", async ({ page }) => {
    await page.goto("/governance/calendar");
    await expect(page).toHaveURL(/returnTo.*governance.*calendar/);
  });

  test("unknown creator, press, and join handles render 404 instead of 500", async ({ page }) => {
    for (const path of [
      "/creators/nonexistent-band-404",
      "/creators/nonexistent-band-404/press",
      "/join/nonexistent-band-404",
    ]) {
      const response = await page.goto(path);
      expect(response?.status()).toBe(404);
      await expect(page.getByText("Something went wrong")).toHaveCount(0);
    }
  });
});

test.describe("Signed-in unauthorized route guards", () => {
  test.use({ storageState: "auth/subscriber.json" });

  test("renders 403 Access denied instead of 500 for non-authorized protected routes", async ({
    page,
  }) => {
    for (const path of ["/studio/inquiries", "/creators/maya-chen/manage"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { name: "Access denied" })).toBeVisible();
      await expect(page.getByText("Something went wrong")).toHaveCount(0);
    }
  });
});
