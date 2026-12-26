import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { PgDialect } from "drizzle-orm/pg-core";
import { afterEach, describe, expect, it, vi } from "vitest";

import { creatorProfiles } from "../../src/db/schema/creator.schema.js";
import { users, userRoles } from "../../src/db/schema/user.schema.js";
import { runDemoSeedCheck } from "../../src/scripts/seed-demo-check.js";
import { TEST_SIMULCAST_ENCRYPTION_KEY } from "../helpers/test-constants.js";

type CheckDatabase = Parameters<typeof runDemoSeedCheck>[0];
type QueryCondition = Parameters<PgDialect["sqlToQuery"]>[0];

const API_ROOT = fileURLToPath(new URL("../../", import.meta.url));
const originalArgv = process.argv;

class MockProcessExit extends Error {
  constructor(readonly exitCode: number | string | null | undefined) {
    super(`Mock process.exit(${String(exitCode)})`);
  }
}

const makeCheckDatabase = (
  adminEmails: readonly string[],
  creatorHandles: readonly string[],
) => {
  const conditions: {
    adminJoin?: QueryCondition;
    adminWhere?: QueryCondition;
    creatorWhere?: QueryCondition;
  } = {};
  const adminWhere = vi.fn((condition: QueryCondition) => {
    conditions.adminWhere = condition;
    return Promise.resolve(adminEmails.map((email) => ({ email })));
  });
  const adminInnerJoin = vi.fn((table: unknown, condition: QueryCondition) => {
    conditions.adminJoin = condition;
    return { where: adminWhere };
  });
  const adminFrom = vi.fn().mockReturnValue({ innerJoin: adminInnerJoin });
  const creatorWhere = vi.fn((condition: QueryCondition) => {
    conditions.creatorWhere = condition;
    return Promise.resolve(creatorHandles.map((handle) => ({ handle })));
  });
  const creatorFrom = vi.fn().mockReturnValue({ where: creatorWhere });
  const select = vi
    .fn()
    .mockReturnValueOnce({ from: adminFrom })
    .mockReturnValueOnce({ from: creatorFrom });

  return {
    db: { select } as unknown as CheckDatabase,
    select,
    adminFrom,
    adminInnerJoin,
    creatorFrom,
    conditions,
  };
};

const setupCheckEntrypoint = (runDemoSeedCheck: ReturnType<typeof vi.fn>) => {
  const end = vi.fn().mockResolvedValue(undefined);
  const sql = { end };
  const postgres = vi.fn().mockReturnValue(sql);
  const db = { name: "check-database" };
  const drizzle = vi.fn().mockReturnValue(db);
  const createSeedStorage = vi.fn();

  vi.doMock("postgres", () => ({ default: postgres }));
  vi.doMock("drizzle-orm/postgres-js", () => ({ drizzle }));
  vi.doMock("../../src/scripts/seed-demo-check.js", () => ({
    runDemoSeedCheck,
  }));
  vi.doMock("../../src/scripts/seed-storage.js", () => ({
    createSeedStorage,
    bufferToStream: vi.fn(),
  }));
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("DATABASE_URL", "postgres://test:test@127.0.0.1:54399/test");
  process.argv = [...originalArgv, "--check"];

  const exit = vi.spyOn(process, "exit").mockImplementation((code) => {
    throw new MockProcessExit(code);
  });

  return {
    db,
    sql,
    postgres,
    drizzle,
    runDemoSeedCheck,
    createSeedStorage,
    end,
    exit,
  };
};

afterEach(() => {
  process.argv = originalArgv;
  vi.unstubAllEnvs();
  vi.resetModules();
  vi.doUnmock("postgres");
  vi.doUnmock("drizzle-orm/postgres-js");
  vi.doUnmock("../../src/scripts/seed-demo-check.js");
  vi.doUnmock("../../src/scripts/seed-storage.js");
  vi.restoreAllMocks();
});

describe("seed-demo --check queries", () => {
  it("checks the expected admin roles and creator handles", async () => {
    const {
      db,
      select,
      adminFrom,
      adminInnerJoin,
      creatorFrom,
      conditions,
    } = makeCheckDatabase(
      ["admin@snc.demo", "maya@snc.demo"],
      ["maya-chen", "jordan-ellis", "sam-okafor"],
    );
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(runDemoSeedCheck(db)).resolves.toBe(0);

    expect(select).toHaveBeenCalledTimes(2);
    expect(select).toHaveBeenNthCalledWith(1, { email: users.email });
    expect(select).toHaveBeenNthCalledWith(2, {
      handle: creatorProfiles.handle,
    });
    expect(adminFrom).toHaveBeenCalledWith(users);
    expect(adminInnerJoin).toHaveBeenCalledWith(userRoles, conditions.adminJoin);
    expect(creatorFrom).toHaveBeenCalledWith(creatorProfiles);

    const dialect = new PgDialect();
    const renderCondition = (condition: QueryCondition | undefined) =>
      condition === undefined ? undefined : dialect.sqlToQuery(condition);
    expect(renderCondition(conditions.adminJoin)).toEqual({
      sql: '"user_roles"."user_id" = "users"."id"',
      params: [],
    });
    expect(renderCondition(conditions.adminWhere)).toMatchObject({
      sql: '("users"."email" in ($1, $2) and "user_roles"."role" = $3)',
      params: ["admin@snc.demo", "maya@snc.demo", "admin"],
    });
    expect(renderCondition(conditions.creatorWhere)).toMatchObject({
      sql: '"creator_profiles"."handle" in ($1, $2, $3)',
      params: ["maya-chen", "jordan-ellis", "sam-okafor"],
    });
    expect(log).toHaveBeenCalledWith(
      "Demo seed check passed. Admin roles and creator profiles are present.",
    );
    expect(error).not.toHaveBeenCalled();
  });

  it("returns a failing exit code and names every missing demo row", async () => {
    const { db } = makeCheckDatabase(["admin@snc.demo"], ["maya-chen"]);
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(runDemoSeedCheck(db)).resolves.toBe(1);
    expect(error.mock.calls).toEqual([
      ["Demo seed check failed:"],
      ["  - Missing admin role for maya@snc.demo"],
      ["  - Missing demo creator jordan-ellis"],
      ["  - Missing demo creator sam-okafor"],
    ]);
    expect(log).not.toHaveBeenCalled();
  });
});

