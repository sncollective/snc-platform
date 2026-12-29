import { createHmac, randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";

import { expect, test } from "@playwright/test";
import type { BrowserContext, Page } from "@playwright/test";

import { waitForHydration } from "./helpers/hydration.js";
import { trackPageHealth } from "./helpers/page-health.js";

const TEST_PASSWORD = "E2e-compliance-pass-2026!";
const TOTP_PERIOD_SECONDS = 30;
const TOTP_DIGITS = 6;

function decodeBase32(secret: string): Buffer {
  const normalized = secret.trim().toUpperCase().replace(/=+$/u, "");
  if (!/^[A-Z2-7]+$/u.test(normalized)) {
    throw new Error("The authenticator setup key is not valid base32");
  }

  const bytes: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const character of normalized) {
    const value = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(character);
    buffer = ((buffer << 5) | value) >>> 0;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >>> bits) & 0xff);
      buffer &= (1 << bits) - 1;
    }
  }
  return Buffer.from(bytes);
}

/** Compute an RFC 6238 TOTP with the same SHA-1, 30-second, six-digit contract as the server. */
function generateTotp(secret: string): string {
  const counter = BigInt(Math.floor(Date.now() / 1000 / TOTP_PERIOD_SECONDS));
  const counterBytes = Buffer.alloc(8);
  counterBytes.writeBigUInt64BE(counter);
  const digest = createHmac("sha1", decodeBase32(secret)).update(counterBytes).digest();
  const offset = digest[digest.length - 1]! & 0x0f;
  const binary = (
    ((digest[offset]! & 0x7f) << 24)
    | ((digest[offset + 1]! & 0xff) << 16)
    | ((digest[offset + 2]! & 0xff) << 8)
    | (digest[offset + 3]! & 0xff)
  ) >>> 0;
  return (binary % 10 ** TOTP_DIGITS).toString().padStart(TOTP_DIGITS, "0");
}

async function logIn(page: Page, email: string, totpSecret?: string): Promise<void> {
  await page.goto("/login");
  await waitForHydration(page);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(TEST_PASSWORD);
  await page.getByRole("button", { name: "Log in", exact: true }).click();

  if (totpSecret !== undefined) {
    await expect(page.getByText("Enter the 6-digit code from your authenticator app to finish logging in.")).toBeVisible();
    await page.getByRole("textbox", { name: "Authenticator code", exact: true }).fill(generateTotp(totpSecret));
    await page.getByRole("button", { name: "Verify and log in" }).click();
  }

  await expect(page).not.toHaveURL(/\/login/u);
  await expect(page.getByRole("button", { name: "User menu" })).toBeVisible();
}

function sensitiveFieldPaths(value: unknown, path = "$"): string[] {
  if (Array.isArray(value)) {
    return value.flatMap((entry, index) => sensitiveFieldPaths(entry, `${path}[${index}]`));
  }
  if (typeof value !== "object" || value === null) return [];

  return Object.entries(value).flatMap(([key, entry]) => {
    const entryPath = `${path}.${key}`;
    const sensitive = /(?:password(?:hash)?|secret(?:hash)?|(?:access|refresh|session|api|auth)?token(?:hash|value)?|backupCodes)$/iu.test(key);
    return [
      ...(sensitive ? [entryPath] : []),
      ...sensitiveFieldPaths(entry, entryPath),
    ];
  });
}

