import { test, expect } from "@playwright/test";

import { contextNav } from "./helpers/nav.js";
import { PLAYOUT_SPECS_SKIPPED, PLAYOUT_SKIP_REASON } from "./helpers/playout-stack.js";

test.describe("Admin panel", () => {
  test.use({ storageState: "auth/admin.json" });

  test("loads user list and displays role badges", async ({ page }) => {
    await page.goto("/admin");

    // Page heading
    await expect(
      page.getByRole("heading", { name: /admin/i }),
    ).toBeVisible();

    // Wait for the initial user page to finish loading before paginating.
    await expect(page.getByText("Loading users...")).toBeHidden({ timeout: 10_000 });
    await expect(
      page.getByRole("combobox", { name: "Select role to add" }).first(),
    ).toBeVisible({ timeout: 10_000 });

    // User list loads with seeded users (paginate via "Load more" when earlier
    // dev/e2e users push seeded accounts past the first page of 20).
    for (let pageIndex = 0; pageIndex < 10; pageIndex++) {
      const patVisible = await page.getByText("Pat Morgan").isVisible().catch(() => false);
      const mayaVisible = await page.getByText("Maya Chen").isVisible().catch(() => false);
      if (patVisible && mayaVisible) break;
      const loadMore = page.getByRole("button", { name: "Load more" });
      if (!(await loadMore.isVisible().catch(() => false))) break;
      const beforeCount = await page.getByRole("combobox", { name: "Select role to add" }).count();
      await loadMore.click();
      await expect(async () => {
        const afterCount = await page.getByRole("combobox", { name: "Select role to add" }).count();
        const stillHasMore = await loadMore.isVisible().catch(() => false);
        expect(afterCount > beforeCount || !stillHasMore).toBe(true);
      }).toPass({ timeout: 10_000 });
    }

    await expect(page.getByText("Pat Morgan")).toBeVisible();
    await expect(page.getByText("Maya Chen")).toBeVisible();
  });

  test("admin sidebar shows streaming management tabs", async ({ page }, testInfo) => {
    await page.goto("/admin");
    // Context nav (sidebar on desktop, chipBar on mobile) should show Playout
    // and Simulcast tabs (streaming is enabled).
    const sidebar = contextNav(page, testInfo, "Admin");
    await expect(sidebar.getByRole("link", { name: "Playout" })).toBeVisible();
    await expect(
      sidebar.getByRole("link", { name: "Simulcast" }),
    ).toBeVisible();
  });

  test("playout admin page loads", async ({ page }) => {
    test.skip(PLAYOUT_SPECS_SKIPPED, PLAYOUT_SKIP_REASON);
    await page.goto("/admin/playout");
    // Should show the playout management heading and "Now Playing" section.
    // "Now Playing" renders once a channel is selected (channels are seeded).
    // The 0.2.1 restructure replaced the single "Playlist" heading with the
    // "Queue" + "Content Pool" sections.
    await expect(
      page.getByRole("heading", { level: 1, name: "Playout" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Now Playing" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Queue" }),
    ).toBeVisible();
  });

  test("simulcast admin page loads", async ({ page }) => {
    await page.goto("/admin/simulcast");
    // Should show the simulcast heading and subtitle about RTMP destinations
    await expect(
      page.getByRole("heading", { level: 1, name: "Simulcast" }),
    ).toBeVisible();
    await expect(
      page.getByText("Manage external RTMP destinations"),
    ).toBeVisible();
  });
});
