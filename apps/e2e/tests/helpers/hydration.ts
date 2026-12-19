import type { Page } from "@playwright/test";

/**
 * Resolve once React has hydrated the document and attached its event handlers.
 *
 * A click or keystroke that lands before hydration falls through to the browser's default
 * action — a form submits natively and reloads, a controlled input is reset — which under
 * load turns an otherwise deterministic journey into a flake. Server-rendered markup looks
 * identical to the hydrated page, so the probe is React's own props marker on interactive
 * elements. Call after `page.goto` and before the first interaction that needs a handler.
 */
export async function waitForHydration(page: Page): Promise<void> {
  await page.waitForFunction(() =>
    Array.from(document.querySelectorAll("button, input, select, textarea, form")).some(
      (element) => Object.keys(element).some((key) => key.startsWith("__reactProps")),
    ),
  );
}
