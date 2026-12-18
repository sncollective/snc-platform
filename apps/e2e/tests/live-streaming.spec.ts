import { test, expect } from "@playwright/test";

import { isMobile } from "./helpers/nav.js";
import { PLAYOUT_SPECS_SKIPPED, PLAYOUT_SKIP_REASON } from "./helpers/playout-stack.js";

test.describe("Live streaming page", () => {
  test("live page loads and shows channel selector", async ({ page }) => {
    test.skip(PLAYOUT_SPECS_SKIPPED, PLAYOUT_SKIP_REASON);
    await page.goto("/live");
    await expect(page).toHaveURL(/\/live/);
    // Channel selector always present — playout channels are pre-seeded
    await expect(page.getByRole("combobox", { name: "Select channel" })).toBeVisible();
    // S/NC TV playout channel should be listed
    await expect(page.getByRole("option", { name: /S\/NC TV/ })).toBeAttached();
  });

  test("live page is accessible without authentication", async ({ page }) => {
    test.skip(PLAYOUT_SPECS_SKIPPED, PLAYOUT_SKIP_REASON);
    await page.goto("/live");
    await expect(page).toHaveURL(/\/live/);
    await expect(page.getByRole("combobox", { name: "Select channel" })).toBeVisible();
  });

  test("live page has correct page title", async ({ page }) => {
    await page.goto("/live");
    await expect(page).toHaveTitle(/Live/);
  });
});

test.describe("Live streaming page (authenticated)", () => {
  test.use({ storageState: "auth/stakeholder.json" });

  test("theater mode toggle is present", async ({ page }, testInfo) => {
    test.skip(PLAYOUT_SPECS_SKIPPED, PLAYOUT_SKIP_REASON);
    // Theater mode is a desktop-only control (CSS-hidden below 768px by
    // design — the mobile layout uses an Info/Chat tab switcher instead).
    test.skip(isMobile(testInfo), "Theater mode is desktop-only by design");
    await page.goto("/live");
    await expect(
      page.getByRole("button", { name: "Theater mode" }),
    ).toBeVisible();
  });

  test("chat surface reflects channel airing state", async ({ page, request }, testInfo) => {
    test.skip(PLAYOUT_SPECS_SKIPPED, PLAYOUT_SKIP_REASON);
    const statusRes = await request.get("/api/streaming/status");
    expect(statusRes.ok()).toBe(true);
    const statusBody = (await statusRes.json()) as {
      channels: Array<{ id: string; name: string; liveState: string }>;
      defaultChannelId: string | null;
    };
    const defaultChannel =
      statusBody.channels.find((ch) => ch.id === statusBody.defaultChannelId) ??
      statusBody.channels[0];
    expect(defaultChannel).toBeDefined();
    // The seeded playout stack must always have S/NC TV on air. Treat an
    // unexpected offline response as a playout failure, not a valid UI branch.
    expect(["scheduled-playout", "live-creator"]).toContain(
      defaultChannel?.liveState,
    );

    await page.goto("/live");

    if (defaultChannel?.liveState === "live-creator") {
      if (isMobile(testInfo)) {
        const chatTab = page.getByRole("tab", { name: "Chat" });
        await chatTab.click();
      }
      await expect(
        page.getByRole("textbox", { name: "Chat message" }),
      ).toBeVisible();
    } else {
      // Scheduled playout mounts the live player without opening live chat.
      await expect(page.locator("video")).toBeAttached({ timeout: 15_000 });
      await expect(
        page.getByText(new RegExp(`Chat opens when .* is live\\.`)),
      ).toBeVisible();
      await expect(
        page.getByRole("textbox", { name: "Chat message" }),
      ).toHaveCount(0);
    }
  });
});
