import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { waitForHydration } from "./helpers/hydration.js";
import { isMailpitAvailable, waitForMailpitMessage } from "./helpers/mailpit.js";
import { trackPageHealth } from "./helpers/page-health.js";
import { cleanupSoftLaunchState, reservedSoftLaunchAddress } from "./helpers/test-control.js";

const INQUIRE_PATH = "/studio/inquire";
const INQUIRY_ENDPOINT = "/api/studio/inquiries";
const CONFIRMATION_SUBJECT = /^We received your S\/NC Studio inquiry$/;
const STAKEHOLDER_NOTIFICATION_SUBJECT = /^New S\/NC Studio client inquiry$/;
const UNSUBSCRIBE_ENDPOINT = "/api/email/unsubscribe";
const INVALID_TOKEN = "e2e-invalid-unsubscribe-token";

const isApi = (page: Page, method: string, path: string) =>
  page.waitForResponse((response) =>
    response.request().method() === method && new URL(response.url()).pathname === path);

/** The route's own live regions, scoped to the main landmark so layout chrome never matches. */
const contentStatus = (page: Page) => page.locator("#main-content").getByRole("status");
const contentAlerts = (page: Page) => page.locator("#main-content").getByRole("alert");

test.describe("Studio inquiry client validation", () => {
  test("blocks an incomplete inquiry before anything reaches the API", async ({ page }) => {
    const health = trackPageHealth(page);
    const submissions: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST" && new URL(request.url()).pathname === INQUIRY_ENDPOINT) {
        submissions.push(request.url());
      }
    });

    await page.goto(INQUIRE_PATH, { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { level: 1, name: "S/NC Studio Client Interest Form" })).toBeVisible();
    await waitForHydration(page);

    const submit = page.getByRole("button", { name: "Send Inquiry" });
    const alerts = contentAlerts(page);

    await submit.click();
    await expect(alerts).toHaveText([
      "Name is required",
      "Please enter a valid email address",
      "Choose at least one service",
    ]);

    await page.getByRole("textbox", { name: "Name", exact: true }).fill("E2E Studio Visitor");
    await page.getByRole("textbox", { name: "Email", exact: true }).fill("not-an-email");
    await page.getByRole("checkbox", { name: "Recording", exact: true }).check();
    await submit.click();
    await expect(alerts).toHaveText(["Please enter a valid email address"]);

    await page.getByRole("textbox", { name: "Email", exact: true }).fill("visitor@example.test");
    await page.getByLabel("Preferred contact method").selectOption("phone");
    await submit.click();
    await expect(alerts).toHaveText([
      "Enter a phone number with at least 7 characters for phone or SMS contact",
    ]);

    expect(submissions).toEqual([]);
    await expect(page).toHaveURL(new RegExp(`${INQUIRE_PATH}$`));
    health.assertClean();
  });
});

