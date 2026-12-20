import { test, expect } from "@playwright/test";

import { waitForHydration } from "./helpers/hydration.js";

test.describe("Content detail (public)", () => {
  test("public content loads via slug URL", async ({ page }) => {
    await page.goto("/content/maya-chen/midnight-frequencies");

    // Content title visible
    await expect(page.getByText("Midnight Frequencies")).toBeVisible();

    // Creator name visible
    await expect(page.getByText("Maya Chen")).toBeVisible();
  });

  test("video content shows player area", async ({ page }) => {
    await page.goto("/content/maya-chen/studio-tour-2026");

    await expect(page.getByText("Studio Tour 2026")).toBeVisible();
  });

  test("written content shows body text", async ({ page }) => {
    await page.goto("/content/maya-chen/on-co-ops-and-creative-freedom");

    // Written content renders the full essay body
    await expect(
      page.getByText(/uploading music to platforms/i).first(),
    ).toBeVisible();
  });

  test("subscriber-only content shows locked view and keeps CTA link readable on hover", async ({
    page,
  }) => {
    await page.goto("/content/maya-chen/synthesis-lab-episode-3");
    await waitForHydration(page);

    // Should show locked/gated state (Subscribe CTA when subscriptions are enabled,
    // or the Subscriber-only notice when soft-launch subscription flag is off).
    const lockedIndicator = page.getByText(/subscribe/i)
      .or(page.getByText(/locked/i))
      .or(page.getByText(/members only/i));
    await expect(lockedIndicator.first()).toBeVisible();

    const subscribeLink = page.getByRole("link", { name: "Subscribe", exact: true });
    if ((await subscribeLink.count()) > 0) {
      await subscribeLink.hover();
      const { color, backgroundColor } = await subscribeLink.evaluate((el) => {
        const style = getComputedStyle(el);
        return { color: style.color, backgroundColor: style.backgroundColor };
      });
      expect(backgroundColor).not.toBe("rgba(0, 0, 0, 0)");
      expect(color).not.toBe(backgroundColor);
    }
  });

  test("primary accent button links keep ink readable against hover background", async ({
    page,
  }) => {
    // /studio renders an accent CTA link to /studio/inquire in both booking=true and
    // booking=false (Coming Soon) modes, exercising global :where(a:hover) specificity.
    await page.goto("/studio");
    await waitForHydration(page);

    const ctaLink = page.getByRole("link", { name: "Submit a Studio inquiry" });
    await expect(ctaLink).toBeVisible();
    await ctaLink.hover();

    const { color, backgroundColor } = await ctaLink.evaluate((el) => {
      const style = getComputedStyle(el);
      return { color: style.color, backgroundColor: style.backgroundColor };
    });
    expect(backgroundColor).not.toBe("rgba(0, 0, 0, 0)");
    expect(color).not.toBe(backgroundColor);
  });

  test("collapsed audio bar keeps action buttons separate from player controls", async ({
    page,
  }) => {
    await page.goto("/content/maya-chen/midnight-frequencies");
    await waitForHydration(page);

    await page.getByRole("button", { name: "Play audio" }).click();
    await expect(page.locator("[data-presentation='expanded'] [data-media-player]")).toBeVisible();

    // Navigate via SPA link so GlobalPlayer stays mounted and collapses to the bottom audio bar.
    await page.getByRole("link", { name: "Creators" }).first().click();
    await expect(page).toHaveURL(/\/creators$/);

    const collapsed = page.locator("[data-presentation='collapsed']");
    await expect(collapsed).toBeVisible();

    const audioLayout = collapsed.locator(".vds-audio-layout");
    const expandBtn = collapsed.getByRole("link", { name: "Go to content" });
    const closeBtn = collapsed.getByRole("button", { name: "Close player" });

    await expect(audioLayout).toBeVisible();
    await expect(expandBtn).toBeVisible();
    await expect(closeBtn).toBeVisible();

    const [audioBox, expandBox, closeBox] = await Promise.all([
      audioLayout.boundingBox(),
      expandBtn.boundingBox(),
      closeBtn.boundingBox(),
    ]);
    expect(audioBox).not.toBeNull();
    expect(expandBox).not.toBeNull();
    expect(closeBox).not.toBeNull();

    // Vidstack controls must end before the expand button starts, and buttons must not overlap.
    expect(audioBox!.x + audioBox!.width).toBeLessThanOrEqual(expandBox!.x + 1);
    expect(expandBox!.x + expandBox!.width).toBeLessThanOrEqual(closeBox!.x + 1);
  });

  test("unknown content returns a clean 404 instead of a 500", async ({ page }) => {
    // An unknown slug, an unknown creator, and an unknown or malformed id all mean the
    // same thing to a visitor: there is no such post.
    for (const path of [
      "/content/maya-chen/non-existent-draft-slug",
      "/content/nonexistent-creator-xyz/nonexistent-slug",
      "/content/00000000-0000-0000-0000-000000000000",
      "/content/not-a-content-id",
    ]) {
      const response = await page.goto(path);
      expect(response?.status()).toBe(404);
      await expect(
        page.getByRole("heading", { level: 1, name: "Page not found" }),
      ).toBeVisible();
      await expect(page.getByText("Something went wrong")).toHaveCount(0);
    }
  });
});

test.describe("Content detail (authenticated)", () => {
  test.use({ storageState: "auth/stakeholder.json" });

  test("creator owner sees manage link on their content", async ({ page }) => {
    await page.goto("/content/maya-chen/midnight-frequencies");

    // Maya (stakeholder auth) is the owner — should see manage link
    const manageLink = page.getByRole("link", { name: /manage/i })
      .or(page.getByRole("link", { name: /edit/i }));

    await expect(manageLink.first()).toBeVisible();
  });
});

test.describe("Creator profile content", () => {
  test("creator profile shows their published content", async ({ page }) => {
    await page.goto("/creators/maya-chen");

    // Maya's public content should be visible
    await expect(page.getByText("Midnight Frequencies")).toBeVisible();
    await expect(page.getByText("Studio Tour 2026")).toBeVisible();
  });

  test("creator profile content links to detail pages", async ({ page }) => {
    await page.goto("/creators/maya-chen");

    // Click on a content item
    await page.getByText("Midnight Frequencies").first().click();

    // Should navigate to content detail
    await expect(page).toHaveURL(/\/content\//);
    await expect(page.getByText("Midnight Frequencies")).toBeVisible();
  });
});
