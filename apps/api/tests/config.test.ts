import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, it, expect, vi } from "vitest";
import { parse as parseDotenv } from "dotenv";

import { parseConfig, ENV_SCHEMA } from "../src/config.js";

import {
  TEST_DATABASE_URL,
  TEST_BETTER_AUTH_SECRET,
  TEST_SIMULCAST_ENCRYPTION_KEY,
} from "./helpers/test-constants.js";

const TEST_STRIPE_SECRET_KEY = "sk_test_mock_key_for_testing_only";
const TEST_STRIPE_WEBHOOK_SECRET = "whsec_mock_webhook_secret_for_testing";
const TEST_PLAYOUT_CALLBACK_SECRET = "test-playout-callback-secret-minimum-32-chars";
const TEST_SRS_CALLBACK_SECRET = "test-srs-callback-secret-minimum-32-chars";
const TEST_GARAGE_ADMIN_TOKEN = "test-garage-admin-token";
const TEST_TUSD_HOOK_SECRET = "test-tusd-hook-secret-minimum-32-chars";

/** The committed template a developer copies to `.env`, parsed the way the API loads it. */
const ENV_TEMPLATE = parseDotenv(
  readFileSync(resolve(import.meta.dirname, "../../../.env.example"), "utf8"),
);

/** Minimal valid env for parseConfig calls in this test file. */
const BASE_ENV = {
  DATABASE_URL: TEST_DATABASE_URL,
  BETTER_AUTH_SECRET: TEST_BETTER_AUTH_SECRET,
  STRIPE_SECRET_KEY: TEST_STRIPE_SECRET_KEY,
  STRIPE_WEBHOOK_SECRET: TEST_STRIPE_WEBHOOK_SECRET,
  // Declared explicitly: SRS_CALLBACK_SECRET is required unless NODE_ENV is
  // "development", so an undeclared environment is not a valid base.
  NODE_ENV: "development",
};

const PRODUCTION_ENV = {
  ...BASE_ENV,
  NODE_ENV: "production",
  CORS_ORIGIN: "https://s-nc.org",
  BETTER_AUTH_URL: "https://s-nc.org",
  GARAGE_ADMIN_TOKEN: TEST_GARAGE_ADMIN_TOKEN,
  PLAYOUT_CALLBACK_SECRET: TEST_PLAYOUT_CALLBACK_SECRET,
  SRS_CALLBACK_SECRET: TEST_SRS_CALLBACK_SECRET,
  SIMULCAST_ENCRYPTION_KEY: TEST_SIMULCAST_ENCRYPTION_KEY,
  TUSD_HOOK_SECRET: TEST_TUSD_HOOK_SECRET,
};

