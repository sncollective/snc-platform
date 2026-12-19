import { expect, test } from "@playwright/test";
import type { APIRequestContext } from "@playwright/test";

import { waitForHydration } from "./helpers/hydration.js";
import { isMailpitAvailable, waitForMailpitMessage } from "./helpers/mailpit.js";
import { trackPageHealth } from "./helpers/page-health.js";
import { acquireSharedStateLock } from "./helpers/shared-state-lock.js";
import { cleanupSoftLaunchState, reservedSoftLaunchAddress } from "./helpers/test-control.js";

const CREATOR_HANDLE = "sam-okafor";
const CREATOR_NAME = "Sam Okafor";

/** Resolve the creator's canonical id, which the follow endpoints key on. */
const readCreatorId = async (request: APIRequestContext): Promise<string> => {
  const response = await request.get(`/api/creators/${CREATOR_HANDLE}`);
  if (response.status() !== 200) {
    throw new Error(`Reading creator ${CREATOR_HANDLE} failed: ${response.status()} ${await response.text()}`);
  }
  return ((await response.json()) as { id: string }).id;
};

const followPath = async (request: APIRequestContext): Promise<string> =>
  `/api/creators/${await readCreatorId(request)}/follow`;

test.describe("Returning follower join journey", () => {
  test.use({ storageState: "auth/subscriber.json" });

  test("shows the already-following state and restores Pat's original follow", async ({
    page,
    request,
  }, testInfo) => {
    // Pat's follow of this creator is seeded state other specs may read: hold the lock
    // across the mutate, the journey and the restore.
    test.setTimeout(120_000);
    const releaseLock = await acquireSharedStateLock(
      `creator-follow:${CREATOR_HANDLE}`,
      `returning-follower-${testInfo.project.name}`,
    );
    try {
      const path = await followPath(request);
      const original = await (await request.get(path)).json() as { isFollowing: boolean };
      const followResponse = await request.post(path);
      expect(followResponse.status()).toBe(204);

      try {
        const health = trackPageHealth(page);
        await page.goto(`/join/${CREATOR_HANDLE}`, { waitUntil: "networkidle" });
        await expect(page.getByText(`You're already following ${CREATOR_NAME}.`, { exact: true })).toBeVisible();
        await expect(page.getByRole("button", { name: "Update notification preferences" })).toBeVisible();
        await expect(page.getByRole("button", { name: `Follow ${CREATOR_NAME}`, exact: true })).toHaveCount(0);
        await page.waitForLoadState("networkidle");
        health.assertClean();
      } finally {
        const restoreResponse = original.isFollowing
          ? await request.post(path)
          : await request.delete(path);
        expect(restoreResponse.status()).toBe(204);
      }
    } finally {
      await releaseLock();
    }
  });
});

test.describe("Anonymous Mailpit OTP join journey", () => {
  test("completes follow and consent with a code read from Mailpit", async ({ page, request }) => {
    test.skip(!await isMailpitAvailable(), "Mailpit is not available in this environment");
    const email = reservedSoftLaunchAddress("join");

    try {
      const health = trackPageHealth(page);
      await page.goto(`/join/${CREATOR_HANDLE}`, { waitUntil: "networkidle" });
      await waitForHydration(page);
      await page.getByLabel("Your name").fill("E2E Join Follower");
      await page.getByLabel("Email", { exact: true }).fill(email);
      await page.getByRole("checkbox").check();
      await page.getByRole("button", { name: "Continue", exact: true }).click();

      const message = await waitForMailpitMessage({
        to: email,
        subjectPattern: /^Your S\/NC sign-in code$/,
      });
      const code = /Your sign-in code is:\s*(\d{6})/i.exec(message.Text ?? "")?.[1];
      expect(code, "OTP email should contain a six-digit sign-in code").toBeDefined();

      await page.getByLabel("Enter the code we emailed you").fill(code!);
      await page.getByRole("button", { name: "Confirm", exact: true }).click();
      await expect(page.getByText(`You're now following ${CREATOR_NAME}.`)).toBeVisible();
      await page.waitForLoadState("networkidle");

      // The welcome step only follows a successful follow + consent call. Confirm the follow
      // through the browser, whose context now carries the OTP session.
      const path = await followPath(page.request);
      const followResponse = await page.request.get(path);
      expect(followResponse.status()).toBe(200);
      expect(await followResponse.json()).toMatchObject({ isFollowing: true });
      health.assertClean();
    } finally {
      await cleanupSoftLaunchState(request, email);
    }
  });
});
