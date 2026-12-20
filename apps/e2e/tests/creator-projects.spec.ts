import { test, expect } from "@playwright/test";

import { stableTestId } from "./helpers/determinism.js";
import { waitForHydration } from "./helpers/hydration.js";
import { trackPageHealth } from "./helpers/page-health.js";
import { acquireSharedStateLock } from "./helpers/shared-state-lock.js";

test.describe("Creator project management", () => {
  test.use({ storageState: "auth/stakeholder.json" });

  test("creates a project, opens its slug detail route, adds and completes a task, and deletes the project", async ({ page }, testInfo) => {
    const release = await acquireSharedStateLock("maya-manage-projects", testInfo.title);
    const health = trackPageHealth(page);
    let createdProjectId: string | null = null;
    let createdCreatorId: string | null = null;
    let createdEventId: string | null = null;
    let projectDeleted = false;

    try {
      const seed = stableTestId(testInfo, "project", { prefix: "e2e" });
      const projectName = `Project ${seed}`;
      const expectedSlug = `project-${seed}`;
      const projectDescription = `Timeline verification for ${seed}`;
      const taskTitle = `Task ${seed}`;

      await page.goto("/creators/maya-chen/manage/projects", { waitUntil: "networkidle" });
      await waitForHydration(page);

      await page.getByRole("button", { name: "New Project" }).click();
      await page.getByLabel("Name").fill(projectName);
      await page.getByLabel("Description").fill(projectDescription);
      const createProjectResponsePromise = page.waitForResponse(
        (res) => res.url().endsWith("/api/projects") && res.request().method() === "POST",
      );
      await page.getByRole("button", { name: "Create Project" }).click();
      const createProjectResponse = await createProjectResponsePromise;
      if (createProjectResponse.ok()) {
        const created = (await createProjectResponse.json()) as {
          project?: { id?: string; creatorId?: string | null };
        };
        createdProjectId = created.project?.id ?? null;
        createdCreatorId = created.project?.creatorId ?? null;
      }

      const projectLink = page.getByRole("link", { name: projectName });
      await expect(projectLink).toBeVisible();
      await projectLink.click();

      await expect(page).toHaveURL(
        new RegExp(`/creators/maya-chen/manage/projects/${expectedSlug}(?:-\\d+)?$`),
      );
      await expect(page.getByRole("heading", { level: 1, name: projectName })).toBeVisible();
      await expect(page.getByText(projectDescription)).toBeVisible();

      const reloadResponse = await page.reload({ waitUntil: "networkidle" });
      expect(reloadResponse?.status()).toBe(200);
      await waitForHydration(page);
      await expect(page.getByText("Something went wrong")).toHaveCount(0);
      await expect(page.getByRole("heading", { level: 1, name: projectName })).toBeVisible();

      await page.getByRole("button", { name: "Add Event" }).click();
      await page.getByLabel("Title").fill(taskTitle);
      const eventTypeSelect = page.getByLabel("Event Type");
      await expect(eventTypeSelect.locator('option[value="task"]')).toBeAttached();
      await eventTypeSelect.selectOption("task");

      await page.getByRole("combobox", { name: "Start date" }).click();
      const dateDialog = page.getByRole("dialog", { name: "Date picker" });
      await expect(dateDialog).toBeVisible();
      await dateDialog.getByRole("button", { name: /next month/i }).click();
      await dateDialog.getByRole("button", { name: /\b15th\b/ }).click();

      const createEventResponsePromise = page.waitForResponse(
        (res) => /\/api\/creators\/[^/]+\/events$/.test(res.url()) && res.request().method() === "POST",
      );
      await page.getByRole("button", { name: "Create Event" }).click();
      const createEventResponse = await createEventResponsePromise;
      if (createEventResponse.ok()) {
        const created = (await createEventResponse.json()) as { event?: { id?: string } };
        createdEventId = created.event?.id ?? null;
      }

      await expect(page.getByRole("heading", { level: 3, name: taskTitle })).toBeVisible();
      const completeCheckbox = page.getByRole("checkbox", { name: `Complete "${taskTitle}"` });
      await expect(completeCheckbox).toBeVisible();
      await completeCheckbox.click();
      await expect(
        page.getByRole("checkbox", { name: `Mark "${taskTitle}" incomplete` }),
      ).toBeChecked();

      await page.getByRole("button", { name: "Delete Project" }).click();
      await expect(page).toHaveURL(/\/creators\/maya-chen\/manage\/projects\/?$/);
      await expect(page.getByRole("link", { name: projectName })).toHaveCount(0);
      projectDeleted = true;

      health.assertClean();
    } finally {
      if (createdCreatorId && createdEventId) {
        await page.request
          .delete(
            `/api/creators/${encodeURIComponent(createdCreatorId)}/events/${encodeURIComponent(createdEventId)}`,
          )
          .catch(() => undefined);
      }
      if (createdProjectId && !projectDeleted) {
        await page.request
          .delete(`/api/projects/${encodeURIComponent(createdProjectId)}`)
          .catch(() => undefined);
      }
      await release();
    }
  });
});
