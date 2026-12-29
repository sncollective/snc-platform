import { expect, test } from "@playwright/test";
import type { APIRequestContext, Page } from "@playwright/test";

import { waitForHydration } from "./helpers/hydration.js";
import { mainNav } from "./helpers/nav.js";
import { trackPageHealth } from "./helpers/page-health.js";
import { expectDmcaStandingPage, expectLocalPreferenceReset } from "./helpers/standing-pages.js";
import { issueMailingListTokens, reservedMailingListAddress } from "./helpers/test-control.js";

// ── Constants ──

const LANDING_HEADING = "Signal to Noise Collective";

/** The launch landing's search and share description: no claim about a cooperative legal entity. */
const LANDING_DESCRIPTION =
  "A cooperatively-run community of workers, artists, and supporters offering recording, production, and artist support services.";

/** Incorporation copy the launch surface must not publish before it is filed. */
const PREMATURE_CLAIMS = ["platform cooperative", "Limited Cooperative Association"] as const;

/** Addresses the launch surface sends home: every one of them answers with a redirect of its own. */
const HOME_REDIRECTS = ["/feed", "/creators", "/live", "/about", "/emissions", "/merch", "/pricing"] as const;

/** A seeded creator the direct-link routes resolve for. */
const CREATOR_HANDLE = "sam-okafor";
const CREATOR_NAME = "Sam Okafor";

/** Pages the launch surface keeps, with the heading each one renders. */
const ACTIVE_LINKS = [
  { path: "/", heading: LANDING_HEADING },
  { path: "/studio/inquire", heading: "S/NC Studio Client Interest Form" },
  { path: "/mailing-list/confirm", heading: "Confirm your subscription" },
  { path: "/privacy", heading: "Privacy Policy" },
  { path: "/terms", heading: "Terms of Service" },
  { path: "/accessibility", heading: "Accessibility" },
  { path: "/dmca", heading: "Copyright & DMCA Policy" },
  { path: "/unsubscribe", heading: "Unsubscribe from all emails" },
  { path: `/join/${CREATOR_HANDLE}`, heading: `Join ${CREATOR_NAME}` },
] as const;

const SUBSCRIBE_ENDPOINT = "/api/mailing-list/subscribe";
const SIGNUP_CONFIRMATION = "Check your email to confirm your subscription.";
const CONSENT_ERROR = "Please agree to receiving updates before subscribing.";

// ── Private Helpers ──

const contentStatus = (page: Page) => page.locator("#main-content").getByRole("status");
const contentAlerts = (page: Page) => page.locator("#main-content").getByRole("alert");

/**
 * The server's own answer to an address, redirect included: the browser would follow it, so
 * this asks without following. What the browser then lands on is asserted separately.
 */
const serverAnswer = async (request: APIRequestContext, path: string) => {
  const response = await request.get(path, { maxRedirects: 0 });
  return {
    status: response.status(),
    location: new URL(response.headers()["location"] ?? "", response.url()).pathname,
  };
};

const isPath = (path: string) => (url: URL): boolean => url.pathname === path;

/** The launch landing renders no gated page: this is what every redirect should land on. */
const expectLanding = async (page: Page): Promise<void> => {
  await expect(page.getByRole("heading", { level: 1, name: LANDING_HEADING })).toBeVisible();
};

/** Remove a mailing-list signup the journey made, whatever status it reached. */
const deleteSignup = async (admin: APIRequestContext, request: APIRequestContext, email: string) => {
  const tokens = await issueMailingListTokens(request, email);
  if (tokens === null) return;
  const response = await admin.delete(`/api/admin/mailing-list/${encodeURIComponent(tokens.subscriberId)}`);
  if (!response.ok()) {
    throw new Error(`Deleting the signup failed with ${response.status()}: ${await response.text()}`);
  }
};

// ── Warm-up ──

test.beforeAll(async ({ browser }, testInfo) => {
  // A cold Vite dependency cache (the first run after a clean install) makes the dev server
  // re-optimise during the first page load and reload the page. Take that load here, once,
  // so no test interacts with a page that is about to reload under it.
  const context = await browser.newContext({
    ...(testInfo.project.use.baseURL !== undefined && { baseURL: testInfo.project.use.baseURL }),
  });
  const page = await context.newPage();
  await page.goto("/", { waitUntil: "networkidle" });
  await context.close();
});

// ── Redirects ──

