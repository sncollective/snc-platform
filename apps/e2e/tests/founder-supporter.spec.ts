import { expect, test } from "@playwright/test";
import type {
  APIRequestContext,
  Browser,
  BrowserContext,
  Page,
  PlaywrightWorkerArgs,
  TestInfo,
} from "@playwright/test";

import { USERS } from "../fixtures/test-users.js";
import { stableTestId } from "./helpers/determinism.js";
import { waitForHydration } from "./helpers/hydration.js";
import {
  liveChatUnavailableReason,
  startLiveCreatorBroadcast,
} from "./helpers/live-creator-broadcast.js";
import { trackPageHealth } from "./helpers/page-health.js";
import { PLAYOUT_SKIP_REASON, PLAYOUT_SPECS_SKIPPED } from "./helpers/playout-stack.js";
import {
  cleanupFounderSupporter,
  reservedFounderAddress,
  seedFounderSupporter,
} from "./helpers/test-control.js";

// ── Constants ──

const LANDING_HEADING = "Signal to Noise Collective";

/**
 * The throwaway Founder's display name. It deliberately avoids the word "Founder": in a chat
 * row the only "Founder" text must be the badge chip beside the message.
 */
const FOUNDER_NAME = "E2E Supporter";
const FOUNDER_PASSWORD = "e2e-founder-password";

/** The badge is one word of real text, so it is asserted as such wherever it renders. */
const FOUNDER_BADGE = "Founder";

/** Preference option labels, as the picker renders them from the shared config. */
const PREFERENCE = {
  firstParty: "First Party Content",
  artistsRepertoire: "Artists & Repertoire",
  creatorServices: "Creator & professional services",
} as const;

/** The picker's radio name is the label followed by its description. */
const preferenceRadio = (label: string) => ({ name: new RegExp(`^${label}`) });

const RESTORED_BANNER = "Welcome back! Your earlier choices were restored.";
const PREFERENCE_SAVED = "Preference saved.";

// ── Private Helpers ──

const isPath = (path: string) => (url: URL): boolean => url.pathname === path;

/** This project always sets `baseURL` for its paired web server; a missing one is a config error. */
const projectOrigin = (baseURL: string | undefined): string => {
  if (baseURL === undefined) throw new Error("The chromium-founder project must set baseURL");
  return baseURL;
};

/** The throwaway user one journey registers; deterministic per test, so cleanup can name it. */
const founderAddress = (testInfo: TestInfo): string => reservedFounderAddress(testInfo, "user");

/**
 * The pay-what-you-want card on `/pricing`, scoped by its heading: the form itself has no
 * accessible name, and the page's other form is the mailing-list signup.
 */
const founderCard = (page: Page) =>
  page.getByRole("heading", { name: "Founder Supporter", exact: true }).locator("..");

/** An API context on this project's own server that signs a demo seed user in. */
const signInDemoUser = async (
  playwright: PlaywrightWorkerArgs["playwright"],
  baseURL: string,
  user: { readonly email: string; readonly password: string },
): Promise<APIRequestContext> => {
  const context = await playwright.request.newContext({
    baseURL,
    extraHTTPHeaders: { Origin: baseURL },
  });
  const response = await context.post("/api/auth/sign-in/email", {
    data: { email: user.email, password: user.password },
  });
  if (!response.ok()) {
    throw new Error(
      `Signing in ${user.email} failed with ${response.status()}: ${await response.text()}`,
    );
  }
  return context;
};

/**
 * Register the throwaway Founder e2e user through the auth API and return the signed-in
 * context. Registration through the form is itself under test once, in the Flow 1 journey;
 * every other journey only needs the account.
 */
const registerFounderUser = async (
  playwright: PlaywrightWorkerArgs["playwright"],
  baseURL: string,
  email: string,
): Promise<APIRequestContext> => {
  const context = await playwright.request.newContext({
    baseURL,
    extraHTTPHeaders: { Origin: baseURL },
  });
  const response = await context.post("/api/auth/sign-up/email", {
    data: {
      name: FOUNDER_NAME,
      email,
      password: FOUNDER_PASSWORD,
      ageEligibilityConfirmed: true,
    },
  });
  if (!response.ok()) {
    throw new Error(
      `Registering ${email} failed with ${response.status()}: ${await response.text()}`,
    );
  }
  return context;
};

/** A browser context already signed in as the given API context's user. */
const signedInContext = async (
  browser: Browser,
  baseURL: string,
  api: APIRequestContext,
): Promise<BrowserContext> =>
  browser.newContext({ baseURL, storageState: await api.storageState() });

// ── Journeys ──

