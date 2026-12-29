import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import { waitForHydration } from "./hydration.js";

/** Verify the public DMCA process, its footer entry, and the Terms cross-link in either launch mode. */
export async function expectDmcaStandingPage(page: Page): Promise<void> {
  const response = await page.goto("/dmca", { waitUntil: "networkidle" });
  expect(response?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1, name: "Copyright & DMCA Policy" })).toBeVisible();
  for (const heading of [
    "Designated Copyright Agent",
    "Filing a Copyright Notice",
    "Submitting a Counter-Notification",
    "Repeat-Infringer Policy",
  ]) {
    await expect(page.getByRole("heading", { level: 2, name: heading })).toBeVisible();
  }
  await expect(page.getByText(/Notices and counter-notices may be sent to/u)).toBeVisible();
  await expect(page.getByText(/17 U\.S\.C\. §512/u).first()).toBeVisible();
  await expect(page.getByRole("contentinfo").getByRole("link", { name: "DMCA" })).toHaveAttribute("href", "/dmca");

  await page.goto("/terms", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { level: 1, name: "Terms of Service" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Copyright & DMCA Policy" })).toHaveAttribute("href", "/dmca");
}

/** Prove that Privacy removes a persisted theme override and announces the reset accessibly. */
export async function expectLocalPreferenceReset(page: Page): Promise<void> {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/privacy", { waitUntil: "networkidle" });
  await waitForHydration(page);
  await page.evaluate(() => {
    window.localStorage.setItem("snc.appearance.theme", "dark");
  });

  await page.getByRole("button", { name: "Reset local preferences" }).click();
  await expect.poll(() => page.evaluate(() => window.localStorage.getItem("snc.appearance.theme"))).toBeNull();
  await expect(page.locator("html")).toHaveAttribute("data-theme-preference", "system");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.getByRole("status")).toContainText(
    "Local preferences reset. Your theme now follows your system setting, and any Founder draft has been cleared.",
  );
}