test.describe("Account security and privacy", () => {
  test("covers TOTP, session revocation, data export, and account deletion", async ({
    page,
    browser,
    baseURL,
  }) => {
    test.setTimeout(120_000);
    const testEmail = `e2e-security-${Date.now()}-${randomBytes(3).toString("hex")}@snc.test`;
    const health = trackPageHealth(page);
    let accountMayExist = false;
    let accountDeleted = false;
    let totpSecret: string | null = null;
    let otherContext: BrowserContext | null = null;
    let otherHealth: ReturnType<typeof trackPageHealth> | null = null;

    try {
      // Register a unique account whose entire lifecycle is confined to this journey.
      await page.goto("/register");
      await waitForHydration(page);
      await page.getByLabel("Name").fill("E2E Security and Privacy");
      await page.getByLabel("Email").fill(testEmail);
      await page.getByLabel("Password").fill(TEST_PASSWORD);
      await page.getByRole("checkbox", { name: /I confirm I am at least 18 years old/u }).check();
      accountMayExist = true;
      await page.getByRole("button", { name: "Create account" }).click();
      await expect(page).not.toHaveURL(/\/register/u);
      await expect(page.getByRole("button", { name: "User menu" })).toBeVisible();

      // Enroll with the real manual setup key, not a mocked authentication response.
      await page.goto("/settings");
      await waitForHydration(page);
      const twoFactor = page.getByRole("region", { name: "Two-factor authentication" });
      await twoFactor.getByLabel("Confirm your current password to begin").fill(TEST_PASSWORD);
      await twoFactor.getByRole("button", { name: "Set up two-factor authentication" }).click();
      await expect(twoFactor.getByText("Manual setup key")).toBeVisible();
      const setupText = await twoFactor.getByText("Manual setup key").locator("..").innerText();
      totpSecret = /manual setup key\s*([A-Z2-7]+=*)/iu.exec(setupText)?.[1] ?? null;
      expect(totpSecret, "The enrollment displays a base32 manual setup key").not.toBeNull();
      if (totpSecret === null) throw new Error("The enrollment did not expose a manual setup key");
      const enrolledSecret = totpSecret;

      await twoFactor.getByLabel("Enter 6-digit code from your app").fill(generateTotp(enrolledSecret));
      await twoFactor.getByRole("button", { name: "Verify and enable" }).click();
      await expect(twoFactor.getByRole("heading", { name: "Save your backup recovery codes" })).toBeVisible();
      const backupCodes = twoFactor.getByRole("list", { name: "One-time backup codes" });
      await expect(backupCodes).toBeVisible();
      expect(await backupCodes.getByRole("listitem").count()).toBeGreaterThan(0);
      await twoFactor.getByRole("button", { name: "I have saved my codes" }).click();
      await expect(twoFactor.getByText("Enabled", { exact: true })).toBeVisible();

      // A password login now requires the authenticator challenge before a session is issued.
      await page.getByRole("button", { name: "User menu" }).click();
      await page.getByRole("menuitem", { name: "Log out" }).click();
      await expect(page.getByRole("link", { name: "Log in" })).toBeVisible();
      await logIn(page, testEmail, enrolledSecret);

      await page.goto("/settings");
      await waitForHydration(page);
      await twoFactor.getByLabel("Current password (required to regenerate codes or disable)").fill(TEST_PASSWORD);
      await twoFactor.getByRole("button", { name: "Disable two-factor authentication" }).click();
      await expect(twoFactor.getByText("Not enabled", { exact: true })).toBeVisible();
      await expect(twoFactor.getByRole("button", { name: "Set up two-factor authentication" })).toBeVisible();

      // The shipped control preserves this browser but revokes a second browser's session.
      otherContext = await browser.newContext({
        ...(baseURL !== undefined ? { baseURL } : {}),
      });
      const otherPage = await otherContext.newPage();
      otherHealth = trackPageHealth(otherPage);
      await logIn(otherPage, testEmail);
      await page.getByRole("button", { name: "Sign out of all other devices" }).click();
      await expect(page.getByRole("status").filter({ hasText: "All other devices have been signed out." })).toBeVisible();
      await otherPage.goto("/settings");
      await expect(otherPage).toHaveURL(/\/login/u);
      await expect(otherPage.getByLabel("Email")).toBeVisible();
      await logIn(otherPage, testEmail);

      // Download and inspect the actual file emitted by the browser's export control.
      await page.goto("/settings");
      await waitForHydration(page);
      const downloadPromise = page.waitForEvent("download");
      await page.getByRole("button", { name: "Download my data" }).click();
      const download = await downloadPromise;
      const downloadPath = await download.path();
      expect(downloadPath, "The browser saved the JSON export").not.toBeNull();
      const serializedExport = await readFile(downloadPath!, "utf8");
      const exported = JSON.parse(serializedExport) as {
        readonly account?: { readonly email?: string };
        readonly schemaVersion?: unknown;
      };
      expect(exported.account?.email).toBe(testEmail);
      expect(exported.schemaVersion).toBeDefined();
      expect(sensitiveFieldPaths(exported)).toEqual([]);
      expect(serializedExport).not.toContain(TEST_PASSWORD);
      expect(serializedExport).not.toContain(enrolledSecret);
      await expect(page.getByRole("status").filter({ hasText: "Your JSON export is ready. Check your downloads." })).toBeVisible();

      // Delete through the password-gated dialog, then prove the credentials no longer work.
      await page.getByRole("button", { name: "Delete account" }).click();
      const deleteDialog = page.getByRole("dialog", { name: "Permanently delete your account?" });
      await deleteDialog.getByLabel("Current password").fill(TEST_PASSWORD);
      await deleteDialog.getByLabel("Type DELETE to confirm").fill("DELETE");
      const deleteResponsePromise = page.waitForResponse((response) =>
        response.request().method() === "POST" && new URL(response.url()).pathname === "/api/me/delete");
      await deleteDialog.getByRole("button", { name: "Permanently delete my account" }).click();
      const deleteResponse = await deleteResponsePromise;
      expect(deleteResponse.ok()).toBe(true);
      accountDeleted = true;
      await expect(page).toHaveURL(/\/login/u);
      await expect(page.getByRole("heading", { name: "Log in to S/NC" })).toBeVisible();

      await page.getByLabel("Email").fill(testEmail);
      await page.getByLabel("Password").fill(TEST_PASSWORD);
      await page.getByRole("button", { name: "Log in", exact: true }).click();
      await expect(page.getByRole("alert")).toBeVisible();
      await expect(page).toHaveURL(/\/login/u);

      otherHealth.assertClean();
      health.assertClean({
        allowApiFailure: (failure) =>
          failure.method === "POST"
          && failure.path === "/api/auth/sign-in/email"
          && (failure.status === 400 || failure.status === 401),
      });
      await expect(page.getByRole("button", { name: "User menu" })).toHaveCount(0);
    } finally {
      await otherContext?.close();

      // Failure-safe teardown: restore a session when necessary, including a pending TOTP
      // challenge, then invoke the same authenticated deletion boundary used by the dialog.
      if (accountMayExist && !accountDeleted) {
        const meResponse = await page.request.get("/api/me");
        const me = meResponse.ok() ? await meResponse.json() as { readonly user: unknown | null } : null;
        let canAttemptDeletion = me?.user != null;
        if (me?.user == null) {
          const authHeaders = { Origin: new URL(baseURL ?? page.url()).origin };
          const signInResponse = await page.request.post("/api/auth/sign-in/email", {
            headers: authHeaders,
            data: { email: testEmail, password: TEST_PASSWORD },
          });
          if (!signInResponse.ok()) {
            if (signInResponse.status() === 403 && totpSecret !== null) {
              // A failed challenge leaves Better Auth's pending 2FA cookie in this context. Resume
              // that challenge rather than starting another password sign-in.
              const verification = await page.request.post("/api/auth/two-factor/verify-totp", {
                headers: authHeaders,
                data: { code: generateTotp(totpSecret), trustDevice: false },
              });
              if (!verification.ok()) {
                throw new Error(`Account cleanup TOTP verification failed with ${verification.status()}`);
              }
              canAttemptDeletion = true;
            } else if (signInResponse.status() !== 400 && signInResponse.status() !== 401) {
              throw new Error(`Account cleanup sign-in failed with ${signInResponse.status()}`);
            }
            // A refused login after a successful UI deletion means there is no account to clean.
          } else {
            const signIn = await signInResponse.json() as { readonly twoFactorRedirect?: boolean };
            if (signIn.twoFactorRedirect === true) {
              if (totpSecret === null) throw new Error("Account cleanup needs the enrolled TOTP secret");
              const verification = await page.request.post("/api/auth/two-factor/verify-totp", {
                headers: authHeaders,
                data: { code: generateTotp(totpSecret), trustDevice: false },
              });
              if (!verification.ok()) {
                throw new Error(`Account cleanup TOTP verification failed with ${verification.status()}`);
              }
            }
            canAttemptDeletion = true;
          }
        }

        if (canAttemptDeletion) {
          const cleanupResponse = await page.request.post("/api/me/delete", {
            data: { confirmation: "DELETE", password: TEST_PASSWORD },
          });
          if (!cleanupResponse.ok()) {
            throw new Error(`Account cleanup deletion failed with ${cleanupResponse.status()}`);
          }
        }
      }
    }
  });
});
