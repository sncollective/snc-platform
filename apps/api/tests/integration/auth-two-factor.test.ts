import { randomUUID } from "node:crypto";

import { afterEach, describe, expect, it, vi } from "vitest";
import { eq, inArray } from "drizzle-orm";
import { Hono } from "hono";

import { signJWT, symmetricDecrypt } from "better-auth/crypto";

import { auth } from "../../src/auth/auth.js";
import { config } from "../../src/config.js";
import { db } from "../../src/db/connection.js";
import { oauthClients } from "../../src/db/schema/oidc.schema.js";
import {
  sessions,
  twoFactors,
  userRoles,
  users,
  verifications,
} from "../../src/db/schema/user.schema.js";
import { rootLogger } from "../../src/logging/logger.js";
import { errorHandler } from "../../src/middleware/error-handler.js";
import { adminRoutes } from "../../src/routes/admin.routes.js";

const PASSWORD = "test-password-123";
const createdUserIds: string[] = [];
const createdClientIds: string[] = [];

/** Call the real Better Auth handler with an optional cookie and JSON body. */
async function callAuth(
  path: string,
  options: { readonly body?: unknown; readonly cookie?: string | null } = {},
): Promise<Response> {
  const headers = new Headers({ "content-type": "application/json" });
  if (options.cookie) headers.set("cookie", options.cookie);
  return auth.handler(new Request(new URL(`/api/auth${path}`, config.BETTER_AUTH_URL), {
    method: options.body === undefined ? "GET" : "POST",
    headers,
    ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
  }));
}

/** Read one non-expired Better Auth cookie as a Cookie-header pair. */
function getCookie(response: Response, name: string): string | null {
  const fullName = `better-auth.${name}`;
  const cookie = response.headers.getSetCookie().find((value) => value.startsWith(`${fullName}=`));
  if (!cookie || /max-age=0/i.test(cookie)) return null;
  return cookie.split(";", 1)[0] ?? null;
}

/** Read a raw Set-Cookie header for explicit clearing assertions. */
function getSetCookie(response: Response, name: string): string | null {
  const fullName = `better-auth.${name}`;
  return response.headers.getSetCookie().find((value) => value.startsWith(`${fullName}=`)) ?? null;
}

/** Create a credential user through the production signup policy and return its session cookie. */
async function signUp(label: string): Promise<{ id: string; email: string; cookie: string }> {
  const email = `${label}-${randomUUID()}@example.test`;
  const response = await callAuth("/sign-up/email", {
    body: { name: "MFA Integration User", email, password: PASSWORD, ageEligibilityConfirmed: true },
  });
  expect(response.status).toBe(200);
  const body = await response.json() as { user: { id: string } };
  const cookie = getCookie(response, "session_token");
  if (!cookie) throw new Error("Credential signup did not establish a session");
  createdUserIds.push(body.user.id);
  return { id: body.user.id, email, cookie };
}

/** Begin password-checked TOTP enrollment and return its plaintext test backup codes. */
async function enableTotp(cookie: string): Promise<readonly string[]> {
  const response = await callAuth("/two-factor/enable", {
    cookie,
    body: { password: PASSWORD },
  });
  expect(response.status).toBe(200);
  const body = await response.json() as { method: string; totpURI: string; backupCodes: string[] };
  expect(body.method).toBe("totp");
  expect(body.totpURI).toContain("otpauth://totp/");
  expect(body.backupCodes).toHaveLength(10);
  return body.backupCodes;
}

/** Generate a current valid code from the enrolled row using Better Auth's own crypto and OTP API. */
async function currentTotp(userId: string): Promise<string> {
  const rows = await db
    .select({ secret: twoFactors.secret })
    .from(twoFactors)
    .where(eq(twoFactors.userId, userId))
    .limit(1);
  const factor = rows[0];
  if (!factor) throw new Error("TOTP enrollment row is missing");
  const secret = await symmetricDecrypt({ key: config.BETTER_AUTH_SECRET, data: factor.secret });
  const result = await auth.api.generateTOTP({ body: { secret } });
  return result.code;
}