test.describe("Studio inquiry submission", () => {
  test.use({ storageState: "auth/admin.json" });
  test.describe.configure({ mode: "serial" });

  /** The inquiry the first test submitted; the Mailpit test reads its address. */
  let submitted: { readonly email: string; readonly clientName: string } | undefined;

  test("confirms to the visitor and lists the inquiry in the stakeholder inbox", async ({
    browser,
    page,
    request,
  }) => {
    const email = reservedSoftLaunchAddress("studio");
    const clientName = `E2E Studio Client (${email.slice(0, email.indexOf("@"))})`;
    submitted = { email, clientName };

    try {
      // The visitor is anonymous and gets a browser context of its own, so the admin
      // session on `page` never takes part in the submission.
      const visitorContext = await browser.newContext();
      try {
        const visitor = await visitorContext.newPage();
        const visitorHealth = trackPageHealth(visitor);

        const [accepted] = await Promise.all([
          isApi(visitor, "POST", INQUIRY_ENDPOINT),
          (async () => {
            await visitor.goto(INQUIRE_PATH, { waitUntil: "networkidle" });
            await waitForHydration(visitor);
            await visitor.getByRole("textbox", { name: "Name", exact: true }).fill(clientName);
            await visitor.getByLabel("Band / Artist / Project Name").fill("E2E Studio Project");
            await visitor.getByRole("textbox", { name: "Email", exact: true }).fill(email);
            await visitor.getByRole("checkbox", { name: "Recording", exact: true }).check();
            await visitor.getByRole("checkbox", { name: "Mixing", exact: true }).check();
            await visitor.getByLabel("Project details").fill("Deterministic soft-launch studio inquiry coverage.");
            await visitor.locator('input[name="newsletterOptIn"]').check();
            await visitor.getByRole("button", { name: "Send Inquiry" }).click();
          })(),
        ]);
        expect(accepted.status()).toBe(201);

        const confirmation = contentStatus(visitor);
        await expect(confirmation).toContainText("Inquiry Sent");
        await expect(confirmation).toContainText("Thanks for getting in touch. We'll get back to you soon.");
        await visitor.waitForLoadState("networkidle");
        visitorHealth.assertClean();
      } finally {
        await visitorContext.close();
      }

      const inboxHealth = trackPageHealth(page);
      await page.goto("/studio/inquiries", { waitUntil: "networkidle" });
      const inboxList = page.getByRole("region", { name: "Studio inquiries" });
      const listItem = inboxList.getByRole("button", { name: clientName });
      await expect(listItem).toContainText("E2E Studio Project");

      await listItem.click();
      await expect(page).toHaveURL(/\/studio\/inquiries\?selected=[0-9a-f-]{36}$/);
      const details = page.getByRole("region", { name: "Inquiry details" });
      await expect(details.getByRole("heading", { name: clientName })).toBeVisible();
      await expect(details.getByText(email, { exact: true })).toBeVisible();
      await expect(details.getByText("Recording, Mixing", { exact: true })).toBeVisible();
      await page.waitForLoadState("networkidle");
      inboxHealth.assertClean();
    } finally {
      await cleanupSoftLaunchState(request, email);
    }
  });

  test("sends the visitor confirmation and the stakeholder notification", async () => {
    test.skip(!await isMailpitAvailable(), "Mailpit is not available in this environment");
    if (!submitted) throw new Error("The submission test must run first");

    const confirmation = await waitForMailpitMessage({
      to: submitted.email,
      subjectPattern: CONFIRMATION_SUBJECT,
    });
    expect(confirmation.Text).toContain("Thanks for contacting Signal to Noise Collective");
    expect(confirmation.Text).toContain("- Recording");

    // The stakeholder address is deployment configuration; the submitter in Reply-To is
    // what identifies this inquiry's notification.
    const notification = await waitForMailpitMessage({
      replyTo: submitted.email,
      subjectPattern: STAKEHOLDER_NOTIFICATION_SUBJECT,
    });
    expect(notification.Text).toContain(`Name: ${submitted.clientName}`);
    expect(notification.Text).toContain(`Email: ${submitted.email}`);
    expect(notification.Text).toContain("/studio/inquiries?selected=");
  });
});

test.describe("Unsubscribe link errors", () => {
  for (const [description, query] of [
    ["a missing token", ""],
    ["an empty token", "?token="],
    ["a repeated token", "?token=a&token=b"],
  ] as const) {
    test(`${description} explains that the link is incomplete and offers no action`, async ({ page }) => {
      const health = trackPageHealth(page);
      const unsubscribeCalls: string[] = [];
      page.on("request", (request) => {
        if (new URL(request.url()).pathname === UNSUBSCRIBE_ENDPOINT) unsubscribeCalls.push(request.method());
      });

      await page.goto(`/unsubscribe${query}`, { waitUntil: "networkidle" });
      await expect(page.getByRole("heading", { level: 1, name: "Unsubscribe from all emails" })).toBeVisible();
      await expect(contentAlerts(page)).toHaveText(
        new RegExp("This unsubscribe link is incomplete, so it cannot be used"),
      );
      await expect(page.getByRole("button", { name: "Unsubscribe from all emails" })).toHaveCount(0);
      await expect(contentStatus(page)).toBeEmpty();

      expect(unsubscribeCalls).toEqual([]);
      health.assertClean();
    });
  }

  test("an invalid token is refused by the API and reported accessibly", async ({ page }) => {
    const health = trackPageHealth(page);

    await page.goto(`/unsubscribe?token=${INVALID_TOKEN}`, { waitUntil: "networkidle" });
    const action = page.getByRole("button", { name: "Unsubscribe from all emails" });
    await expect(action).toBeVisible();
    await waitForHydration(page);

    const [refusal] = await Promise.all([
      isApi(page, "POST", UNSUBSCRIBE_ENDPOINT),
      action.click(),
    ]);
    expect(refusal.status()).toBe(400);

    // The refusal is the behavior under test: an invalid token cannot become valid, so the
    // action is withdrawn and the alert explains why.
    await expect(contentAlerts(page)).toHaveText(
      new RegExp("This unsubscribe link is invalid or has expired"),
    );
    await expect(action).toHaveCount(0);
    await expect(contentStatus(page)).toBeEmpty();
    health.assertClean({
      allowApiFailure: (failure) =>
        failure.status === 400 && failure.method === "POST" && failure.path === UNSUBSCRIBE_ENDPOINT,
    });
  });
});
