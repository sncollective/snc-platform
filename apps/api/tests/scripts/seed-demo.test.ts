import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { describe, expect, it, vi } from "vitest";

import { runDemoSeedCheck } from "../../src/scripts/seed-demo-check.js";

type CheckDatabase = Parameters<typeof runDemoSeedCheck>[0];

const API_ROOT = fileURLToPath(new URL("../../", import.meta.url));

const makeCheckDatabase = (
  adminEmails: readonly string[],
  creatorHandles: readonly string[],
) => {
  const adminWhere = vi.fn().mockResolvedValue(
    adminEmails.map((email) => ({ email })),
  );
  const adminInnerJoin = vi.fn().mockReturnValue({ where: adminWhere });
  const adminFrom = vi.fn().mockReturnValue({ innerJoin: adminInnerJoin });
  const creatorWhere = vi.fn().mockResolvedValue(
    creatorHandles.map((handle) => ({ handle })),
  );
  const creatorFrom = vi.fn().mockReturnValue({ where: creatorWhere });
  const select = vi
    .fn()
    .mockReturnValueOnce({ from: adminFrom })
    .mockReturnValueOnce({ from: creatorFrom });

  return {
    db: { select } as unknown as CheckDatabase,
    select,
  };
};

describe("seed-demo --check", () => {
  it("returns a successful exit code when demo admins and creators exist", async () => {
    const { db, select } = makeCheckDatabase(
      ["admin@snc.demo", "maya@snc.demo"],
      ["maya-chen", "jordan-ellis", "sam-okafor"],
    );
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(runDemoSeedCheck(db)).resolves.toBe(0);
    expect(select).toHaveBeenCalledTimes(2);
    expect(log).toHaveBeenCalledWith(
      "Demo seed check passed. Admin roles and creator profiles are present.",
    );
    expect(error).not.toHaveBeenCalled();
  });

  it("returns a failing exit code and names every missing demo row", async () => {
    const { db } = makeCheckDatabase(
      ["admin@snc.demo"],
      ["maya-chen"],
    );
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

describe("seed-demo production guard", () => {
  it("fails closed through the package script without an explicit opt-in", () => {
    const result = spawnSync("bun", ["run", "seed:demo", "--check"], {
      cwd: API_ROOT,
      encoding: "utf8",
      env: {
        ...process.env,
        NODE_ENV: "production",
        ALLOW_DEMO_SEED: "false",
        DATABASE_URL: "postgres://test:test@localhost:5432/test",
        BETTER_AUTH_SECRET: "test-secret-that-is-at-least-thirty-two-characters",
        SRS_CALLBACK_SECRET: "test-srs-callback-secret-minimum-32-chars",
        GARAGE_ADMIN_TOKEN: "test-garage-admin-token",
        PLAYOUT_CALLBACK_SECRET: "test-playout-callback-secret-minimum-32-chars",
        IMGPROXY_KEY: "test-imgproxy-key",
        IMGPROXY_SALT: "test-imgproxy-salt",
      },
      timeout: 20_000,
    });

    expect(result.error).toBeUndefined();
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      "Error: seed-demo.ts cannot run in production. Set ALLOW_DEMO_SEED=true to override.",
    );
  });
});