describe("seed-demo --check CLI", () => {
  it("runs only the check, closes the connection, and exits 0 on success", async () => {
    const runCheck = vi.fn().mockResolvedValue(0);
    const mocks = setupCheckEntrypoint(runCheck);

    await expect(import("../../src/scripts/seed-demo.js")).rejects.toMatchObject({
      exitCode: 0,
    });

    expect(mocks.postgres).toHaveBeenCalledWith(
      "postgres://test:test@127.0.0.1:54399/test",
    );
    expect(mocks.drizzle).toHaveBeenCalledWith(mocks.sql);
    expect(mocks.runDemoSeedCheck).toHaveBeenCalledWith(mocks.db);
    expect(mocks.createSeedStorage).not.toHaveBeenCalled();
    expect(mocks.end).toHaveBeenCalledWith({ timeout: 5 });
    expect(mocks.exit).toHaveBeenCalledWith(0);
  });

  it("closes the connection and propagates a failed check as exit 1", async () => {
    const runCheck = vi.fn().mockResolvedValue(1);
    const mocks = setupCheckEntrypoint(runCheck);
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(import("../../src/scripts/seed-demo.js")).rejects.toMatchObject({
      exitCode: 1,
    });

    expect(mocks.runDemoSeedCheck).toHaveBeenCalledWith(mocks.db);
    expect(mocks.createSeedStorage).not.toHaveBeenCalled();
    expect(mocks.end).toHaveBeenCalledWith({ timeout: 5 });
    expect(mocks.exit).toHaveBeenCalledWith(1);
    expect(error).not.toHaveBeenCalled();
  });

  it("logs a database error, closes the connection, and exits 1", async () => {
    const failure = new Error("database unavailable");
    const runCheck = vi.fn().mockRejectedValue(failure);
    const mocks = setupCheckEntrypoint(runCheck);
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(import("../../src/scripts/seed-demo.js")).rejects.toMatchObject({
      exitCode: 1,
    });

    expect(error).toHaveBeenCalledWith("Demo seed check error:", failure);
    expect(mocks.runDemoSeedCheck).toHaveBeenCalledWith(mocks.db);
    expect(mocks.createSeedStorage).not.toHaveBeenCalled();
    expect(mocks.end).toHaveBeenCalledWith({ timeout: 5 });
    expect(mocks.exit).toHaveBeenCalledWith(1);
  });
});

describe("seed-demo production guard", () => {
  it.each([
    { scenario: "ALLOW_DEMO_SEED is unset", allowDemoSeed: undefined },
    { scenario: "ALLOW_DEMO_SEED is explicitly false", allowDemoSeed: "false" },
  ])("fails closed when $scenario", ({ allowDemoSeed }) => {
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      NODE_ENV: "production",
      DATABASE_URL: "postgres://test:test@localhost:5432/test",
      BETTER_AUTH_SECRET: "test-secret-that-is-at-least-thirty-two-characters",
      BETTER_AUTH_URL: "https://s-nc.org",
      CORS_ORIGIN: "https://s-nc.org",
      SRS_CALLBACK_SECRET: "test-srs-callback-secret-minimum-32-chars",
      GARAGE_ADMIN_TOKEN: "test-garage-admin-token",
      PLAYOUT_CALLBACK_SECRET: "test-playout-callback-secret-minimum-32-chars",
      // A complete production configuration, so the script reaches its own guard
      // instead of failing at config validation one required variable earlier.
      SIMULCAST_ENCRYPTION_KEY: TEST_SIMULCAST_ENCRYPTION_KEY,
      TUSD_HOOK_SECRET: "test-tusd-hook-secret-minimum-32-chars",
      IMGPROXY_KEY: "test-imgproxy-key",
      IMGPROXY_SALT: "test-imgproxy-salt",
    };
    delete env.ALLOW_DEMO_SEED;
    if (allowDemoSeed !== undefined) env.ALLOW_DEMO_SEED = allowDemoSeed;

    const result = spawnSync("bun", ["run", "seed:demo", "--check"], {
      cwd: API_ROOT,
      encoding: "utf8",
      env,
      timeout: 20_000,
    });

    expect(result.error).toBeUndefined();
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      "Error: seed-demo.ts cannot run in production. Set ALLOW_DEMO_SEED=true to override.",
    );
  });
});