test.describe("Launch-mode redirects", () => {
  for (const path of HOME_REDIRECTS) {
    test(`${path} redirects to the launch landing`, async ({ page, request }) => {
      // The server: a redirect of its own, before anything of the gated page runs.
      const answer = await serverAnswer(request, path);
      expect(answer.status).toBe(307);
      expect(answer.location).toBe("/");

      // The browser: it follows, and the launch landing renders.
      await page.goto(path);
      await expect(page).toHaveURL(isPath("/"));
      await expectLanding(page);
    });
  }

  test("/studio redirects to the inquiry form", async ({ page, request }) => {
    const answer = await serverAnswer(request, "/studio");
    expect(answer.status).toBe(307);
    expect(answer.location).toBe("/studio/inquire");

    await page.goto("/studio");
    await expect(page).toHaveURL(isPath("/studio/inquire"));
    await expect(
      page.getByRole("heading", { level: 1, name: "S/NC Studio Client Interest Form" }),
    ).toBeVisible();
  });

  test("a history entry for a gated page lands on the launch landing", async ({ page }) => {
    // The minimal chrome links to none of the gated pages, so the one way a browser reaches
    // such an address without a fresh request is a history entry from before the launch
    // mode. The router then has to enforce the redirect on its own, from the client bundle.
    await page.goto("/privacy", { waitUntil: "networkidle" });
    await page.evaluate(() => { history.pushState(null, "", "/emissions"); });
    await page.goBack();
    await expect(page).toHaveURL(isPath("/privacy"));
    await page.goForward();
    await expect(page).toHaveURL(isPath("/"));
    await expectLanding(page);
  });
});

// ── Direct links ──

test.describe("Launch-mode direct links", () => {
  for (const link of ACTIVE_LINKS) {
    test(`${link.path} stays reachable`, async ({ page }) => {
      const health = trackPageHealth(page);
      const response = await page.goto(link.path, { waitUntil: "networkidle" });

      // The route answers for itself and keeps its address; it never bounces to the landing.
      expect(response?.status()).toBe(200);
      await expect(page).toHaveURL(isPath(link.path));
      await expect(page.getByRole("heading", { level: 1, name: link.heading })).toBeVisible();
      // The landing is one of these links; for every other, the landing is what a redirect would show.
      if (link.path !== "/") {
        await expect(page.getByRole("heading", { level: 1, name: LANDING_HEADING })).toHaveCount(0);
      }
      health.assertClean();
    });
  }

  test("/creators/$handle/press stays reachable by direct link", async ({ page }) => {
    const health = trackPageHealth(page);
    const path = `/creators/${CREATOR_HANDLE}/press`;
    const response = await page.goto(path, { waitUntil: "networkidle" });

    // Whether the kit is published is the editor's state, not the launch mode's: the route
    // answers with the kit or with its own notice, never with a redirect to the landing.
    expect([200, 404]).toContain(response?.status());
    await expect(page).toHaveURL(isPath(path));
    await expect(
      page.getByRole("heading", { level: 1 }).filter({ hasText: new RegExp(`^(${CREATOR_NAME}|Press kit unavailable)$`) }),
    ).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: LANDING_HEADING })).toHaveCount(0);
    health.assertClean();
  });
});

test.describe("Launch-mode standing pages", () => {
  test("DMCA publishes its notice procedures and standing-page links", async ({ page }) => {
    const health = trackPageHealth(page);
    await expectDmcaStandingPage(page);
    health.assertClean();
  });

  test("Privacy resets local preferences and announces the result", async ({ page }) => {
    const health = trackPageHealth(page);
    await expectLocalPreferenceReset(page);
    health.assertClean();
  });
});

// ── Metadata and chrome ──

test.describe("Launch landing", () => {
  test("describes the pre-incorporation collective and shares the launch card", async ({
    page,
    request,
  }) => {
    await page.goto("/", { waitUntil: "networkidle" });
    await expect(page).toHaveTitle("S/NC - Signal to Noise Collective");
    // Head metadata has no accessible role; the document's own tags are the surface here.
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", LANDING_DESCRIPTION);
    await expect(page.locator('meta[property="og:description"]')).toHaveAttribute("content", LANDING_DESCRIPTION);
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /\/og\/launch\.png$/);
    await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute("content", /\/og\/launch\.png$/);

    for (const claim of PREMATURE_CLAIMS) {
      expect(await page.content()).not.toContain(claim);
    }

    const card = await request.get("/og/launch.png");
    expect(card.status()).toBe(200);
    expect(card.headers()["content-type"]).toContain("image/png");
  });

  test("links only Studio Inquiry in its header and the standing legal pages in its footer, with no bottom tab bar", async ({
    page,
  }, testInfo) => {
    const health = trackPageHealth(page);
    await page.goto("/", { waitUntil: "networkidle" });

    // The header links Studio Inquiry alone. The footer keeps the standing policy and
    // accessibility pages, while gated About and Emissions links stay out of the chrome.
    const nav = mainNav(page, testInfo);
    await expect(nav.getByRole("link", { name: "Studio Inquiry" })).toHaveAttribute("href", "/studio/inquire");
    await expect(nav.getByRole("link", { name: "Log in" })).toBeVisible();
    await expect(
      nav.getByRole("link", { name: /^(About|Emissions|Privacy|Feed|Creators|Live|Merch|Sign up)$/ }),
    ).toHaveCount(0);

    const footer = page.getByRole("contentinfo");
    for (const [name, href] of [["Privacy", "/privacy"], ["Terms", "/terms"], ["DMCA", "/dmca"], ["Accessibility", "/accessibility"]] as const) {
      await expect(footer.getByRole("link", { name })).toHaveAttribute("href", href);
    }
    await expect(footer.getByRole("link", { name: /^(About|Emissions)$/ })).toHaveCount(0);

    // The bottom tab bar is the phone's navigation on the full platform; here it is not rendered.
    await expect(page.getByRole("navigation", { name: "Primary navigation" })).toHaveCount(0);
    health.assertClean();
  });
});