describe("parseConfig", () => {
  it("returns a valid Config when all required vars are set", () => {
    const result = parseConfig(BASE_ENV);

    expect(result).toStrictEqual({
      NODE_ENV: "development",
      LAUNCH_MODE: "full",
      DATABASE_URL: TEST_DATABASE_URL,
      PORT: 3000,
      LOG_LEVEL: "info",
      CORS_ORIGIN: "http://localhost:3080",
      BETTER_AUTH_SECRET: TEST_BETTER_AUTH_SECRET,
      BETTER_AUTH_URL: "http://localhost:3080",
      REQUIRE_ADMIN_MFA: false,
      HIBP_PASSWORD_CHECK_ENABLED: false,
      STORAGE_TYPE: "local",
      STORAGE_LOCAL_DIR: "./uploads",
      S3_REGION: "garage",
      MEDIA_ORIGIN_SIGNED_TTL_SECONDS: 300,
      CLAMAV_PORT: 3310,
      CLAMAV_TIMEOUT_MS: 30_000,
      CLAMAV_MAX_SCAN_BYTES: 26_214_400,
      STRIPE_SECRET_KEY: TEST_STRIPE_SECRET_KEY,
      STRIPE_WEBHOOK_SECRET: TEST_STRIPE_WEBHOOK_SECRET,
      SMTP_PORT: 587,
      EMAIL_FROM: "S/NC <noreply@s-nc.org>",
      STUDIO_FREE_DEMO_ENABLED: true,
      FOUNDER_SUBSCRIPTION_ENABLED: true,
      E2E_DISABLE_WORKERS: false,
      AUTH_RATE_LIMIT_PROFILE: "strict",
      TEST_CONTROL_PROFILE: "disabled",
      FEATURE_SUBSCRIPTION: true,
      FEATURE_MERCH: true,
      FEATURE_BOOKING: true,
      FEATURE_EMISSIONS: true,
      FEATURE_SOCIAL_MASTODON: false,
      MEDIA_TEMP_DIR: "/tmp/snc-media",
      MEDIA_FFMPEG_CONCURRENCY: 2,
      PHOTO_WORKER_ALLOW_INSECURE_HTTP: false,
      PHOTO_WORKER_WALL_SECONDS: 120,
      PHOTO_WORKER_LOCK_TIMEOUT_S: 30,
      FEDERATION_DOMAIN: "s-nc.org",
      FEATURE_FEDERATION: false,
      LIQUIDSOAP_RTMP_URL: "rtmp://snc-liquidsoap:1936/live/stream",
    });
  });

  it.each([
    [undefined, false],
    ["false", false],
    ["true", true],
    ["TRUE", false],
  ])("parses REQUIRE_ADMIN_MFA=%s as %s", (value, expected) => {
    expect(parseConfig({ ...BASE_ENV, REQUIRE_ADMIN_MFA: value }).REQUIRE_ADMIN_MFA).toBe(expected);
  });

  it("keeps admin MFA enforcement opt-in in the environment template", () => {
    expect(ENV_TEMPLATE.REQUIRE_ADMIN_MFA).toBeUndefined();
    expect(parseConfig({ ...ENV_TEMPLATE, ...BASE_ENV }).REQUIRE_ADMIN_MFA).toBe(false);
  });

  it.each([
    [undefined, false],
    ["false", false],
    ["true", true],
    ["TRUE", false],
  ])("parses HIBP_PASSWORD_CHECK_ENABLED=%s as %s", (value, expected) => {
    expect(parseConfig({ ...BASE_ENV, HIBP_PASSWORD_CHECK_ENABLED: value }).HIBP_PASSWORD_CHECK_ENABLED)
      .toBe(expected);
  });

  it("keeps HIBP breached-password screening opt-in in the environment template", () => {
    expect(ENV_TEMPLATE.HIBP_PASSWORD_CHECK_ENABLED).toBeUndefined();
    expect(parseConfig({ ...ENV_TEMPLATE, ...BASE_ENV }).HIBP_PASSWORD_CHECK_ENABLED).toBe(false);
  });

  it("fails closed when the worker URL has no secret", () => {
    expect(() => parseConfig({ ...BASE_ENV, PHOTO_WORKER_URL: "http://127.0.0.1:8787" }))
      .toThrow("PHOTO_WORKER_SECRET");
  });

  it("requires HTTPS in production unless encrypted-LAN HTTP is explicitly enabled", () => {
    const worker = {
      PHOTO_WORKER_URL: "http://10.0.0.8:8787",
      PHOTO_WORKER_SECRET: "photo-worker-secret-that-is-at-least-32-chars",
    };
    expect(() => parseConfig({ ...PRODUCTION_ENV, ...worker })).toThrow("PHOTO_WORKER_URL");
    expect(parseConfig({ ...PRODUCTION_ENV, ...worker, PHOTO_WORKER_ALLOW_INSECURE_HTTP: "true" })
      .PHOTO_WORKER_ALLOW_INSECURE_HTTP).toBe(true);
  });

  it.each([
    "ftp://127.0.0.1:8787/worker",
    "file://localhost/worker",
  ])("rejects non-HTTP local worker protocols: %s", (PHOTO_WORKER_URL) => {
    expect(() => parseConfig({
      ...BASE_ENV,
      PHOTO_WORKER_URL,
      PHOTO_WORKER_SECRET: "photo-worker-secret-that-is-at-least-32-chars",
    })).toThrow("PHOTO_WORKER_URL");
  });

  it("accepts HTTP on bracketed IPv6 loopback outside production", () => {
    expect(parseConfig({
      ...BASE_ENV,
      PHOTO_WORKER_URL: "http://[::1]:8787",
      PHOTO_WORKER_SECRET: "photo-worker-secret-that-is-at-least-32-chars",
    }).PHOTO_WORKER_URL).toBe("http://[::1]:8787");
  });

  it("rejects a worker lock timeout that meets or exceeds its wall deadline", () => {
    expect(() => parseConfig({
      ...BASE_ENV,
      PHOTO_WORKER_WALL_SECONDS: "120",
      PHOTO_WORKER_LOCK_TIMEOUT_S: "120",
    })).toThrow("PHOTO_WORKER_LOCK_TIMEOUT_S");
  });

  it("does not supply a shared Garage admin token outside production", () => {
    expect(parseConfig(BASE_ENV).GARAGE_ADMIN_TOKEN).toBeUndefined();
  });

  it.each(["GARAGE_ADMIN_TOKEN", "PLAYOUT_CALLBACK_SECRET", "TUSD_HOOK_SECRET"] as const)(
    "requires %s at startup in production",
    (name) => {
      expect(() => parseConfig({ ...PRODUCTION_ENV, [name]: undefined })).toThrow(name);
    },
  );

  it.each([
    ["production", "production"],
    ["staging", "staging"],
    ["test", "test"],
    ["unset", undefined],
  ])(
    "refuses to start without SRS_CALLBACK_SECRET when NODE_ENV is %s",
    (_nodeEnv, value) => {
      expect(() => parseConfig({ ...BASE_ENV, NODE_ENV: value })).toThrow(
        "SRS_CALLBACK_SECRET is required unless NODE_ENV=development",
      );
    },
  );

  it("keeps SRS_CALLBACK_SECRET optional in development", () => {
    expect(parseConfig(BASE_ENV).SRS_CALLBACK_SECRET).toBeUndefined();
  });

  it.each(["", "too-short"])(
    "rejects an empty or short SRS_CALLBACK_SECRET in development: %j",
    (secret) => {
      expect(() => parseConfig({ ...BASE_ENV, SRS_CALLBACK_SECRET: secret })).toThrow(
        "SRS_CALLBACK_SECRET",
      );
    },
  );

  it("refuses to load the config module without SRS_CALLBACK_SECRET outside development", async () => {
    vi.resetModules();
    vi.stubEnv("NODE_ENV", "staging");
    vi.stubEnv("SRS_CALLBACK_SECRET", undefined);
    try {
      await expect(import("../src/config.js")).rejects.toThrow(
        "SRS_CALLBACK_SECRET is required unless NODE_ENV=development",
      );
    } finally {
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  });

  it("requires SIMULCAST_ENCRYPTION_KEY at startup in production", () => {
    expect(() => parseConfig({
      ...PRODUCTION_ENV,
      SIMULCAST_ENCRYPTION_KEY: undefined,
    })).toThrow("SIMULCAST_ENCRYPTION_KEY is required when NODE_ENV=production");
  });

  it("allows the non-production simulcast HKDF fallback when the key is absent", () => {
    for (const NODE_ENV of ["development", "test", "staging", undefined]) {
      expect(parseConfig({
        ...BASE_ENV,
        NODE_ENV,
        SRS_CALLBACK_SECRET: TEST_SRS_CALLBACK_SECRET,
      }).SIMULCAST_ENCRYPTION_KEY).toBeUndefined();
    }
  });

  // Empty, malformed, non-canonical, and wrong-length values: an unset key falls back
  // to HKDF outside production, but a set key that is not exactly 32 bytes never does.
  const INVALID_SIMULCAST_KEYS = [
    "",
    "not-a-key",
    "00".repeat(31),
    "00".repeat(33),
    `${"A".repeat(43)}==`,
    `${"A".repeat(42)}B=`,
    `${"A".repeat(42)}B`, // non-canonical trailing bits in the final base64url character
    "g".repeat(64),
  ];

  it.each(INVALID_SIMULCAST_KEYS)(
    "rejects a malformed simulcast key outside production instead of falling back: %j",
    (value) => {
      expect(() => parseConfig({ ...BASE_ENV, SIMULCAST_ENCRYPTION_KEY: value })).toThrow(
        "SIMULCAST_ENCRYPTION_KEY must encode exactly 32 bytes",
      );
    },
  );

  it.each(INVALID_SIMULCAST_KEYS)(
    "rejects a malformed simulcast key in production: %j",
    (value) => {
      expect(() => parseConfig({ ...PRODUCTION_ENV, SIMULCAST_ENCRYPTION_KEY: value })).toThrow(
        "SIMULCAST_ENCRYPTION_KEY",
      );
    },
  );

  it.each([
    TEST_SIMULCAST_ENCRYPTION_KEY,
    Buffer.alloc(32, 7).toString("base64"),
    Buffer.alloc(32, 7).toString("base64url"),
  ])("accepts 32-byte simulcast keys in supported encodings", (value) => {
    expect(parseConfig({ ...BASE_ENV, SIMULCAST_ENCRYPTION_KEY: value }).SIMULCAST_ENCRYPTION_KEY)
      .toBe(value);
  });

  // ── Founder supporter runtime toggle ──

  it("enables Founder supporter checkout by default and honours an explicit false", () => {
    expect(parseConfig(BASE_ENV).FOUNDER_SUBSCRIPTION_ENABLED).toBe(true);
    expect(parseConfig({ ...BASE_ENV, FOUNDER_SUBSCRIPTION_ENABLED: "false" }).FOUNDER_SUBSCRIPTION_ENABLED).toBe(false);
    // Same transformer as the other boolean flags: anything but "true" is off.
    expect(parseConfig({ ...BASE_ENV, FOUNDER_SUBSCRIPTION_ENABLED: "1" }).FOUNDER_SUBSCRIPTION_ENABLED).toBe(false);
  });

  // ── E2E worker switch ──

  it("keeps background workers on by default and only E2E_DISABLE_WORKERS=true turns them off", () => {
    expect(parseConfig(BASE_ENV).E2E_DISABLE_WORKERS).toBe(false);
    expect(parseConfig({ ...BASE_ENV, E2E_DISABLE_WORKERS: "true" }).E2E_DISABLE_WORKERS).toBe(true);
    expect(parseConfig({ ...BASE_ENV, E2E_DISABLE_WORKERS: "TRUE" }).E2E_DISABLE_WORKERS).toBe(false);
    // The switch is plain config in production too: the gate that ignores it lives where the
    // workers start, so a production parse never fails on it.
    expect(parseConfig(PRODUCTION_ENV).E2E_DISABLE_WORKERS).toBe(false);
  });

  // ── Bandsintown ──

  it("leaves both Bandsintown settings optional in every environment", () => {
    for (const env of [BASE_ENV, PRODUCTION_ENV]) {
      expect(parseConfig(env).BANDSINTOWN_APP_ID).toBeUndefined();
      expect(parseConfig(env).BANDSINTOWN_ENCRYPTION_KEY).toBeUndefined();
    }
  });

  it("accepts a Bandsintown app id and a 32-byte dedicated key", () => {
    for (const value of [
      TEST_SIMULCAST_ENCRYPTION_KEY,
      Buffer.alloc(32, 9).toString("base64"),
      Buffer.alloc(32, 9).toString("base64url"),
    ]) {
      const result = parseConfig({ ...PRODUCTION_ENV, BANDSINTOWN_APP_ID: "platform-app-id", BANDSINTOWN_ENCRYPTION_KEY: value });
      expect(result.BANDSINTOWN_APP_ID).toBe("platform-app-id");
      expect(result.BANDSINTOWN_ENCRYPTION_KEY).toBe(value);
    }
  });

  it("rejects an empty Bandsintown app id", () => {
    expect(() => parseConfig({ ...BASE_ENV, BANDSINTOWN_APP_ID: "" })).toThrow();
  });

  it.each(INVALID_SIMULCAST_KEYS)(
    "rejects a malformed Bandsintown key naming only its own variable: %j",
    (value) => {
      let message = "";
      try {
        parseConfig({ ...BASE_ENV, BANDSINTOWN_ENCRYPTION_KEY: value });
      } catch (error) {
        message = error instanceof Error ? error.message : String(error);
      }
      expect(message).toContain("BANDSINTOWN_ENCRYPTION_KEY must encode exactly 32 bytes");
      expect(message).not.toContain("SIMULCAST_ENCRYPTION_KEY");
    },
  );

  it("accepts the explicitly configured production service secrets", () => {
    const result = parseConfig(PRODUCTION_ENV);

    expect(result.GARAGE_ADMIN_TOKEN).toBe(TEST_GARAGE_ADMIN_TOKEN);
    expect(result.PLAYOUT_CALLBACK_SECRET).toBe(TEST_PLAYOUT_CALLBACK_SECRET);
    expect(result.SRS_CALLBACK_SECRET).toBe(TEST_SRS_CALLBACK_SECRET);
  });

  it.each([
    {},
    { IMGPROXY_KEY: "11".repeat(32) },
    { IMGPROXY_SALT: "22".repeat(32) },
  ])("requires both imgproxy signing values in production: %o", (signing) => {
    expect(() => parseConfig({
      ...PRODUCTION_ENV,
      IMGPROXY_URL: "https://images.example.test",
      ...signing,
    })).toThrow(/IMGPROXY_(KEY|SALT)/);
  });

  it("accepts a production imgproxy with both signing values", () => {
    const result = parseConfig({
      ...PRODUCTION_ENV,
      IMGPROXY_URL: "https://images.example.test",
      IMGPROXY_KEY: "11".repeat(32),
      IMGPROXY_SALT: "22".repeat(32),
    });

    expect(result.IMGPROXY_KEY).toBe("11".repeat(32));
    expect(result.IMGPROXY_SALT).toBe("22".repeat(32));
  });

  it("does not require imgproxy signing values when production imgproxy is disabled", () => {
    expect(() => parseConfig(PRODUCTION_ENV)).not.toThrow();
  });

  it("throws ZodError when DATABASE_URL is missing", () => {
    expect(() =>
      parseConfig({ ...BASE_ENV, DATABASE_URL: undefined }),
    ).toThrow("DATABASE_URL");
  });

  it("throws ZodError when DATABASE_URL is empty", () => {
    expect(() =>
      parseConfig({ ...BASE_ENV, DATABASE_URL: "" }),
    ).toThrow();
  });

  it("coerces PORT string to number", () => {
    const result = parseConfig({ ...BASE_ENV, PORT: "4000" });

    expect(result.PORT).toBe(4000);
  });

  it("applies default PORT when omitted", () => {
    const result = parseConfig(BASE_ENV);

    expect(result.PORT).toBe(3000);
  });

  it("applies default CORS_ORIGIN when omitted", () => {
    const result = parseConfig(BASE_ENV);

    expect(result.CORS_ORIGIN).toBe("http://localhost:3080");
  });

  it("accepts custom CORS_ORIGIN", () => {
    const result = parseConfig({
      ...BASE_ENV,
      CORS_ORIGIN: "https://example.com",
    });

    expect(result.CORS_ORIGIN).toBe("https://example.com");
  });

  it("throws ZodError when BETTER_AUTH_SECRET is missing", () => {
    expect(() =>
      parseConfig({ ...BASE_ENV, BETTER_AUTH_SECRET: undefined }),
    ).toThrow("BETTER_AUTH_SECRET");
  });

  it("throws ZodError when BETTER_AUTH_SECRET is shorter than 32 characters", () => {
    expect(() =>
      parseConfig({ ...BASE_ENV, BETTER_AUTH_SECRET: "too-short" }),
    ).toThrow();
  });

  it("applies default BETTER_AUTH_URL when omitted", () => {
    const result = parseConfig(BASE_ENV);

    expect(result.BETTER_AUTH_URL).toBe("http://localhost:3080");
  });

  it("accepts custom BETTER_AUTH_URL", () => {
    const result = parseConfig({
      ...BASE_ENV,
      BETTER_AUTH_URL: "https://auth.example.com",
    });

    expect(result.BETTER_AUTH_URL).toBe("https://auth.example.com");
  });

  it("throws ZodError when BETTER_AUTH_URL is not a valid URL", () => {
    expect(() =>
      parseConfig({ ...BASE_ENV, BETTER_AUTH_URL: "not-a-url" }),
    ).toThrow();
  });

  it("applies default STORAGE_TYPE when omitted", () => {
    const result = parseConfig(BASE_ENV);

    expect(result.STORAGE_TYPE).toBe("local");
  });

  it("accepts STORAGE_TYPE 'local'", () => {
    const result = parseConfig({ ...BASE_ENV, STORAGE_TYPE: "local" });

    expect(result.STORAGE_TYPE).toBe("local");
  });

  it("throws ZodError when STORAGE_TYPE is invalid", () => {
    expect(() =>
      parseConfig({ ...BASE_ENV, STORAGE_TYPE: "gcs" }),
    ).toThrow();
  });

  it("accepts STORAGE_TYPE of 's3'", () => {
    const result = parseConfig({ ...BASE_ENV, STORAGE_TYPE: "s3" });
    expect(result.STORAGE_TYPE).toBe("s3");
  });

  it("applies default STORAGE_LOCAL_DIR when omitted", () => {
    const result = parseConfig(BASE_ENV);

    expect(result.STORAGE_LOCAL_DIR).toBe("./uploads");
  });

  it("accepts custom STORAGE_LOCAL_DIR", () => {
    const result = parseConfig({
      ...BASE_ENV,
      STORAGE_LOCAL_DIR: "/tmp/custom-uploads",
    });

    expect(result.STORAGE_LOCAL_DIR).toBe("/tmp/custom-uploads");
  });

  it("accepts config when STRIPE_SECRET_KEY is missing", () => {
    const result = parseConfig({ ...BASE_ENV, STRIPE_SECRET_KEY: undefined });

    expect(result.STRIPE_SECRET_KEY).toBeUndefined();
  });

  it("accepts config when STRIPE_WEBHOOK_SECRET is missing", () => {
    const result = parseConfig({ ...BASE_ENV, STRIPE_WEBHOOK_SECRET: undefined });

    expect(result.STRIPE_WEBHOOK_SECRET).toBeUndefined();
  });

  it("accepts config when SEAFILE_OIDC_CLIENT_ID is missing", () => {
    const result = parseConfig(BASE_ENV);

    expect(result.SEAFILE_OIDC_CLIENT_ID).toBeUndefined();
  });

  it("accepts config with SEAFILE_OIDC_CLIENT_ID set", () => {
    const result = parseConfig({
      ...BASE_ENV,
      SEAFILE_OIDC_CLIENT_ID: "seafile-client-id",
    });

    expect(result.SEAFILE_OIDC_CLIENT_ID).toBe("seafile-client-id");
  });

  it("accepts config with both Seafile OIDC client ID and secret", () => {
    const result = parseConfig({
      ...BASE_ENV,
      SEAFILE_OIDC_CLIENT_ID: "seafile-client-id",
      SEAFILE_OIDC_CLIENT_SECRET:
        "a-secret-that-is-at-least-thirty-two-chars",
    });

    expect(result.SEAFILE_OIDC_CLIENT_ID).toBe("seafile-client-id");
    expect(result.SEAFILE_OIDC_CLIENT_SECRET).toBe(
      "a-secret-that-is-at-least-thirty-two-chars",
    );
  });

  it("throws ZodError when SEAFILE_OIDC_CLIENT_SECRET is shorter than 32 chars", () => {
    expect(() =>
      parseConfig({
        ...BASE_ENV,
        SEAFILE_OIDC_CLIENT_SECRET: "too-short",
      }),
    ).toThrow();
  });

  it("applies default LOG_LEVEL when omitted", () => {
    const result = parseConfig(BASE_ENV);
    expect(result.LOG_LEVEL).toBe("info");
  });

  it("accepts custom LOG_LEVEL", () => {
    const result = parseConfig({ ...BASE_ENV, LOG_LEVEL: "debug" });
    expect(result.LOG_LEVEL).toBe("debug");
  });

  it("keeps the auth limiter profile strict by default", () => {
    const result = parseConfig(BASE_ENV);

    expect(result.AUTH_RATE_LIMIT_PROFILE).toBe("strict");
  });

  it("accepts the explicit e2e auth limiter profile", () => {
    const result = parseConfig({ ...BASE_ENV, AUTH_RATE_LIMIT_PROFILE: "e2e" });

    expect(result.AUTH_RATE_LIMIT_PROFILE).toBe("e2e");
  });

  it("refuses the e2e auth limiter profile when NODE_ENV=production", () => {
    // The profile relaxes the auth and scoped abuse limiters to 1,000 per minute;
    // production must stay strict rather than rely on a deployment convention.
    expect(() =>
      parseConfig({ ...PRODUCTION_ENV, AUTH_RATE_LIMIT_PROFILE: "e2e" }),
    ).toThrow("AUTH_RATE_LIMIT_PROFILE");
  });

  it("keeps the auth limiter profile strict in production by default", () => {
    expect(parseConfig(PRODUCTION_ENV).AUTH_RATE_LIMIT_PROFILE).toBe("strict");
  });

  it("does not relax auth limits from a broad staging environment alone", () => {
    const result = parseConfig({
      ...BASE_ENV,
      NODE_ENV: "staging",
      SRS_CALLBACK_SECRET: TEST_SRS_CALLBACK_SECRET,
    });

    expect(result.AUTH_RATE_LIMIT_PROFILE).toBe("strict");
  });

  it("throws ZodError when AUTH_RATE_LIMIT_PROFILE is invalid", () => {
    expect(() =>
      parseConfig({ ...BASE_ENV, AUTH_RATE_LIMIT_PROFILE: "staging" }),
    ).toThrow();
  });

  it("keeps the test-control profile disabled by default", () => {
    const result = parseConfig(BASE_ENV);

    expect(result.TEST_CONTROL_PROFILE).toBe("disabled");
  });

  it("accepts the explicit e2e test-control profile", () => {
    const result = parseConfig({ ...BASE_ENV, TEST_CONTROL_PROFILE: "e2e" });

    expect(result.TEST_CONTROL_PROFILE).toBe("e2e");
  });

  it("refuses the e2e test-control profile when NODE_ENV=production", () => {
    expect(() =>
      parseConfig({ ...PRODUCTION_ENV, TEST_CONTROL_PROFILE: "e2e" }),
    ).toThrow("TEST_CONTROL_PROFILE=e2e is forbidden when NODE_ENV=production");
  });

  it.each([
    "http://localhost:3080",
    "http://127.0.0.1:3080",
    "http://[::1]:3080",
  ])("refuses a loopback BETTER_AUTH_URL in production: %s", (BETTER_AUTH_URL) => {
    expect(() => parseConfig({ ...PRODUCTION_ENV, BETTER_AUTH_URL }))
      .toThrow("BETTER_AUTH_URL must not use a loopback origin when NODE_ENV=production");
  });

  it("checks every comma-separated CORS origin for loopback hosts in production", () => {
    for (const loopback of ["https://localhost:3080", "http://127.0.0.1:3080"]) {
      expect(() => parseConfig({
        ...PRODUCTION_ENV,
        CORS_ORIGIN: `https://s-nc.org, ${loopback}`,
      })).toThrow("CORS_ORIGIN must not use a loopback origin when NODE_ENV=production");
    }

    expect(parseConfig({
      ...PRODUCTION_ENV,
      CORS_ORIGIN: "https://s-nc.org, https://s-nc.tv",
    }).CORS_ORIGIN).toBe("https://s-nc.org, https://s-nc.tv");
  });

  it("defaults the API to the full launch surface", () => {
    expect(parseConfig(BASE_ENV).LAUNCH_MODE).toBe("full");
    expect(parseConfig(PRODUCTION_ENV).LAUNCH_MODE).toBe("full");
  });

  it("accepts minimal launch mode explicitly and rejects unknown modes", () => {
    expect(parseConfig({ ...PRODUCTION_ENV, LAUNCH_MODE: "minimal" }).LAUNCH_MODE).toBe("minimal");
    expect(() => parseConfig({ ...BASE_ENV, LAUNCH_MODE: "Minimal" })).toThrow();
  });

  it("throws ZodError when TEST_CONTROL_PROFILE is invalid", () => {
    expect(() =>
      parseConfig({ ...BASE_ENV, TEST_CONTROL_PROFILE: "production" }),
    ).toThrow();
  });

  it("accepts a sufficiently long test-control secret", () => {
    const result = parseConfig({
      ...BASE_ENV,
      TEST_CONTROL_SECRET: "test-control-secret-minimum-32-chars",
    });

    expect(result.TEST_CONTROL_SECRET).toBe("test-control-secret-minimum-32-chars");
  });

  it("throws ZodError when TEST_CONTROL_SECRET is too short", () => {
    expect(() =>
      parseConfig({ ...BASE_ENV, TEST_CONTROL_SECRET: "too-short" }),
    ).toThrow();
  });

  it("throws ZodError when LOG_LEVEL is invalid", () => {
    expect(() =>
      parseConfig({ ...BASE_ENV, LOG_LEVEL: "verbose" }),
    ).toThrow();
  });
});

describe("committed env template", () => {
  it("is a complete development configuration with imgproxy on and unsigned", () => {
    // The auth secret is the one value scripts/dev/ensure-env.sh mints on a
    // fresh copy; every other value comes straight from the template.
    const result = parseConfig({
      ...ENV_TEMPLATE,
      NODE_ENV: "development",
      BETTER_AUTH_SECRET: TEST_BETTER_AUTH_SECRET,
    });

    expect(result.IMGPROXY_URL).toBe("http://localhost:8081");
    expect(result.IMGPROXY_KEY).toBeUndefined();
    expect(result.IMGPROXY_SALT).toBeUndefined();
    // The simulcast key stays commented out: development runs on the HKDF fallback.
    expect(result.SIMULCAST_ENCRYPTION_KEY).toBeUndefined();
    // Both Bandsintown settings stay commented out too: per-artist keys are the default path.
    expect(result.BANDSINTOWN_APP_ID).toBeUndefined();
    expect(result.BANDSINTOWN_ENCRYPTION_KEY).toBeUndefined();
  });
});