test.describe("Founder Supporter", () => {
  // A failed or interrupted earlier run may have left this journey's user behind. The cleanup
  // is the same before and after, and removes an unseeded account too, so a rerun never collides
  // with a stale registration and never leaves a supporter row behind.
  test.beforeEach(async ({ request }, testInfo) => {
    await cleanupFounderSupporter(request, founderAddress(testInfo));
  });

  test.afterEach(async ({ request }, testInfo) => {
    await cleanupFounderSupporter(request, founderAddress(testInfo));
  });

  test("a logged-out visitor's support choice survives registration and is restored on /pricing", async ({
    page,
  }, testInfo) => {
    const email = founderAddress(testInfo);
    const health = trackPageHealth(page);

    await page.goto("/");
    await waitForHydration(page);
    // The hero's call to action. The mailing-list form further down the page has a
    // "Subscribe" button of its own, so the heading's own block names this one.
    await page
      .getByRole("heading", { level: 1, name: LANDING_HEADING })
      .locator("..")
      .getByRole("button", { name: "Subscribe", exact: true })
      .click();
    await expect(page).toHaveURL(isPath("/pricing"));

    const card = founderCard(page);
    await expect(card.getByRole("radio", { name: "Monthly", exact: true })).toBeChecked();
    // The fallback for visitors not ready to subscribe sits below the support card.
    await expect(
      page.getByRole("heading", { level: 2, name: "Not ready to subscribe?" }),
    ).toBeVisible();
    await expect(page.getByRole("form", { name: "Mailing list signup" })).toBeVisible();

    // A choice that differs from every default, so the restore is observable.
    await card.getByRole("radio", { name: "One-time", exact: true }).check();
    await card.getByRole("radio", { name: "$50.00", exact: true }).check();
    await card.getByRole("radio", preferenceRadio(PREFERENCE.artistsRepertoire)).check();
    await card.getByRole("button", { name: "Continue", exact: true }).click();

    await expect(page).toHaveURL(
      (url) => url.pathname === "/register" && url.searchParams.get("returnTo") === "/pricing",
    );
    await expect(
      page.getByRole("heading", { level: 1, name: "Create your S/NC account" }),
    ).toBeVisible();
    await page.getByLabel("Name", { exact: true }).fill(FOUNDER_NAME);
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Password", { exact: true }).fill(FOUNDER_PASSWORD);
    await page.getByRole("checkbox", { name: /I confirm I am at least 18 years old/ }).check();
    await page.getByRole("button", { name: "Create account" }).click();

    // Back on /pricing as the new account, with the earlier choice restored.
    await expect(page).toHaveURL(isPath("/pricing"));
    const restored = founderCard(page);
    await expect(restored.getByRole("status")).toContainText(RESTORED_BANNER);
    await expect(restored.getByRole("radio", { name: "One-time", exact: true })).toBeChecked();
    await expect(restored.getByRole("radio", { name: "$50.00", exact: true })).toBeChecked();
    await expect(
      restored.getByRole("radio", preferenceRadio(PREFERENCE.artistsRepertoire)),
    ).toBeChecked();
    // Signed in now, the same card offers the real checkout.
    await expect(
      restored.getByRole("button", { name: "Continue to Stripe Checkout" }),
    ).toBeVisible();
    await expect(page.getByRole("form", { name: "Mailing list signup" })).toBeVisible();
    health.assertClean();
  });

  test("a Founder carries the badge in the account menu and both settings pages, and a preference edit persists", async ({
    browser,
    request,
    playwright,
    baseURL,
  }, testInfo) => {
    const origin = projectOrigin(baseURL);
    const email = founderAddress(testInfo);
    const founder = await registerFounderUser(playwright, origin, email);
    await seedFounderSupporter(request, {
      email,
      cadence: "monthly",
      amountCents: 2500,
      preference: { option: "first_party_content" },
    });

    const context = await signedInContext(browser, origin, founder);
    const page = await context.newPage();
    const health = trackPageHealth(page);

    // The account menu: the badge beside the name in the dropdown header.
    await page.goto("/");
    await waitForHydration(page);
    await page.getByRole("button", { name: "User menu" }).click();
    const menu = page.getByRole("menu");
    await expect(menu).toContainText(FOUNDER_NAME);
    await expect(menu).toContainText(email);
    await expect(menu.getByText(FOUNDER_BADGE, { exact: true })).toBeVisible();

    // The settings index: the badge, the join date, and the way to the preference editor.
    // Scoped to that summary block: the closed account menu also holds a (hidden) badge.
    await page.goto("/settings/");
    await waitForHydration(page);
    await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
    const summary = page.getByText(/^Founder since /).locator("..");
    await expect(summary.getByText(FOUNDER_BADGE, { exact: true })).toBeVisible();
    await summary.getByRole("link", { name: "View or change your preference" }).click();
    await expect(page).toHaveURL(isPath("/settings/subscriptions"));
    await waitForHydration(page);

    // The subscriptions page: the Founder Supporter card with the stored preference prefilled.
    const supporter = page.getByRole("region", { name: "Founder Supporter", exact: true });
    await expect(supporter.getByText(FOUNDER_BADGE, { exact: true })).toBeVisible();
    await expect(supporter.getByText(/^Founder since /)).toBeVisible();
    await expect(supporter.getByText(/\$25\.00/)).toBeVisible();
    await expect(
      supporter.getByRole("radio", preferenceRadio(PREFERENCE.firstParty)),
    ).toBeChecked();

    await supporter.getByRole("radio", preferenceRadio(PREFERENCE.creatorServices)).check();
    await supporter.getByRole("button", { name: "Save preference" }).click();
    await expect(supporter.getByRole("status")).toHaveText(PREFERENCE_SAVED);

    // A reload reads the stored preference back.
    await page.reload();
    const reloaded = page.getByRole("region", { name: "Founder Supporter", exact: true });
    await expect(
      reloaded.getByRole("radio", preferenceRadio(PREFERENCE.creatorServices)),
    ).toBeChecked();
    await expect(
      reloaded.getByRole("radio", preferenceRadio(PREFERENCE.firstParty)),
    ).not.toBeChecked();
    health.assertClean();
    await context.close();
    await founder.dispose();
  });

  test("the admin Founders view lists the supporter with the preference they last saved", async ({
    browser,
    request,
    playwright,
    baseURL,
  }, testInfo) => {
    const origin = projectOrigin(baseURL);
    const email = founderAddress(testInfo);
    const founder = await registerFounderUser(playwright, origin, email);
    await seedFounderSupporter(request, {
      email,
      cadence: "monthly",
      amountCents: 1000,
      preference: { option: "events_live_shows" },
    });

    // The supporter picks a different preference in Settings first.
    const founderContext = await signedInContext(browser, origin, founder);
    const founderPage = await founderContext.newPage();
    await founderPage.goto("/settings/subscriptions");
    await waitForHydration(founderPage);
    const supporter = founderPage.getByRole("region", { name: "Founder Supporter", exact: true });
    await supporter.getByRole("radio", preferenceRadio(PREFERENCE.artistsRepertoire)).check();
    await supporter.getByRole("button", { name: "Save preference" }).click();
    await expect(supporter.getByRole("status")).toHaveText(PREFERENCE_SAVED);
    await founderContext.close();

    // An admin, signed in fresh on this project's own server, sees supporter and preference.
    const admin = await signInDemoUser(playwright, origin, USERS.alex);
    const adminContext = await signedInContext(browser, origin, admin);
    const page = await adminContext.newPage();
    const health = trackPageHealth(page);
    await page.goto("/admin/founders");
    await expect(
      page.getByRole("heading", { level: 1, name: "Founders", exact: true }),
    ).toBeVisible();

    const table = page.getByRole("table", { name: "Founder Supporters" });
    const row = table.getByRole("row").filter({ hasText: email });
    await expect(row).toContainText(FOUNDER_NAME);
    await expect(row).toContainText(PREFERENCE.artistsRepertoire);
    await expect(row).toContainText("$10.00 (1)");
    await expect(row).toContainText("Active");
    health.assertClean();
    await adminContext.close();
    await admin.dispose();
    await founder.dispose();
  });

  test("a Founder's live chat message carries the Founder badge", async ({
    browser,
    request,
    playwright,
    baseURL,
  }, testInfo) => {
    // The chat panel on /live opens only for a creator broadcast, which needs the media stack
    // (absent in CI) and a test RTMP publish; and it talks over a chat socket the paired web
    // server has to forward.
    test.skip(PLAYOUT_SPECS_SKIPPED, PLAYOUT_SKIP_REASON);
    const origin = projectOrigin(baseURL);
    const unavailable = await liveChatUnavailableReason(origin);
    if (unavailable !== null) test.skip(true, unavailable);
    test.setTimeout(120_000);

    const email = founderAddress(testInfo);
    const founder = await registerFounderUser(playwright, origin, email);
    await seedFounderSupporter(request, {
      email,
      cadence: "one_time",
      amountCents: 2500,
    });

    const maya = await signInDemoUser(playwright, origin, USERS.maya);
    const broadcast = await startLiveCreatorBroadcast(maya, request);
    try {
      const context = await signedInContext(browser, origin, founder);
      const page = await context.newPage();
      await page.goto(`/live?channel=${broadcast.channelId}`);

      const input = page.getByRole("textbox", { name: "Chat message" });
      // Enabled only once the chat socket has connected.
      await expect(input).toBeEnabled();
      const message = stableTestId(testInfo, "message", { prefix: "e2e-founder-chat" });
      await input.fill(message);
      await page.getByRole("button", { name: "Send", exact: true }).click();

      // The row holds the author, the badge chip and the message.
      const row = page.getByText(message, { exact: true }).locator("..");
      await expect(row).toContainText(FOUNDER_NAME);
      // The chip is the innermost "Founder" text in the row; its wrapper repeats the text.
      await expect(row.getByText(FOUNDER_BADGE, { exact: true }).last()).toBeVisible();

      // The user card behind the name carries the badge in its identity header as well.
      await row.getByRole("button", { name: `View profile of ${FOUNDER_NAME}` }).click();
      const card = page.getByRole("dialog");
      await expect(card.getByText(FOUNDER_BADGE, { exact: true })).toBeVisible();
      await context.close();
    } finally {
      await broadcast.stop();
      await maya.dispose();
      await founder.dispose();
    }
  });
});
