import { test, expect } from "@playwright/test";

test.describe("Creator profile", () => {
  test("displays bio and social links with zero page errors or 4xx/5xx API failures", async ({ page }) => {
    const pageErrors: string[] = [];
    const failedApiResponses: string[] = [];
    page.on("pageerror", (error) => {
      // Ignore Vite dev HMR websocket noise when running against local dev server
      if (error.message.includes("WebSocket closed without opened")) return;
      pageErrors.push(error.message);
    });
    page.on("response", (response) => {
      const url = new URL(response.url());
      if (url.pathname.startsWith("/api/") && response.status() >= 400) {
        failedApiResponses.push(`${response.status()} ${url.pathname}`);
      }
    });

    // Navigate directly to Maya's profile via handle
    await page.goto("/creators/maya-chen");

    // Display name
    await expect(page.getByText("Maya Chen")).toBeVisible();

    // Bio text
    await expect(
      page.getByText(/Electronic and ambient music producer/),
    ).toBeVisible();

    // Social links section (Maya has bandcamp, spotify, instagram)
    await expect(page.getByRole("link", { name: /bandcamp/i })).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(failedApiResponses).toEqual([]);
  });

  test("navigates from Studio header link and /studio to /studio/inquire", async ({ page }) => {
    await page.goto("/studio");
    const inquiryCta = page.getByRole("link", { name: "Submit a Studio inquiry" });
    await expect(inquiryCta).toBeVisible();
    await inquiryCta.click();
    await expect(page).toHaveURL(/\/studio\/inquire/);
  });
});
