import { expect, test } from "@playwright/test";

import { waitForHydration } from "./helpers/hydration.js";
import { trackPageHealth } from "./helpers/page-health.js";
import { acquireSharedStateLock } from "./helpers/shared-state-lock.js";

const CAPTIONS = "WEBVTT\n\n00:00:00.000 --> 00:00:02.000\nHello from E2E captions.\n";

test.describe("Video captions", () => {
  test.use({ storageState: "auth/stakeholder.json" });

  test("uploads, serves, updates, and removes WebVTT captions on a draft", async ({ page }, testInfo) => {
    const release = await acquireSharedStateLock("maya-manage-content", testInfo.title);
    const health = trackPageHealth(page);
    let createdContentId: string | null = null;

    try {
      await page.goto("/creators/maya-chen/manage/content", { waitUntil: "networkidle" });
      await waitForHydration(page);
      await page.getByRole("button", { name: "Create New" }).click();
      const createResponsePromise = page.waitForResponse((response) =>
        response.request().method() === "POST" && new URL(response.url()).pathname === "/api/content");
      await page.getByRole("menuitem", { name: "Video" }).click();
      const createResponse = await createResponsePromise;
      expect(createResponse.ok()).toBe(true);
      const created = await createResponse.json() as { readonly id?: string };
      createdContentId = created.id ?? null;
      expect(createdContentId).not.toBeNull();

      await expect(page).toHaveURL(/\/creators\/maya-chen\/manage\/content\/untitled-video/u);
      await waitForHydration(page);
      await expect(page.getByRole("heading", { name: "Captions" })).toBeVisible();
      await expect(page.getByText("No captions uploaded.")).toBeVisible();

      const presignResponsePromise = page.waitForResponse((response) =>
        response.request().method() === "POST"
        && new URL(response.url()).pathname === "/api/uploads/presign");
      await page.getByLabel("Upload captions file").setInputFiles({
        name: "e2e-captions.vtt",
        mimeType: "text/vtt",
        buffer: Buffer.from(CAPTIONS, "utf8"),
      });
      const presignResponse = await presignResponsePromise;
      let usedLocalFallback = false;
      if (presignResponse.status() === 503) {
        const body = await presignResponse.json() as { readonly error?: { readonly code?: string } };
        expect(body.error?.code).toBe("S3_NOT_CONFIGURED");
        usedLocalFallback = true;
      } else {
        expect(presignResponse.ok()).toBe(true);
      }
      await expect(page.getByText("WebVTT captions attached.")).toBeVisible();
      await expect(page.getByRole("button", { name: "Replace Captions" })).toBeVisible();

      const captionsResponse = await page.request.get(`/api/content/${createdContentId}/captions`);
      expect(captionsResponse.status()).toBe(200);
      expect(captionsResponse.headers()["content-type"]).toContain("text/vtt");
      const captionBody = await captionsResponse.text();
      expect(captionBody).toContain("WEBVTT");
      expect(captionBody).toContain("Hello from E2E captions.");

      const language = page.getByLabel("Caption language");
      await language.selectOption("es");
      const saveResponsePromise = page.waitForResponse((response) =>
        response.request().method() === "PATCH"
        && new URL(response.url()).pathname === `/api/content/${createdContentId}`);
      await page.getByRole("button", { name: "Save", exact: true }).click();
      const saveResponse = await saveResponsePromise;
      expect(saveResponse.ok()).toBe(true);

      await page.reload({ waitUntil: "networkidle" });
      await waitForHydration(page);
      await expect(page.getByLabel("Caption language")).toHaveValue("es");
      await expect(page.getByText("WebVTT captions attached.")).toBeVisible();

      page.once("dialog", (dialog) => {
        void dialog.accept();
      });
      const removeResponsePromise = page.waitForResponse((response) =>
        response.request().method() === "PATCH"
        && new URL(response.url()).pathname === `/api/content/${createdContentId}`);
      await page.getByRole("button", { name: "Remove Captions" }).click();
      const removeResponse = await removeResponsePromise;
      expect(removeResponse.ok()).toBe(true);
      await expect(page.getByText("No captions uploaded.")).toBeVisible();
      await expect(page.getByRole("button", { name: "Upload Captions (.vtt)" })).toBeVisible();

      const removedCaptionsResponse = await page.request.get(`/api/content/${createdContentId}/captions`);
      expect(removedCaptionsResponse.status()).toBe(404);
      // Without S3/Garage (CI runs test-e2e on STORAGE_TYPE=local), UploadContext probes
      // POST /api/uploads/presign once, observes 503 S3_NOT_CONFIGURED, and falls back to
      // POST /api/content/:id/captions. Every other API error still fails.
      if (usedLocalFallback) {
        expect(
          health.failedApiRequests.filter(
            (failure) => failure.method === "POST" && failure.path === "/api/uploads/presign",
          ),
        ).toHaveLength(1);
      }
      health.assertClean(
        usedLocalFallback
          ? {
              allowApiFailure: (failure) =>
                failure.status === 503
                && failure.method === "POST"
                && failure.path === "/api/uploads/presign",
            }
          : undefined,
      );
    } finally {
      try {
        if (createdContentId !== null) {
          const cleanupResponse = await page.request.delete(`/api/content/${createdContentId}`);
          if (!cleanupResponse.ok()) {
            throw new Error(`Caption draft cleanup failed with ${cleanupResponse.status()}`);
          }
        }
      } finally {
        await release();
      }
    }
  });
});