test.describe("Launch landing at a phone viewport", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("keeps its links in the header instead of a bottom tab bar", async ({ page }, testInfo) => {
    const health = trackPageHealth(page);
    await page.goto("/", { waitUntil: "networkidle" });

    await expect(page.getByRole("navigation", { name: "Primary navigation" })).toHaveCount(0);
    const nav = mainNav(page, testInfo);
    for (const name of ["Studio Inquiry", "Log in"]) {
      await expect(nav.getByRole("link", { name })).toBeVisible();
    }
    await expect(nav.getByRole("link", { name: "Sign up" })).toHaveCount(0);
    health.assertClean();
  });
});

// ── Mailing-list signup ──

test.describe("Launch landing mailing-list signup", () => {
  test("refuses a signup without consent and sends nothing", async ({ page }) => {
    const health = trackPageHealth(page);
    const submissions: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST" && new URL(request.url()).pathname === SUBSCRIBE_ENDPOINT) {
        submissions.push(request.url());
      }
    });

    await page.goto("/", { waitUntil: "networkidle" });
    await waitForHydration(page);
    const form = page.getByRole("form", { name: "Mailing list signup" });
    await form.getByLabel("Name", { exact: true }).fill("E2E Launch Visitor");
    // Never sent: the refusal below keeps the form from posting at all.
    await form.getByLabel("Email", { exact: true }).fill("visitor@example.com");
    await form.getByRole("button", { name: "Subscribe" }).click();

    await expect(form.getByRole("alert")).toHaveText([CONSENT_ERROR]);
    expect(submissions).toEqual([]);
    await expect(contentStatus(page)).toBeEmpty();
    health.assertClean();
  });

  test("subscribes through the live API and points the visitor at their inbox", async ({
    page,
    request,
    playwright,
    baseURL,
  }, testInfo) => {
    test.setTimeout(60_000);
    const email = reservedMailingListAddress(testInfo, "signup");
    const health = trackPageHealth(page);
    // An admin API context for the teardown, on this project's server. The page under test
    // stays signed out, so the chrome it renders is the logged-out launch surface.
    const admin = await playwright.request.newContext({
      ...(baseURL !== undefined && { baseURL }),
      storageState: "auth/admin.json",
    });
    try {
      // A failed earlier run may have left this address behind; start from a fresh row.
      await deleteSignup(admin, request, email);

      await page.goto("/", { waitUntil: "networkidle" });
      await waitForHydration(page);
      // The form is the landing's "Stay in the loop" section.
      await expect(page.getByRole("heading", { level: 2, name: "Stay in the loop" })).toBeVisible();
      const form = page.getByRole("form", { name: "Mailing list signup" });
      await form.getByLabel("Name", { exact: true }).fill("E2E Launch Visitor");
      await form.getByLabel("Email", { exact: true }).fill(email);
      await form.getByRole("checkbox", { name: /I agree to receive occasional email updates/ }).check();
      const [accepted] = await Promise.all([
        page.waitForResponse((response) =>
          response.request().method() === "POST" && new URL(response.url()).pathname === SUBSCRIBE_ENDPOINT),
        form.getByRole("button", { name: "Subscribe" }).click(),
      ]);
      expect(accepted.status()).toBe(201);

      // Double opt-in: the page promises an email to confirm, and the form gives way to it.
      await expect(contentStatus(page)).toContainText(SIGNUP_CONFIRMATION);
      await expect(form).toHaveCount(0);
      await expect(contentAlerts(page)).toBeEmpty();

      // The signup reached the live API: the e2e-only helper finds a subscriber behind it.
      expect(await issueMailingListTokens(request, email)).not.toBeNull();
      health.assertClean();
    } finally {
      await deleteSignup(admin, request, email);
      await admin.dispose();
    }
  });
});
