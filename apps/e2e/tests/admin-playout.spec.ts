import { test, expect } from "@playwright/test";
import type { Locator, Page, TestInfo } from "@playwright/test";

import {
  installFixedClock,
  seededSuffix,
  stableTestId,
} from "./helpers/determinism.js";
import { waitForHydration } from "./helpers/hydration.js";
import { isMobile } from "./helpers/nav.js";
import { trackPageHealth } from "./helpers/page-health.js";
import { PLAYOUT_SPECS_SKIPPED } from "./helpers/playout-stack.js";
import { acquireSharedStateLock } from "./helpers/shared-state-lock.js";
import {
  resetAdminPlayoutPool,
  seedAdminPlayoutPool,
} from "./helpers/test-control.js";
import type { AdminPlayoutPoolState } from "./helpers/test-control.js";

/**
 * Admin Playout surface (`/admin/playout`) — Content Pool count vs list consistency.
 *
 * Seeds a deterministic played pool row (`last_played_at IS NOT NULL`) onto an active
 * platform playout channel via the e2e test-control setup surface, verifies the seeded
 * channel unconditionally renders `Content Pool (N items)` with `N > 0`, displays the
 * seeded played track row (with its non-null relative played timestamp) without
 * contradicting itself with "No content in pool", and surfaces that same track in the
 * "+ Add to Queue" picker. Requires only Postgres + API + web (no Liquidsoap/SRS).
 */

const SEEDED_LAST_PLAYED_ISO = "2026-01-15T11:30:00.000Z";
const SEEDED_CREATED_ISO = "2026-01-15T10:00:00.000Z";

const adminPlayoutFixture = (testInfo: TestInfo) => {
  const suffix = seededSuffix(
    [testInfo.project.name, ...testInfo.titlePath, "played-pool-track"],
    6,
  );
  return {
    fixtureId: stableTestId(testInfo, "played-track", {
      prefix: "admin-playout",
      maxLength: 80,
    }),
    title: `Played Archive Track ${suffix}`,
  };
};

function contentPool(page: Page, testInfo: TestInfo): Locator {
  return page.getByRole(isMobile(testInfo) ? "list" : "table", {
    name: "Content pool",
  });
}

async function openPicker(
  panel: Locator,
  buttonName: string,
  fieldLabel: string,
): Promise<Locator> {
  const field = panel.getByLabel(fieldLabel);
  await expect(async () => {
    await panel.getByRole("button", { name: buttonName }).click();
    await expect(field).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 10_000 });
  return field;
}

test.describe("Admin playout surface", () => {
  test.use({ storageState: "auth/admin.json" });

  let releaseLock: (() => Promise<void>) | null = null;
  let seeded: AdminPlayoutPoolState | null = null;

  test.beforeEach(async ({ request }, testInfo) => {
    testInfo.setTimeout(120_000);
    releaseLock = await acquireSharedStateLock(
      "admin-playout-pool",
      `admin-playout:${testInfo.project.name}:${testInfo.title}`,
    );
    const fixture = adminPlayoutFixture(testInfo);
    seeded = await seedAdminPlayoutPool(request, {
      ...fixture,
      lastPlayedAtIso: SEEDED_LAST_PLAYED_ISO,
      createdAtIso: SEEDED_CREATED_ISO,
      playCount: 2,
    });
  });

  test.afterEach(async ({ request }, testInfo) => {
    try {
      await resetAdminPlayoutPool(request, {
        fixtureId: adminPlayoutFixture(testInfo).fixtureId,
      });
    } finally {
      seeded = null;
      if (releaseLock) {
        await releaseLock();
        releaseLock = null;
      }
    }
  });

  test("Content Pool header count matches rendered played pool rows and queue picker", async ({
    page,
  }, testInfo) => {
    if (!seeded) throw new Error("Admin playout fixture was not seeded");

    const health = trackPageHealth(page);

    await installFixedClock(page);
    await page.goto("/admin/playout");
    await waitForHydration(page);

    await expect(
      page.getByRole("heading", { level: 1, name: "Playout" }),
    ).toBeVisible();

    const tablist = page.getByRole("tablist", { name: "Playout channels" });
    await expect(tablist).toBeVisible();

    const seededTab = tablist.getByRole("tab", {
      name: seeded.channelName,
      exact: true,
    });
    await expect(seededTab).toBeVisible();
    if ((await seededTab.getAttribute("aria-selected")) !== "true") {
      await seededTab.click();
    }
    await expect(seededTab).toHaveAttribute("aria-selected", "true");

    const panel = page.getByRole("tabpanel");
    const poolHeading = panel.getByRole("heading", {
      name: /^Content Pool \(\d+ items\)$/,
    });
    await expect(poolHeading).toBeVisible();
    await expect(panel.getByText("Loading…")).toHaveCount(0);
    await expect(panel.getByRole("alert")).toHaveCount(0);

    const headingText = (await poolHeading.textContent()) ?? "";
    const match = /Content Pool \((\d+) items\)/.exec(headingText);
    expect(match).not.toBeNull();
    const expectedCount = Number(match![1]);

    // Unconditionally assert a populated pool — never bypass via an empty-pool branch.
    expect(expectedCount).toBeGreaterThan(0);
    await expect(panel.getByText(/No content in pool/i)).toHaveCount(0);

    const pool = contentPool(page, testInfo);
    await expect(pool).toBeVisible();
    if (isMobile(testInfo)) {
      await expect(pool.getByRole("listitem")).toHaveCount(expectedCount);
    } else {
      // Desktop table includes 1 header row plus `expectedCount` body rows.
      await expect(pool.getByRole("row")).toHaveCount(expectedCount + 1);
    }

    // Assert the seeded played track renders with its non-null played timestamp.
    const seededRow = pool
      .getByRole(isMobile(testInfo) ? "listitem" : "row")
      .filter({ hasText: seeded.title });
    await expect(seededRow).toHaveCount(1);
    await expect(seededRow).toContainText("30m ago");
    await expect(seededRow).not.toContainText("Never");

    // Verify "+ Add to Queue" surfaces the same populated pool items including the seeded track.
    await openPicker(panel, "+ Add to Queue", "Filter pool items");
    const listbox = panel.getByRole("listbox", {
      name: "Content pool results",
    });
    await expect(listbox).toBeVisible();
    await expect(listbox.getByRole("option")).toHaveCount(expectedCount);
    await expect(
      listbox.getByRole("option").filter({ hasText: seeded.title }),
    ).toBeVisible();
    await expect(listbox.getByText(/No items in pool/i)).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(listbox).toBeHidden();

    // Without SRS (CI sets E2E_PLAYOUT=skip and leaves SRS_API_URL unset),
    // /api/streaming/status intentionally answers 503 STREAMING_NOT_CONFIGURED while
    // the route falls back to /api/playout/channels. Every other API error still fails.
    health.assertClean(
      PLAYOUT_SPECS_SKIPPED
        ? {
            allowApiFailure: (failure) =>
              failure.status === 503 &&
              failure.method === "GET" &&
              failure.path === "/api/streaming/status",
          }
        : undefined,
    );
  });
});
