import { test, expect } from "@playwright/test";

test.describe("Settings", () => {
  test.use({ storageState: "auth/subscriber.json" });

  test("loads settings page with change password form", async ({ page }) => {
    await page.goto("/settings");

    // Page heading
    await expect(
      page.getByRole("heading", { name: "Settings" }),
    ).toBeVisible();

    // Change password form fields
    await expect(
      page.getByRole("heading", { name: "Change password" }),
    ).toBeVisible();
    await expect(page.getByLabel(/current password/i)).toBeVisible();
    await expect(page.getByLabel(/new password/i).first()).toBeVisible();
  });

  test("notification preferences renders human labels and styled toggles", async ({ page }) => {
    await page.goto("/settings/notifications");

    await expect(
      page.getByRole("heading", { name: "Notification Preferences" }),
    ).toBeVisible();
    await expect(page.getByRole("cell", { name: "Channel goes live" })).toBeVisible();
    await expect(page.getByText("channel_go_live")).toHaveCount(0);

    const firstToggle = page.locator("table button[aria-pressed]").first();
    await expect(firstToggle).toBeVisible();
    const box = await firstToggle.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.height).toBeGreaterThanOrEqual(44);
  });
});