/** Confirm pending enrollment and return Better Auth's replacement session cookie. */
async function verifyEnrollment(userId: string, cookie: string): Promise<string> {
  const code = await currentTotp(userId);
  const response = await callAuth("/two-factor/verify-totp", { cookie, body: { code } });
  expect(response.status).toBe(200);
  const replacement = getCookie(response, "session_token");
  if (!replacement) throw new Error("TOTP enrollment did not replace the session cookie");
  return replacement;
}

afterEach(async () => {
  vi.restoreAllMocks();
  if (createdUserIds.length > 0) {
    await db.delete(verifications).where(inArray(verifications.value, createdUserIds));
    await db.delete(users).where(inArray(users.id, createdUserIds));
    createdUserIds.length = 0;
  }
  if (createdClientIds.length > 0) {
    await db.delete(oauthClients).where(inArray(oauthClients.clientId, createdClientIds));
    createdClientIds.length = 0;
  }
});

describe("TOTP MFA with real Better Auth and PostgreSQL", () => {
  it("supports the full enrollment, challenge, backup-code, rotation, and disable lifecycle", async () => {
    const infoSpy = vi.spyOn(rootLogger, "info");
    const warnSpy = vi.spyOn(rootLogger, "warn");
    const account = await signUp("mfa-lifecycle");
    const backupCodes = await enableTotp(account.cookie);

    let factorRows = await db.select().from(twoFactors).where(eq(twoFactors.userId, account.id));
    expect(factorRows[0]?.verified).toBe(false);
    expect(factorRows[0]?.secret).not.toContain("base32");
    let userRows = await db.select().from(users).where(eq(users.id, account.id));
    expect(userRows[0]?.twoFactorEnabled).toBe(false);

    const wrongEnrollment = await callAuth("/two-factor/verify-totp", {
      cookie: account.cookie,
      body: { code: "000000" },
    });
    expect(wrongEnrollment.status).toBe(401);

    account.cookie = await verifyEnrollment(account.id, account.cookie);
    userRows = await db.select().from(users).where(eq(users.id, account.id));
    expect(userRows[0]?.twoFactorEnabled).toBe(true);
    factorRows = await db.select().from(twoFactors).where(eq(twoFactors.userId, account.id));
    expect(factorRows[0]?.verified).toBe(true);
    expect(infoSpy).toHaveBeenCalledWith(
      expect.objectContaining({ event: "mfa_enabled", userId: account.id, factor: "totp" }),
      "MFA enabled",
    );

    const clientId = `mfa-test-${randomUUID()}`;
    createdClientIds.push(clientId);
    const now = new Date();
    await db.insert(oauthClients).values({
      id: clientId,
      clientId,
      name: "MFA integration client",
      redirectUris: ["https://client.example.test/callback"],
      grantTypes: ["authorization_code"],
      responseTypes: ["code"],
      applicationType: "web",
      disabled: false,
      skipConsent: true,
      requirePKCE: false,
      createdAt: now,
      updatedAt: now,
    });
    const authorize = await callAuth(
      `/oauth2/authorize?response_type=code&client_id=${encodeURIComponent(clientId)}&redirect_uri=${encodeURIComponent("https://client.example.test/callback")}&scope=openid&state=test-state`,
    );
    expect(authorize.status).toBe(302);
    const loginLocation = authorize.headers.get("location");
    if (!loginLocation) throw new Error("Signed-out authorize request did not redirect to login");
    const oauthQuery = new URL(loginLocation, config.BETTER_AUTH_URL).search.slice(1);
    if (!new URLSearchParams(oauthQuery).has("sig")) {
      throw new Error("Authorize redirect did not sign oauth_query");
    }

    const oidcSignIn = await callAuth("/sign-in/email", {
      body: { email: account.email, password: PASSWORD, oauth_query: oauthQuery },
    });
    expect(oidcSignIn.status).toBe(200);
    expect(await oidcSignIn.json()).toMatchObject({
      twoFactorRedirect: true,
      twoFactorMethods: ["totp"],
    });
    expect(oidcSignIn.headers.get("location")).toBeNull();
    expect(getCookie(oidcSignIn, "session_token")).toBeNull();
    expect(getSetCookie(oidcSignIn, "session_token")).toMatch(/max-age=0/i);

    const blockedOtp = await callAuth("/sign-in/email-otp", {
      body: { email: account.email },
    });
    expect(blockedOtp.status).toBe(403);
    expect(await blockedOtp.json()).toMatchObject({ code: "MFA_EMAIL_OTP_DISABLED" });
    expect(getCookie(blockedOtp, "session_token")).toBeNull();
    expect(warnSpy).toHaveBeenCalledWith(
      expect.objectContaining({ event: "mfa_email_otp_blocked", userId: account.id }),
      "Email OTP sign-in blocked for MFA-enabled account",
    );

    const challengeStart = await callAuth("/sign-in/email", {
      body: { email: account.email, password: PASSWORD },
    });
    expect(challengeStart.status).toBe(200);
    const challengeCookie = getCookie(challengeStart, "two_factor");
    if (!challengeCookie) throw new Error("Password sign-in did not create an MFA challenge");
    expect(getCookie(challengeStart, "session_token")).toBeNull();

    const wrongChallenge = await callAuth("/two-factor/verify-totp", {
      cookie: challengeCookie,
      body: { code: "000000" },
    });
    expect(wrongChallenge.status).toBe(401);
    expect(warnSpy).toHaveBeenCalledWith(
      expect.objectContaining({ event: "mfa_failed", factor: "totp" }),
      "MFA verification failed",
    );

    const validChallenge = await callAuth("/two-factor/verify-totp", {
      cookie: challengeCookie,
      body: { code: await currentTotp(account.id), trustDevice: true },
    });
    expect(validChallenge.status).toBe(200);
    const verifiedCookie = getCookie(validChallenge, "session_token");
    if (!verifiedCookie) throw new Error("Valid TOTP did not establish a session");
    expect(getCookie(validChallenge, "trust_device")).not.toBeNull();
    expect(infoSpy).toHaveBeenCalledWith(
      expect.objectContaining({ event: "mfa_verified", userId: account.id, factor: "totp" }),
      "MFA verified",
    );

    const backupStart = await callAuth("/sign-in/email", {
      body: { email: account.email, password: PASSWORD },
    });
    const backupChallenge = getCookie(backupStart, "two_factor");
    if (!backupChallenge) throw new Error("Backup-code sign-in did not create an MFA challenge");
    const backupSignIn = await callAuth("/two-factor/verify-backup-code", {
      cookie: backupChallenge,
      body: { code: backupCodes[0] },
    });
    expect(backupSignIn.status).toBe(200);
    const backupSession = getCookie(backupSignIn, "session_token");
    if (!backupSession) throw new Error("Backup code did not establish a session");

    const replayStart = await callAuth("/sign-in/email", {
      body: { email: account.email, password: PASSWORD },
    });
    const replayChallenge = getCookie(replayStart, "two_factor");
    const replay = await callAuth("/two-factor/verify-backup-code", {
      cookie: replayChallenge,
      body: { code: backupCodes[0] },
    });
    expect(replay.status).toBe(401);

    const rotatedResponse = await callAuth("/two-factor/generate-backup-codes", {
      cookie: backupSession,
      body: { password: PASSWORD },
    });
    expect(rotatedResponse.status).toBe(200);
    const rotated = await rotatedResponse.json() as { backupCodes: string[] };
    expect(rotated.backupCodes).toHaveLength(10);
    expect(rotated.backupCodes).not.toEqual(backupCodes);
    expect(infoSpy).toHaveBeenCalledWith(
      expect.objectContaining({ event: "mfa_backup_codes_regenerated", userId: account.id }),
      "MFA backup codes regenerated",
    );

    const wrongDisable = await callAuth("/two-factor/disable", {
      cookie: backupSession,
      body: { password: "wrong-password" },
    });
    expect(wrongDisable.status).toBe(400);
    const disabled = await callAuth("/two-factor/disable", {
      cookie: backupSession,
      body: { password: PASSWORD },
    });
    expect(disabled.status).toBe(200);
    expect(infoSpy).toHaveBeenCalledWith(
      expect.objectContaining({ event: "mfa_disabled", userId: account.id }),
      "MFA disabled",
    );
    expect(await db.select().from(twoFactors).where(eq(twoFactors.userId, account.id))).toHaveLength(0);
    userRows = await db.select().from(users).where(eq(users.id, account.id));
    expect(userRows[0]?.twoFactorEnabled).toBe(false);

    const logOutput = JSON.stringify([...infoSpy.mock.calls, ...warnSpy.mock.calls]);
    expect(logOutput).not.toContain(backupCodes[0]!);
    expect(logOutput).not.toContain("totpURI");
  });

  it("enforces optional admin MFA while preserving 401 and non-admin 403 boundaries", async () => {
    const admin = await signUp("mfa-admin");
    const member = await signUp("mfa-member");
    await db.insert(userRoles).values({ userId: admin.id, role: "admin" });

    const app = new Hono();
    app.onError(errorHandler);
    app.route("/api/admin", adminRoutes);
    const previous = config.REQUIRE_ADMIN_MFA;
    config.REQUIRE_ADMIN_MFA = true;
    try {
      const unauthenticated = await app.request("/api/admin/users");
      expect(unauthenticated.status).toBe(401);

      const nonAdmin = await app.request("/api/admin/users", { headers: { cookie: member.cookie } });
      expect(nonAdmin.status).toBe(403);
      expect(await nonAdmin.json()).toMatchObject({ error: { code: "FORBIDDEN" } });

      const blocked = await app.request("/api/admin/users", { headers: { cookie: admin.cookie } });
      expect(blocked.status).toBe(403);
      expect(await blocked.json()).toMatchObject({ error: { code: "MFA_REQUIRED" } });

      await enableTotp(admin.cookie);
      admin.cookie = await verifyEnrollment(admin.id, admin.cookie);
      const allowed = await app.request("/api/admin/users", { headers: { cookie: admin.cookie } });
      expect(allowed.status).toBe(200);
    } finally {
      config.REQUIRE_ADMIN_MFA = previous;
    }
  });

  it("strips only fresh email-verification sessions for MFA users", async () => {
    const anonymous = await signUp("mfa-verify-anonymous");
    const signedIn = await signUp("mfa-verify-signed-in");
    await db.update(users)
      .set({ twoFactorEnabled: true })
      .where(inArray(users.id, [anonymous.id, signedIn.id]));
    const anonymousSignOut = await callAuth("/sign-out", { cookie: anonymous.cookie, body: {} });
    expect(anonymousSignOut.status).toBe(200);

    for (const account of [anonymous, signedIn]) {
      const token = await signJWT(
        { email: account.email.toLowerCase(), userId: account.id },
        config.BETTER_AUTH_SECRET,
        3600,
      );
      const response = await callAuth(`/verify-email?token=${encodeURIComponent(token)}`, {
        cookie: account === signedIn ? signedIn.cookie : null,
      });
      expect(response.status).toBe(200);

      const persisted = await db.select().from(sessions).where(eq(sessions.userId, account.id));
      if (account === anonymous) {
        expect(getCookie(response, "session_token")).toBeNull();
        expect(persisted).toHaveLength(0);
      } else {
        expect(getCookie(response, "session_token")).not.toBeNull();
        expect(persisted).toHaveLength(1);
      }
      const verified = await db.select().from(users).where(eq(users.id, account.id));
      expect(verified[0]?.emailVerified).toBe(true);
    }
  });
});
