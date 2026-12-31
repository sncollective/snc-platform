import { test, expect } from "@playwright/test";

import { waitForHydration } from "../helpers/hydration.js";

const ROUTES = ["/", "/live", "/creators"];

test.describe("no horizontal scroll at mobile viewport", () => {
  test.use({ viewport: { width: 320, height: 568 } });

  for (const route of ROUTES) {
    test(`${route} has no horizontal overflow`, async ({ page }) => {
      await page.goto(route);
      const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      const clientWidth = await page.evaluate(() => document.documentElement.clientWidth);
      expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
    });
  }
});

const SHORT_MOBILE_ROUTES = ["/studio", "/unsubscribe", "/join/animalfuture"];

test.describe("mobile footer clears fixed bottom tab bar", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  for (const route of SHORT_MOBILE_ROUTES) {
    test(`${route} footer content clears the bottom tab bar on initial viewport load`, async ({
      page,
    }) => {
      await page.goto(route, { waitUntil: "networkidle" });

      // Measure at initial scroll (scrollY === 0) so the oracle catches initial-viewport
      // overlap rather than passing trivially via footer padding-bottom at max scroll.
      expect(await page.evaluate(() => window.scrollY)).toBe(0);

      const tabBar = page.locator("nav:has(button[aria-label='More navigation'])");
      await expect(tabBar).toBeVisible();
      const tabBarBox = await tabBar.boundingBox();
      expect(tabBarBox).not.toBeNull();

      // The footer's tagline line, the first footer text a fixed tab bar would cover.
      const tagline = page.locator("footer").getByText("S/NC - Signal to Noise Collective", {
        exact: true,
      });
      await expect(tagline).toBeVisible();
      const taglineBox = await tagline.boundingBox();
      expect(taglineBox).not.toBeNull();
      expect(taglineBox!.y + taglineBox!.height).toBeLessThanOrEqual(tabBarBox!.y);

      const copyright = page.locator("footer").getByText(/©/);
      await expect(copyright).toBeVisible();
      const copyrightBox = await copyright.boundingBox();
      expect(copyrightBox).not.toBeNull();
      expect(copyrightBox!.y + copyrightBox!.height).toBeLessThanOrEqual(tabBarBox!.y);
    });
  }
});

const CALENDAR_MOBILE_VIEWPORTS = [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
] as const;

const THEME_MODES = ["light", "dark"] as const;

function relativeLuminance(red: number, green: number, blue: number): number {
  const [r, g, b] = [red, green, blue].map((channel) => {
    const normalized = channel / 255;
    return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function parseRgb(colorValue: string): readonly [number, number, number] {
  const match = colorValue.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
  if (!match) {
    throw new Error(`Expected rgb()/rgba() computed color, received: ${colorValue}`);
  }
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function contrastRatio(fg: readonly [number, number, number], bg: readonly [number, number, number]): number {
  const l1 = relativeLuminance(fg[0], fg[1], fg[2]);
  const l2 = relativeLuminance(bg[0], bg[1], bg[2]);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

test.describe("governance calendar mobile layout and view toggle contrast", () => {
  test.use({ storageState: "auth/stakeholder.json" });

  for (const viewport of CALENDAR_MOBILE_VIEWPORTS) {
    for (const mode of THEME_MODES) {
      test(`/governance/calendar has zero horizontal overflow at ${viewport.width}x${viewport.height} (${mode}) in Month and Timeline views`, async ({
        page,
      }) => {
        await page.setViewportSize(viewport);
        await page.emulateMedia({ colorScheme: mode });
        await page.goto("/governance/calendar", { waitUntil: "networkidle" });
        await waitForHydration(page);
        await page.evaluate((theme) => {
          document.documentElement.setAttribute("data-theme", theme);
        }, mode);

        const assertNoOverflow = async () => {
          const metrics = await page.evaluate(() => ({
            scrollWidth: document.documentElement.scrollWidth,
            clientWidth: document.documentElement.clientWidth,
          }));
          expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth);
          return metrics.clientWidth;
        };

        // Month view checks
        const clientWidth = await assertNoOverflow();

        // ContextShell mobile chip bar stays aligned in-bounds
        const chipBar = page.getByRole("navigation", { name: /mobile navigation/i });
        await expect(chipBar).toBeVisible();
        const chipBarBox = await chipBar.boundingBox();
        expect(chipBarBox).not.toBeNull();
        expect(chipBarBox!.x).toBeGreaterThanOrEqual(0);
        expect(chipBarBox!.x + chipBarBox!.width).toBeLessThanOrEqual(clientWidth + 1);

        const prevButton = page.getByRole("button", { name: "Previous" });
        const nextButton = page.getByRole("button", { name: "Next" });
        const newEventButton = page.getByRole("button", { name: "New Event" });
        await expect(prevButton).toBeVisible();
        await expect(nextButton).toBeVisible();
        await expect(newEventButton).toBeVisible();

        for (const control of [prevButton, nextButton, newEventButton]) {
          const box = await control.boundingBox();
          expect(box).not.toBeNull();
          expect(box!.x).toBeGreaterThanOrEqual(0);
          expect(box!.x + box!.width).toBeLessThanOrEqual(clientWidth + 1);
        }

        // Filter selects stay within viewport bounds
        for (const label of ["Filter by event type", "Filter by creator", "Filter by project"]) {
          const select = page.getByLabel(label);
          await expect(select).toBeVisible();
          const box = await select.boundingBox();
          expect(box).not.toBeNull();
          expect(box!.x).toBeGreaterThanOrEqual(0);
          expect(box!.x + box!.width).toBeLessThanOrEqual(clientWidth + 1);
        }

        // Switch to Timeline view and re-verify zero horizontal overflow
        const timelineButton = page.getByRole("button", { name: "Timeline" });
        await timelineButton.click();
        await expect(timelineButton).toHaveAttribute("aria-pressed", "true");
        await assertNoOverflow();
      });
    }
  }

  for (const mode of THEME_MODES) {
    test(`/governance/calendar active Month and Timeline toggle buttons preserve >= 4.5:1 hover contrast (${mode})`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.emulateMedia({ colorScheme: mode });
      await page.goto("/governance/calendar", { waitUntil: "networkidle" });
      await waitForHydration(page);
      await page.evaluate((theme) => {
        document.documentElement.setAttribute("data-theme", theme);
      }, mode);

      const assertActiveHoverContrast = async (buttonName: "Month" | "Timeline") => {
        const button = page.getByRole("button", { name: buttonName, exact: true });
        await expect(button).toHaveAttribute("aria-pressed", "true");
        await button.hover();

        const colors = await button.evaluate(async (el) => {
          await Promise.all(el.getAnimations().map((animation) => animation.finished));
          const style = window.getComputedStyle(el);
          return { color: style.color, backgroundColor: style.backgroundColor };
        });

        const ratio = contrastRatio(parseRgb(colors.color), parseRgb(colors.backgroundColor));
        expect(
          ratio,
          `${buttonName} active hover contrast (${mode}): ${colors.color} on ${colors.backgroundColor}`,
        ).toBeGreaterThanOrEqual(4.5);
      };

      await assertActiveHoverContrast("Month");

      await page.getByRole("button", { name: "Timeline", exact: true }).click();
      await assertActiveHoverContrast("Timeline");
    });
  }
});
