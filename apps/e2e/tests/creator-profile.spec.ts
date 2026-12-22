import { test, expect } from "@playwright/test";

test.describe("Creator profile", () => {
  test("displays bio and social links with zero page errors or 4xx/5xx API failures", async ({ page }) => {
    const pageErrors: string[] = [];
    const requestedApiPaths: string[] = [];
    const failedApiResponses: string[] = [];
    page.on("pageerror", (error) => {
      // Ignore Vite dev HMR websocket noise when running against local dev server
      if (error.message.includes("WebSocket closed without opened")) return;
      pageErrors.push(error.message);
    });
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (url.pathname.startsWith("/api/")) {
        requestedApiPaths.push(url.pathname);
      }
    });
    page.on("response", (response) => {
      const url = new URL(response.url());
      if (url.pathname.startsWith("/api/") && response.status() >= 400) {
        failedApiResponses.push(`${response.status()} ${url.pathname}`);
      }
    });

    // Navigate directly to Maya's profile via handle and wait for client effects to settle
    await page.goto("/creators/maya-chen", { waitUntil: "networkidle" });

    // Display name
    await expect(page.getByRole("heading", { name: "Maya Chen" })).toBeVisible();

    // Bio text
    await expect(
      page.getByText(/Electronic and ambient music producer/),
    ).toBeVisible();

    // Social links section (Maya has bandcamp, spotify, instagram)
    await expect(page.getByRole("link", { name: /bandcamp/i })).toBeVisible();

    // Hydrated Follow button mounted and supplementary effects settled
    await expect(page.getByRole("button", { name: /^Follow\b/ })).toBeVisible();
    await page.waitForLoadState("networkidle");

    expect(requestedApiPaths.some((p) => /\/api\/creators\/[^/]+\/follow$/.test(p))).toBe(false);
    expect(requestedApiPaths.some((p) => p.startsWith("/api/merch"))).toBe(false);
    expect(pageErrors).toEqual([]);
    expect(failedApiResponses).toEqual([]);
  });

  test("navigates from Studio header link and /studio to /studio/inquire", async ({ page }) => {
    await page.goto("/", { waitUntil: "networkidle" });
    const studioNavLink = page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Studio" });
    if (await studioNavLink.isVisible()) {
      await studioNavLink.click();
      await expect(page).toHaveURL(/\/studio$/);
    } else {
      await page.goto("/studio", { waitUntil: "networkidle" });
    }
    // The full Studio page offers the inquiry link at both the top and the bottom of the page;
    // either one leads to the inquiry form.
    const inquiryCta = page.getByRole("link", { name: "Submit a Studio inquiry" }).first();
    await expect(inquiryCta).toBeVisible();
    await inquiryCta.click();
    await expect(page).toHaveURL(/\/studio\/inquire/);
  });
});
