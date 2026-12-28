import { describe, it, expect, vi, afterEach } from "vitest";
import { Hono } from "hono";

import type { Role } from "@snc/shared";
import type { AuthEnv } from "../../src/middleware/auth-env.js";
import { makeMockUser, makeMockSession } from "../helpers/auth-fixtures.js";
import { TEST_CONFIG } from "../helpers/test-constants.js";

// ── Test Fixtures ──

const MOCK_USER = makeMockUser();
const MOCK_SESSION = makeMockSession();

// ── Mock Setup ──

/**
 * Build a minimal Hono app with requireRole middleware.
 *
 * - Simulates `requireAuth` having already run by setting user, session,
 *   and roles on context via a preceding middleware.
 * - No DB mock needed — `requireRole` reads roles from context.
 */
const setupRoleApp = async (
  requiredRoles: Role[],
  userRoleValues: Role[],
  options: { readonly requireAdminMfa?: boolean; readonly twoFactorEnabled?: boolean } = {},
): Promise<Hono<AuthEnv>> => {
  vi.doMock("../../src/config.js", () => ({
    config: { ...TEST_CONFIG, REQUIRE_ADMIN_MFA: options.requireAdminMfa === true },
  }));

  const { requireRole } = await import(
    "../../src/middleware/require-role.js"
  );

  const { errorHandler } = await import(
    "../../src/middleware/error-handler.js"
  );

  const app = new Hono<AuthEnv>();
  app.onError(errorHandler);

  // Simulate requireAuth having already run (sets user, session, and roles)
  app.use("*", async (c, next) => {
    c.set("user", makeMockUser({ twoFactorEnabled: options.twoFactorEnabled === true }));
    c.set("session", MOCK_SESSION);
    c.set("roles", userRoleValues);
    await next();
  });

  app.get(
    "/protected",
    requireRole(...requiredRoles),
    (c) => {
      return c.json({ roles: c.get("roles") });
    },
  );

  return app;
};

const setupRoleAppNoUser = async (
  requiredRoles: Role[],
): Promise<Hono<AuthEnv>> => {
  vi.doMock("../../src/config.js", () => ({
    config: { ...TEST_CONFIG, REQUIRE_ADMIN_MFA: false },
  }));

  const { requireRole } = await import(
    "../../src/middleware/require-role.js"
  );

  const { errorHandler } = await import(
    "../../src/middleware/error-handler.js"
  );

  const app = new Hono<AuthEnv>();
  app.onError(errorHandler);

  // No user-setting middleware — simulates requireAuth not having run
  app.get(
    "/protected",
    requireRole(...requiredRoles),
    (c) => c.json({ ok: true }),
  );

  return app;
};

// ── Tests ──

describe("requireRole middleware", () => {
  afterEach(() => {
    vi.resetModules();
  });

  it("passes when user has the required role", async () => {
    const app = await setupRoleApp(
      ["stakeholder"],
      ["stakeholder"],
    );
    const res = await app.request("/protected");
    expect(res.status).toBe(200);
  });

  it("returns 403 when user lacks the required role", async () => {
    const app = await setupRoleApp(
      ["stakeholder"],
      [],
    );
    const res = await app.request("/protected");
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body).toStrictEqual({
      error: {
        code: "FORBIDDEN",
        message: "Insufficient permissions",
      },
    });
  });

  it("passes when user has one of multiple required roles", async () => {
    const app = await setupRoleApp(
      ["stakeholder", "admin"],
      ["stakeholder"],
    );
    const res = await app.request("/protected");
    expect(res.status).toBe(200);
  });

  it("returns 403 when user lacks all of multiple required roles", async () => {
    const app = await setupRoleApp(
      ["stakeholder", "admin"],
      [],
    );
    const res = await app.request("/protected");
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error.code).toBe("FORBIDDEN");
  });

  it("preserves roles on context after passing", async () => {
    const app = await setupRoleApp(
      ["stakeholder"],
      ["stakeholder", "admin"],
    );
    const res = await app.request("/protected");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.roles).toStrictEqual(["stakeholder", "admin"]);
  });

  it("returns 401 when user is not on context", async () => {
    const app = await setupRoleAppNoUser(["stakeholder"]);
    const res = await app.request("/protected");
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error.code).toBe("UNAUTHORIZED");
  });

  it("allows an admin without MFA when the admin policy is disabled", async () => {
    const app = await setupRoleApp(["admin"], ["admin"], { requireAdminMfa: false });

    const res = await app.request("/protected");

    expect(res.status).toBe(200);
  });

  it("refuses an admin without MFA when the admin policy is enabled", async () => {
    const { rootLogger } = await import("../../src/logging/logger.js");
    const warnSpy = vi.spyOn(rootLogger, "warn").mockImplementation(() => {});
    const app = await setupRoleApp(["admin"], ["admin"], { requireAdminMfa: true });

    const res = await app.request("/protected");

    expect(res.status).toBe(403);
    expect(await res.json()).toStrictEqual({
      error: {
        code: "MFA_REQUIRED",
        message: "Two-factor authentication is required for admin access. Enable it in Settings.",
      },
    });
    expect(warnSpy).toHaveBeenCalledWith(
      {
        event: "admin_mfa_required",
        userId: MOCK_USER.id,
        path: "/protected",
        method: "GET",
        ip: null,
      },
      "Admin authorization denied — MFA enrollment required",
    );
  });

  it("allows an enrolled admin when the admin policy is enabled", async () => {
    const app = await setupRoleApp(["admin"], ["admin"], {
      requireAdminMfa: true,
      twoFactorEnabled: true,
    });

    const res = await app.request("/protected");

    expect(res.status).toBe(200);
  });

  it.each([
    [["stakeholder"], ["stakeholder"]],
    [["stakeholder", "admin"], ["stakeholder"]],
    [["stakeholder", "admin"], ["stakeholder", "admin"]],
  ] as const)(
    "keeps stakeholder access on %s with user roles %s when admin MFA is enabled",
    async (requiredRoles, userRoles) => {
      const app = await setupRoleApp([...requiredRoles], [...userRoles], { requireAdminMfa: true });

      const res = await app.request("/protected");

      expect(res.status).toBe(200);
    },
  );

  it("logs authz_denial event via pino when role check fails", async () => {
    const { rootLogger } = await import("../../src/logging/logger.js");
    const warnSpy = vi.spyOn(rootLogger, "warn").mockImplementation(() => {});

    const app = await setupRoleApp(["stakeholder"], []);
    await app.request("/protected");

    expect(warnSpy).toHaveBeenCalledWith(
      {
        event: "authz_denial",
        userId: MOCK_USER.id,
        requiredRoles: ["stakeholder"],
        userRoles: [],
        path: "/protected",
        method: "GET",
        ip: null,
      },
      "Authorization denied — insufficient permissions",
    );
    warnSpy.mockRestore();
  });
});
