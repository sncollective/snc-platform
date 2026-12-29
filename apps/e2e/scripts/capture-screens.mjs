#!/usr/bin/env node
// ── Public screen capture harness ──────────────────────────────────────────────
// Captures the public routes of the dev web app for vision-capable review.
// Usage (from apps/e2e, where playwright is installed):
//   node scripts/capture-screens.mjs [--out /tmp/screens] [--base http://localhost:3001]
//   [--routes /,/feed,...] [--modes dark,light] [--widths 1280,390]
//   [--storage-state auth/stakeholder.json] [--states]
// Output: <out>/<route-slug>-<mode>-<width>.png + <out>/manifest.json
//
// The ROUTES default below is the public-surface inventory for screen audits
// (.agents/skills/screen-audit/SKILL.md). Update it here when routes change.

import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const hasFlag = (name) => args.includes(`--${name}`);

const BASE = flag("base", "http://localhost:3001");
const OUT = flag("out", "/tmp/screens");
const ROUTES = flag("routes",
  [
    "/", "/feed", "/live", "/studio", "/creators", "/creators/maya-chen",
    "/creators/animalfuture/press", "/merch", "/pricing", "/governance/calendar",
    "/login", "/register", "/about", "/privacy", "/terms", "/accessibility", "/dmca",
  ].join(",")).split(",");
const MODES = flag("modes", "dark,light").split(",");
const WIDTHS = flag("widths", "1280,390").split(",").map(Number);
const STORAGE_STATE = flag("storage-state", null);
const CAPTURE_STATES = hasFlag("states");

const slug = (route) => route === "/" ? "home" : route.replaceAll("/", "-").replace(/^-|-$/g, "");

mkdirSync(OUT, { recursive: true });
const manifest = { base: BASE, storageState: STORAGE_STATE, states: CAPTURE_STATES, captured: [], failed: [] };

const browser = await chromium.launch();
for (const mode of MODES) {
  for (const width of WIDTHS) {
    const height = width < 700 ? 1400 : 900;
    const ctx = await browser.newContext({
      viewport: { width, height },
      colorScheme: mode,
      deviceScaleFactor: 1,
      ...(STORAGE_STATE ? { storageState: STORAGE_STATE } : {}),
    });
    const page = await ctx.newPage();
    for (const route of ROUTES) {
      const name = `${slug(route)}-${mode}-${width}`;
      try {
        // "load" (not "networkidle"): /live holds persistent connections.
        const response = await page.goto(`${BASE}${route}`, { waitUntil: "load", timeout: 45000 });
        await page.waitForTimeout(3000);
        // Auth redirects and 5xx render the LOGIN page, not the target — flag instead of
        // recording a false capture (audit finding 2026-08-15: governance-calendar
        // captured as login four times before this check existed).
        const finalPath = new URL(page.url()).pathname;
        if (finalPath !== route && finalPath.startsWith("/login")) {
          manifest.failed.push({ name, error: `redirected to ${finalPath} (auth-gated)` });
          console.log(`REDIRECT ${name} -> ${finalPath}`);
          continue;
        }
        if (response && response.status() >= 400) {
          manifest.failed.push({ name, error: `HTTP ${response.status()}` });
          console.log(`HTTP-ERR ${name} ${response.status()}`);
          continue;
        }
        await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
        manifest.captured.push(name);
        console.log(`ok ${name}`);

        if (CAPTURE_STATES && (route === "/login" || route === "/register")) {
          // Focus-visible capture via keyboard navigation to first form input
          const firstInput = page.locator("form input").first();
          if (await firstInput.isVisible()) {
            await page.keyboard.press("Tab");
            await firstInput.focus();
            await page.keyboard.press("Shift+Tab");
            await page.keyboard.press("Tab");
            const focusName = `${slug(route)}-focused-${mode}-${width}`;
            await page.screenshot({ path: `${OUT}/${focusName}.png`, fullPage: true });
            manifest.captured.push(focusName);
            console.log(`ok ${focusName}`);
          }
          // Invalid-submit capture by submitting empty form
          const submitBtn = page.locator('form button[type="submit"]').first();
          if (await submitBtn.isVisible()) {
            await submitBtn.click();
            await page.waitForTimeout(300);
            const invalidName = `${slug(route)}-invalid-${mode}-${width}`;
            await page.screenshot({ path: `${OUT}/${invalidName}.png`, fullPage: true });
            manifest.captured.push(invalidName);
            console.log(`ok ${invalidName}`);
          }
        }
      } catch (e) {
        manifest.failed.push({ name, error: String(e).slice(0, 120) });
        console.log(`FAIL ${name}`);
      }
    }
    await ctx.close();
  }
}
await browser.close();
writeFileSync(`${OUT}/manifest.json`, JSON.stringify(manifest, null, 2));
console.log(`\n${manifest.captured.length} captured, ${manifest.failed.length} failed -> ${OUT}`);
