import { readFile } from "node:fs/promises";

import { expect, test } from "@playwright/test";
import type { APIRequestContext, Download, Locator, Page, TestInfo } from "@playwright/test";

import { CURRENT_MAILING_LIST_CONSENT_TEXT_VERSION, PRIVACY_POLICY_VERSION } from "@snc/shared";

import { waitForHydration } from "./helpers/hydration.js";
import { isMobile } from "./helpers/nav.js";
import { trackPageHealth } from "./helpers/page-health.js";
import { issueMailingListTokens, reservedMailingListAddress } from "./helpers/test-control.js";
import type { MailingListE2eTokens } from "./helpers/test-control.js";

// ── Constants ──

const SUBSCRIBE_ENDPOINT = "/api/mailing-list/subscribe";
const CONFIRM_ENDPOINT = "/api/mailing-list/confirm";
const UNSUBSCRIBE_ENDPOINT = "/api/email/unsubscribe";
const ADMIN_ENDPOINT = "/api/admin/mailing-list";
const CONFIRM_PAGE_PATH = "/mailing-list/confirm";

/** Mirrors the filename the export endpoint sends. */
const EXPORT_FILE_NAME = "snc-mailing-list.csv";

const SUBSCRIBER_NAME = "E2E Mailing List Subscriber";

type StatusFilter = "Active" | "Pending" | "Unsubscribed" | "All";

/** State the signup test creates and the later tests of the journey read. */
interface Journey {
  readonly email: string;
  readonly name: string;
  readonly tokens: MailingListE2eTokens;
}

// ── Private Helpers ──

/** The route's own live regions, scoped to the main landmark so layout chrome never matches. */
const contentStatus = (page: Page) => page.locator("#main-content").getByRole("status");
const contentAlerts = (page: Page) => page.locator("#main-content").getByRole("alert");

const apiCall = (page: Page, method: string, path: string) =>
  page.waitForResponse((response) =>
    response.request().method() === method && new URL(response.url()).pathname === path);

/**
 * One subscriber's row on desktop and card on mobile. The table and the card list are both
 * in the document; only the one the viewport shows is in the accessibility tree.
 */
const subscriberEntry = (page: Page, testInfo: TestInfo, email: string): Locator =>
  isMobile(testInfo)
    ? page.getByRole("listitem", { name: email, exact: true })
    : page.getByRole("row").filter({ hasText: email });

/** A status filter button, named by its status; its accessible name also carries the count. */
const statusFilter = (page: Page, status: StatusFilter) =>
  page
    .getByRole("group", { name: "Filter subscribers by status" })
    .getByRole("button", { name: new RegExp(`^${status}`) });

/** Open the admin list on one status filter and wait for that page of subscribers to load. */
const openAdminList = async (page: Page, status: StatusFilter): Promise<void> => {
  await page.goto("/admin/mailing-list", { waitUntil: "networkidle" });
  if (status !== "Active") await statusFilter(page, status).click();
};

