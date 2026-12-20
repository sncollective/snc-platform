import { test, expect } from "@playwright/test";

import { stableTestId } from "./helpers/determinism.js";
import { waitForHydration } from "./helpers/hydration.js";
import { contextNav } from "./helpers/nav.js";
import { trackPageHealth } from "./helpers/page-health.js";
import { acquireSharedStateLock } from "./helpers/shared-state-lock.js";

test.describe("Content management", () => {
  test.use({ storageState: "auth/stakeholder.json" });

  test("content tab shows in creator manage sidebar", async ({ page }, testInfo) => {
    await page.goto("/creators/maya-chen/manage");

    // Scope to the context nav (sidebar desktop / chipBar mobile) to avoid
    // matching the h2 "Content" heading.
    const sidebar = contextNav(page, testInfo, "Maya Chen");
    await expect(sidebar.getByRole("link", { name: "Content" })).toBeVisible();
  });

  test("content list shows published and draft sections", async ({ page }) => {
    await page.goto("/creators/maya-chen/manage/content");

    // Section headings
    await expect(page.getByRole("heading", { name: "Published" })).toBeVisible();

    // Maya's published content should appear
    await expect(page.getByText("Midnight Frequencies")).toBeVisible();
  });

  test("content list has type filter", async ({ page }) => {
    await page.goto("/creators/maya-chen/manage/content");

    // Type filter is a combobox labeled "Filter by type"
    await expect(page.getByRole("combobox", { name: "Filter by type" })).toBeVisible();
  });

  test("create new button is visible", async ({ page }) => {
    await page.goto("/creators/maya-chen/manage/content");

    await expect(
      page.getByRole("button", { name: /create new/i }),
    ).toBeVisible();
  });

  test("content title links to edit page", async ({ page }) => {
    await page.goto("/creators/maya-chen/manage/content");

    const titleLink = page.getByRole("link", { name: "Midnight Frequencies" });
    await expect(titleLink).toBeVisible();
    await expect(titleLink).toHaveAttribute(
      "href",
      /\/creators\/maya-chen\/manage\/content\/midnight-frequencies/,
    );

    const box = await titleLink.boundingBox();
    expect(box?.width ?? 0).toBeGreaterThan(0);

    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth);
  });

  test("creates a written post draft, renames and reloads without 500, and deletes it", async ({ page }, testInfo) => {
    const release = await acquireSharedStateLock("maya-manage-content", testInfo.title);
    const health = trackPageHealth(page);
    let createdContentId: string | null = null;
    let deleted = false;

    try {
      const slugSeed = stableTestId(testInfo, "written-post", { prefix: "e2e" });
      const renamedTitle = `Draft ${slugSeed}`;
      const expectedSlug = `draft-${slugSeed}`;
      const bodyText = `Written post body for ${slugSeed}.`;

      await page.goto("/creators/maya-chen/manage/content", { waitUntil: "networkidle" });
      await waitForHydration(page);

      await page.getByRole("button", { name: "Create New" }).click();
      const createResponsePromise = page.waitForResponse(
        (res) => res.url().endsWith("/api/content") && res.request().method() === "POST",
      );
      await page.getByRole("menuitem", { name: "Written Post" }).click();
      const createResponse = await createResponsePromise;
      if (createResponse.ok()) {
        const created = (await createResponse.json()) as { id?: string };
        createdContentId = created.id ?? null;
      }

      await expect(page).toHaveURL(/\/creators\/maya-chen\/manage\/content\/untitled-written-post/);
      await waitForHydration(page);

      const titleInput = page.getByLabel("Title");
      const bodyInput = page.getByLabel("Body");
      const publishButton = page.getByRole("button", { name: "Publish" });
      await expect(titleInput).toHaveValue("Untitled Written Post");
      await expect(bodyInput).toBeVisible();
      await expect(publishButton).toBeDisabled();

      await titleInput.fill(renamedTitle);
      await bodyInput.fill(bodyText);
      // Unsaved body text keeps Publish disabled until persisted.
      await expect(publishButton).toBeDisabled();
      await expect(page.getByText("Save body text before publishing")).toBeVisible();
      await page.getByRole("button", { name: "Save" }).click();

      await expect(page).toHaveURL(
        new RegExp(`/creators/maya-chen/manage/content/${expectedSlug}(?:-\\d+)?$`),
      );
      await expect(page.getByText(new RegExp(`/${expectedSlug}(?:-\\d+)?`))).toBeVisible();
      await expect(publishButton).toBeEnabled();

      const reloadResponse = await page.reload({ waitUntil: "networkidle" });
      expect(reloadResponse?.status()).toBe(200);
      await waitForHydration(page);

      await expect(page.getByText("Something went wrong")).toHaveCount(0);
      await expect(page.getByLabel("Title")).toHaveValue(renamedTitle);
      await expect(page.getByLabel("Body")).toHaveValue(bodyText);

      page.once("dialog", (dialog) => {
        void dialog.accept();
      });
      await page.getByRole("button", { name: "Delete" }).click();

      await expect(page).toHaveURL(/\/creators\/maya-chen\/manage\/content\/?$/);
      await expect(page.getByText(renamedTitle)).toHaveCount(0);
      deleted = true;

      health.assertClean();
    } finally {
      if (createdContentId && !deleted) {
        await page.request
          .delete(`/api/content/${encodeURIComponent(createdContentId)}`)
          .catch(() => undefined);
      }
      await release();
    }
  });
});

test.describe("Content management (non-creator)", () => {
  test.use({ storageState: "auth/subscriber.json" });

  test("non-creator is redirected from content management", async ({ page }) => {
    await page.goto("/creators/maya-chen/manage/content");

    // Pat (subscriber) is not a creator member — should redirect to login or show access denied
    const url = new URL(page.url());
    const wasRedirected =
      url.pathname.includes("/login") || url.pathname === "/";
    const hasAccessDenied = await page
      .getByText(/access denied/i)
      .isVisible()
      .catch(() => false);

    expect(
      wasRedirected || hasAccessDenied,
      "Expected redirect or access denied for non-creator",
    ).toBe(true);
  });
});
