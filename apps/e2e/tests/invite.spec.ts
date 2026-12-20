import { test, expect } from "@playwright/test";

test.describe("Accept invite", () => {
  test("sends signed-out visitors to sign in and back to the invite", async ({ page }) => {
    await page.goto("/invite/invalid-token-probe");

    await expect(page).toHaveURL(/\/login\?returnTo=%2Finvite%2Finvalid-token-probe/);
  });
});

test.describe("Accept invite (signed in)", () => {
  test.use({ storageState: "auth/subscriber.json" });

  test("an invalid, expired or used token gets guidance instead of a 500", async ({ page }) => {
    for (const token of ["invalid-token-probe", "00000000-0000-0000-0000-000000000000"]) {
      const response = await page.goto(`/invite/${token}`);
      expect(response?.status()).toBe(404);

      await expect(
        page.getByRole("heading", { level: 1, name: "Invite invalid or expired" }),
      ).toBeVisible();
      await expect(
        page.getByText("This invite link is invalid, has expired, or was already used."),
      ).toBeVisible();
      await expect(page.getByRole("link", { name: "go to the home page" })).toHaveAttribute(
        "href",
        "/",
      );
      await expect(page.getByText("Something went wrong")).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Accept Invite" })).toHaveCount(0);
    }
  });
});