/** Parse an RFC 4180 document (CRLF rows, quoted fields with doubled quotes) into cells. */
const parseCsv = (csv: string): string[][] => {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < csv.length; index++) {
    const char = csv[index];
    if (quoted) {
      if (char === '"') {
        if (csv[index + 1] === '"') {
          cell += '"';
          index++;
        } else {
          quoted = false;
        }
      } else {
        cell += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\r" || char === "\n") {
      if (char === "\r" && csv[index + 1] === "\n") index++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((cells) => cells.some((value) => value !== ""));
};

/** The exported row for one address, keyed by the header row's column names. */
const exportRow = (csv: string, email: string): Readonly<Record<string, string>> => {
  const [header, ...rows] = parseCsv(csv);
  if (header === undefined) throw new Error("The export has no header row");
  const emailColumn = header.indexOf("email");
  const row = rows.find((cells) => cells[emailColumn] === email);
  if (row === undefined) throw new Error(`The export has no row for ${email}`);
  return Object.fromEntries(header.map((column, index) => [column, row[index] ?? ""]));
};

const readDownload = async (download: Download): Promise<string> => {
  const path = await download.path();
  if (path === null) throw new Error(`Download ${download.suggestedFilename()} has no file`);
  return readFile(path, "utf8");
};

/** Erase a subscriber through the admin API, as the admin page's own delete action does. */
const deleteSubscriber = async (request: APIRequestContext, subscriberId: string): Promise<void> => {
  const response = await request.delete(`${ADMIN_ENDPOINT}/${encodeURIComponent(subscriberId)}`);
  if (!response.ok()) {
    throw new Error(`Deleting subscriber failed with ${response.status()}: ${await response.text()}`);
  }
};

// ── About page ──

test.describe("About page", () => {
  test("renders the shared What we offer section for every audience", async ({ page }) => {
    const health = trackPageHealth(page);
    await page.goto("/about", { waitUntil: "networkidle" });

    await expect(page.getByRole("heading", { level: 1, name: "What is S/NC?" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "What we offer" })).toBeVisible();
    for (const audience of ["For fans", "For creators", "For industry professionals"]) {
      await expect(page.getByRole("heading", { level: 3, name: audience })).toBeVisible();
    }
    health.assertClean();
  });
});

// ── Double opt-in journey ──

test.describe("Double opt-in mailing list", () => {
  test.use({ storageState: "auth/admin.json" });
  test.describe.configure({ mode: "serial" });

  /** Written by the signup test; the public pages and the admin pages that follow read it. */
  let journey: Journey | undefined;
  /** The opt-out link the export carried, which the final test follows. */
  let exportedUnsubscribeUrl: string | undefined;

  const currentJourney = (): Journey => {
    if (journey === undefined) throw new Error("The signup test must run first");
    return journey;
  };

  test("a signup stays pending until the confirmation page is acted on", async ({
    page,
    request,
  }, testInfo) => {
    test.setTimeout(60_000);
    const email = reservedMailingListAddress(testInfo, "subscriber");
    const health = trackPageHealth(page);

    // A failed earlier run may have left this address behind; start from a fresh row.
    const leftover = await issueMailingListTokens(request, email);
    if (leftover !== null) await deleteSubscriber(request, leftover.subscriberId);

    // The form's own POST, made directly so the journey does not depend on the landing page.
    const accepted = await request.post(SUBSCRIBE_ENDPOINT, {
      data: {
        name: SUBSCRIBER_NAME,
        email,
        consent: true,
        policyVersion: PRIVACY_POLICY_VERSION,
        consentTextVersion: CURRENT_MAILING_LIST_CONSENT_TEXT_VERSION,
      },
    });
    expect(accepted.status()).toBe(201);
    expect(await accepted.json()).toEqual({ submitted: true });

    // No inbox in a Playwright run: the e2e-only helper hands over the signed link from the email.
    const tokens = await issueMailingListTokens(request, email);
    if (tokens === null) throw new Error(`The signup did not create a subscriber for ${email}`);
    journey = { email, name: SUBSCRIBER_NAME, tokens };

    // Opening the link from the email subscribes nothing: a mail scanner fetching it opts
    // nobody in. The page only offers the choice and sends nothing until it is taken.
    const confirmCalls: string[] = [];
    page.on("request", (request_) => {
      if (new URL(request_.url()).pathname === CONFIRM_ENDPOINT) confirmCalls.push(request_.method());
    });
    await page.goto(`${CONFIRM_PAGE_PATH}?token=${encodeURIComponent(tokens.confirmToken)}`, {
      waitUntil: "networkidle",
    });
    await expect(page.getByRole("heading", { level: 1, name: "Confirm your subscription" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Confirm subscription" })).toBeVisible();
    await expect(contentStatus(page)).toBeEmpty();
    await expect(contentAlerts(page)).toBeEmpty();
    expect(confirmCalls).toEqual([]);

    await openAdminList(page, "Pending");
    await expect(subscriberEntry(page, testInfo, email)).toContainText("Pending");
    health.assertClean();
  });

  test("confirming activates the subscriber and the export carries a working opt-out link", async ({
    page,
  }, testInfo) => {
    test.setTimeout(60_000);
    const { email, name, tokens } = currentJourney();
    const health = trackPageHealth(page);

    await page.goto(`${CONFIRM_PAGE_PATH}?token=${encodeURIComponent(tokens.confirmToken)}`, {
      waitUntil: "networkidle",
    });
    await waitForHydration(page);
    const [confirmed] = await Promise.all([
      apiCall(page, "POST", CONFIRM_ENDPOINT),
      page.getByRole("button", { name: "Confirm subscription" }).click(),
    ]);
    expect(confirmed.status()).toBe(200);
    await expect(contentStatus(page)).toContainText("You’re subscribed");
    await expect(page.getByRole("button", { name: "Confirm subscription" })).toHaveCount(0);

    await openAdminList(page, "Active");
    const entry = subscriberEntry(page, testInfo, email);
    await expect(entry).toContainText(email);
    await expect(entry).toContainText("Active");

    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Export active CSV" }).click(),
    ]);
    expect(download.suggestedFilename()).toBe(EXPORT_FILE_NAME);
    const row = exportRow(await readDownload(download), email);
    expect(row.name).toBe(name);
    // The signed token is the credential (base64url payload and signature); the origin the
    // link is addressed to is deployment configuration, so the journey follows the path.
    expect(row.unsubscribeUrl).toMatch(/\/unsubscribe\?token=[A-Za-z0-9_.-]+$/);
    exportedUnsubscribeUrl = row.unsubscribeUrl;
    health.assertClean();
  });

  test("the exported link opts the address out and the admin list can then erase it", async ({
    page,
    request,
  }, testInfo) => {
    test.setTimeout(60_000);
    const { email } = currentJourney();
    if (exportedUnsubscribeUrl === undefined) {
      throw new Error("The export test must run first");
    }
    const token = new URL(exportedUnsubscribeUrl).searchParams.get("token");
    if (token === null) throw new Error(`The exported link carries no token: ${exportedUnsubscribeUrl}`);
    const health = trackPageHealth(page);

    await page.goto(`/unsubscribe?token=${encodeURIComponent(token)}`, { waitUntil: "networkidle" });
    await waitForHydration(page);
    const [unsubscribed] = await Promise.all([
      apiCall(page, "POST", UNSUBSCRIBE_ENDPOINT),
      page.getByRole("button", { name: "Unsubscribe from all emails" }).click(),
    ]);
    expect(unsubscribed.status()).toBe(200);
    await expect(contentStatus(page)).toContainText("You’re unsubscribed");
    await expect(page.getByRole("button", { name: "Unsubscribe from all emails" })).toHaveCount(0);

    await openAdminList(page, "Unsubscribed");
    await expect(subscriberEntry(page, testInfo, email)).toContainText("Unsubscribed");

    await statusFilter(page, "All").click();
    const entry = subscriberEntry(page, testInfo, email);
    await entry.getByRole("button", { name: `Delete ${email}` }).click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toContainText("Delete this subscriber?");
    await dialog.getByRole("button", { name: "Delete subscriber" }).click();
    await expect(entry).toHaveCount(0);

    // The list no longer has the address at all: the token helper, which finds any status, cannot.
    expect(await issueMailingListTokens(request, email)).toBeNull();
    health.assertClean();
  });
});
