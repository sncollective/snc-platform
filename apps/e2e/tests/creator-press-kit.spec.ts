import { expect, test } from "@playwright/test";
import type { APIRequestContext, APIResponse } from "@playwright/test";

import { DEFAULT_PRESS_CONTENT } from "@snc/shared";
import type { DraftPressContent, PressContent } from "@snc/shared";

import { trackPageHealth } from "./helpers/page-health.js";
import { acquireSharedStateLock } from "./helpers/shared-state-lock.js";

const CREATOR_HANDLE = "sam-okafor";
const PRESS_CONFIG_PATH = `/api/creators/${CREATOR_HANDLE}/press-config`;

/** The creator's press documents as the editor stored them before the run. */
interface OriginalPressState {
  /** The draft the editor opens: the pending draft, or the live document when none is pending. */
  readonly draft: DraftPressContent;
  /** The delivered live content when the page was published; `null` while it was hidden. */
  readonly published: PressContent | null;
}

async function readJson<T>(response: APIResponse, action: string): Promise<T> {
  if (!response.ok()) {
    throw new Error(`${action} failed: ${response.status()} ${await response.text()}`);
  }
  return await response.json() as T;
}

/** Read the press state to restore, never failing on a page that is simply hidden. */
async function readOriginalState(request: APIRequestContext): Promise<OriginalPressState> {
  const draft = await readJson<DraftPressContent>(
    await request.get(PRESS_CONFIG_PATH),
    "Read original press draft",
  );
  const publishedResponse = await request.get(`/api/creators/${CREATOR_HANDLE}/press`);
  if (publishedResponse.status() === 404) return { draft, published: null };
  const payload = await readJson<{ content: PressContent }>(
    publishedResponse,
    "Read original published press config",
  );
  return { draft, published: payload.content };
}

/**
 * Put the live page and the editor draft back as they were. The live document is restored
 * through a draft-and-publish round trip, which is the only write path: a page that was
 * hidden is republished hidden, and a draft that differs from the live document is saved
 * again afterwards. An identical draft needs no rewrite — the editor already shows it.
 */
async function restoreOriginalState(
  request: APIRequestContext,
  original: OriginalPressState,
): Promise<void> {
  const live = original.published ?? { ...original.draft, enabled: false };
  await readJson(
    await request.patch(PRESS_CONFIG_PATH, { data: live }),
    "Stage original live press content",
  );
  let publishResponse = await request.post(`${PRESS_CONFIG_PATH}/publish`);
  if (publishResponse.status() === 400 && original.published === null) {
    // The original draft is incomplete and cannot be published. The page was hidden, so
    // hide it behind the default document instead of leaving the temporary kit live.
    await readJson(
      await request.patch(PRESS_CONFIG_PATH, { data: { ...DEFAULT_PRESS_CONTENT, enabled: false } }),
      "Stage default hidden press content",
    );
    publishResponse = await request.post(`${PRESS_CONFIG_PATH}/publish`);
  }
  const republished = await readJson<PressContent>(publishResponse, "Republish original press content");
  if (JSON.stringify(republished) !== JSON.stringify(original.draft)) {
    await readJson(
      await request.patch(PRESS_CONFIG_PATH, { data: original.draft }),
      "Restore original press draft",
    );
  }
}

test.describe("Creator press kit discovery", () => {
  test.use({ storageState: "auth/admin.json" });
  // The PDF export renders the live page in a headless browser inside the API process.
  test.setTimeout(120_000);

  let releaseLock: (() => Promise<void>) | undefined;
  let original: OriginalPressState | undefined;

  test.beforeAll(async ({ request }, testInfo) => {
    // The creator's press kit is shared state: hold the lock across setup, the journey and
    // the restore, and allow for a sibling project finishing its own run first.
    test.setTimeout(120_000);
    releaseLock = await acquireSharedStateLock(CREATOR_HANDLE, `press-kit-${testInfo.project.name}`);
    try {
      original = await readOriginalState(request);
      await readJson(
        await request.patch(PRESS_CONFIG_PATH, {
          data: {
            ...DEFAULT_PRESS_CONTENT,
            enabled: true,
            template: "A",
            tagline: pressKitMarker(testInfo.project.name),
            shortBio: "Deterministic soft-launch press-kit coverage for Sam Okafor.",
            longBio: "This temporary published biography proves that creator press content renders publicly.",
            location: "Fort Collins, Colorado",
            members: [{ name: "E2E Press Member", role: "Test ensemble", photo: null, bio: null }],
            pressContactEmail: "press@example.test",
          },
        }),
        "Save temporary press draft",
      );
      await readJson(
        await request.post(`${PRESS_CONFIG_PATH}/publish`),
        "Publish temporary press draft",
      );
    } catch (error) {
      await releaseLock();
      releaseLock = undefined;
      throw error;
    }
  });

  test.afterAll(async ({ request }) => {
    try {
      if (original) await restoreOriginalState(request, original);
    } finally {
      await releaseLock?.();
    }
  });

  test("publishes press content, discovers it from the profile, and exports a valid PDF", async ({
    page,
    request,
  }, testInfo) => {
    const health = trackPageHealth(page);

    await page.goto(`/creators/${CREATOR_HANDLE}`, { waitUntil: "networkidle" });
    const pressLink = page.getByRole("link", { name: "Press Kit", exact: true });
    await expect(pressLink).toBeVisible();
    await expect(pressLink).toHaveAttribute("href", `/creators/${CREATOR_HANDLE}/press`);
    await pressLink.click();
    await expect(page).toHaveURL(new RegExp(`/creators/${CREATOR_HANDLE}/press$`));
    await expect(page.getByRole("heading", { level: 1, name: "Sam Okafor", exact: true })).toBeVisible();
    await expect(page.getByText(pressKitMarker(testInfo.project.name), { exact: true })).toBeVisible();
    await expect(page.getByText("Deterministic soft-launch press-kit coverage for Sam Okafor.")).toBeVisible();
    await page.waitForLoadState("networkidle");
    health.assertClean();

    const pdf = await request.get(`/api/creators/${CREATOR_HANDLE}/press/one-pager.pdf`);
    expect(pdf.status()).toBe(200);
    expect(pdf.headers()["content-type"]).toMatch(/^application\/pdf(?:;|$)/);
    const body = await pdf.body();
    expect(body.subarray(0, 5).toString("utf-8")).toBe("%PDF-");
  });
});

/** Tagline that is unique per Playwright project, so parallel runs never assert on each other's kit. */
function pressKitMarker(projectName: string): string {
  return `E2E Sam Okafor press kit (${projectName})`;
}
