import { z } from "zod";
import type { FeatureFlags } from "@snc/shared";

import { decodeBandsintownEncryptionKey } from "./lib/bandsintown-crypto.js";
import { decodeSimulcastEncryptionKey } from "./lib/simulcast-crypto.js";

// ── Private Helpers ──

const booleanFlag = z
  .string()
  .default("true")
  .transform((v) => v === "true");

const optionalNonBlankString = z.preprocess(
  (value) => typeof value === "string" && value.trim() === "" ? undefined : value,
  z.string().min(1).optional(),
);
const optionalEmail = z.preprocess(
  (value) => typeof value === "string" && value.trim() === "" ? undefined : value,
  z.string().email().optional(),
);
const optionalClamAvHost = z.preprocess(
  (value) => typeof value === "string" && value.trim() === "" ? undefined : value,
  z.string().regex(/^\S+$/, "CLAMAV_HOST must not contain whitespace or control characters").optional(),
);
const optionalMediaOriginUrl = z.preprocess(
  (value) => typeof value === "string" && value.trim() === "" ? undefined : value,
  z.string().url().superRefine((value, ctx) => {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      ctx.addIssue({ code: "custom", message: "MEDIA_ORIGIN_URL must use HTTP or HTTPS" });
    }
    if (url.username || url.password) {
      ctx.addIssue({ code: "custom", message: "MEDIA_ORIGIN_URL must not contain credentials" });
    }
    if (url.pathname !== "/" || url.search || url.hash) {
      ctx.addIssue({ code: "custom", message: "MEDIA_ORIGIN_URL must be an origin without a path, query, or hash" });
    }
  }).transform((value) => new URL(value).origin).optional(),
);

interface StartupWarningLogger {
  warn(context: { event: string }, message: string): void;
}

const isLoopbackUrl = (raw: string): boolean => {
  try {
    const hostname = new URL(raw).hostname;
    return hostname === "localhost"
      || hostname.endsWith(".localhost")
      || hostname === "::1"
      || hostname === "[::1]"
      || hostname.startsWith("127.");
  } catch {
    return false;
  }
};

// ── Public Types ──

export const ENV_SCHEMA = z.object({
  NODE_ENV: z.string().optional(),
  LAUNCH_MODE: z.enum(["full", "minimal"]).default("full"),
  DATABASE_URL: z.string().min(1),
  PORT: z.coerce.number().int().default(3000),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),
  CORS_ORIGIN: z.string().default("http://localhost:3080"),
  BETTER_AUTH_SECRET: z.string().min(32),
  // Optional independent key for the 24-month pseudonymous privacy-request log.
  PRIVACY_LOG_HMAC_KEY: z.string().min(32).optional(),
  BETTER_AUTH_URL: z.string().url().default("http://localhost:3080"),
  // Optional platform-admin enrollment policy. TOTP endpoints and Settings stay reachable.
  REQUIRE_ADMIN_MFA: z
    .string()
    .default("false")
    .transform((value) => value === "true"),
  // Optional HIBP k-anonymity screening for credential creation and replacement.
  HIBP_PASSWORD_CHECK_ENABLED: z
    .string()
    .default("false")
    .transform((v) => v === "true"),
  STORAGE_TYPE: z.enum(["local", "s3"]).default("local"),
  STORAGE_LOCAL_DIR: z.string().default("./uploads"),
  // S3-compatible storage (required when STORAGE_TYPE is "s3")
  S3_ENDPOINT: z.string().url().optional(),
  S3_REGION: z.string().default("garage"),
  S3_BUCKET: z.string().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  // Optional isolated origin for short-lived presigned raw-media reads.
  MEDIA_ORIGIN_URL: optionalMediaOriginUrl,
  MEDIA_ORIGIN_SIGNED_TTL_SECONDS: z.coerce.number().int().min(30).max(3600).default(300),
  // Optional ClamAV daemon; scanning is disabled when CLAMAV_HOST is unset.
  CLAMAV_HOST: optionalClamAvHost,
  CLAMAV_PORT: z.coerce.number().int().min(1).max(65535).default(3310),
  CLAMAV_TIMEOUT_MS: z.coerce.number().int().min(1000).max(300_000).default(30_000),
  // Stock clamd StreamMaxLength is 25 MiB; keep this limit at or below the daemon's.
  CLAMAV_MAX_SCAN_BYTES: z.coerce.number().int().min(1024).default(26_214_400),
  // Garage admin token — authorizes POST /v2/CleanupIncompleteUploads on :3903.
  // No shared fallback: development must opt into its local value explicitly.
  GARAGE_ADMIN_TOKEN: z.string().min(1).optional(),
  // imgproxy (optional — image proxy disabled when IMGPROXY_URL absent).
  // Production signing keys are required whenever the proxy is enabled.
  IMGPROXY_URL: z.string().url().optional(),
  IMGPROXY_KEY: z.string().optional(),
  IMGPROXY_SALT: z.string().optional(),
  // Phase 7: Stripe (optional — API returns 503 BILLING_NOT_CONFIGURED when absent)
  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),
  // Phase 8: Shopify (optional — API returns 503 MERCH_NOT_CONFIGURED when absent)
  SHOPIFY_STORE_DOMAIN: z.string().optional(),
  SHOPIFY_STOREFRONT_TOKEN: z.string().optional(),
  // Seafile OIDC (optional — OIDC provider inactive when absent)
  SEAFILE_OIDC_CLIENT_ID: z.string().optional(),
  SEAFILE_OIDC_CLIENT_SECRET: z.string().min(32).optional(),
  // SMTP (optional — email features degrade gracefully when absent)
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().default(587),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  EMAIL_FROM: z.string().default("S/NC <noreply@s-nc.org>"),
  // Complete physical postal address included in commercial email footers when configured.
  ORGANIZATION_POSTAL_ADDRESS: z.string().trim().min(1).optional(),
  STUDIO_INQUIRY_EMAIL: z.string().email().optional(),
  // Optional registered DMCA agent; all three statutory fields are required together.
  DMCA_AGENT_NAME: optionalNonBlankString,
  DMCA_AGENT_EMAIL: optionalEmail,
  DMCA_AGENT_ADDRESS: optionalNonBlankString,
  DMCA_AGENT_PHONE: optionalNonBlankString,
  STUDIO_FREE_DEMO_ENABLED: booleanFlag,
  // Founder Supporter checkout is a runtime switch, not a feature flag: the config endpoint
  // stays mounted and reports `enabled: false` so the web reverts to fixed plans without a
  // rebuild. Existing Founders keep their badge and preference editor either way.
  FOUNDER_SUBSCRIPTION_ENABLED: booleanFlag,
  // Skip pg-boss workers and Liquidsoap playout startup. Honoured only under the e2e
  // test-control profile outside production (see index.ts); everywhere else it is ignored.
  E2E_DISABLE_WORKERS: z
    .string()
    .default("false")
    .transform((v) => v === "true"),
  // Social Login — Google
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  // Social Login — Apple
  APPLE_CLIENT_ID: z.string().optional(),
  APPLE_CLIENT_SECRET: z.string().optional(),
  // Social Login — Twitch (login only — basic profile scopes)
  TWITCH_CLIENT_ID: z.string().optional(),
  TWITCH_CLIENT_SECRET: z.string().optional(),
  // Social Login — Mastodon (custom per-instance OAuth, opt-in on every environment)
  FEATURE_SOCIAL_MASTODON: z
    .string()
    .default("false")
    .transform((v) => v === "true"),
  MASTODON_REDIRECT_URI: z.string().url().optional(),
  // Auth rate-limit profile. Default stays production-strict; e2e must opt in explicitly.
  AUTH_RATE_LIMIT_PROFILE: z.enum(["strict", "e2e"]).default("strict"),
  // E2E-only test-control surface. Default fail-closed; production also refuses to mount it.
  TEST_CONTROL_PROFILE: z.enum(["disabled", "e2e"]).default("disabled"),
  TEST_CONTROL_SECRET: z.string().min(32).optional(),
  // YouTube streaming connect (separate from Google sign-in)
  YOUTUBE_CLIENT_ID: z.string().optional(),
  YOUTUBE_CLIENT_SECRET: z.string().optional(),
  // Feature flags (default ON — set "false" to disable a domain)
  FEATURE_SUBSCRIPTION: booleanFlag,
  FEATURE_MERCH: booleanFlag,
  FEATURE_BOOKING: booleanFlag,
  FEATURE_EMISSIONS: booleanFlag,
  // SRS streaming server (optional — API returns 503 STREAMING_NOT_CONFIGURED when absent)
  SRS_API_URL: z.string().url().optional(),
  SRS_HLS_URL: z.string().url().optional(),
  PLAYOUT_STREAM_KEY: z.string().min(1).optional(),
  SRS_CALLBACK_SECRET: z.string().min(32).optional(),
  PLAYOUT_CALLBACK_SECRET: z.string().min(32).optional(),
  // Third-party simulcast credentials: dedicated AES-256 key, required in production.
  SIMULCAST_ENCRYPTION_KEY: z.string().superRefine((value, ctx) => {
    try {
      decodeSimulcastEncryptionKey(value);
    } catch {
      ctx.addIssue({
        code: "custom",
        message: "SIMULCAST_ENCRYPTION_KEY must encode exactly 32 bytes as hex or canonical base64/base64url",
      });
    }
  }).optional(),
  // Bandsintown public API (optional). A creator's own API key, stored encrypted, takes
  // precedence; BANDSINTOWN_APP_ID is the zero-config fallback for creators without one.
  BANDSINTOWN_APP_ID: z.string().min(1).optional(),
  // Dedicated AES-256 key for stored Bandsintown API keys. Unset, the API derives one from
  // SIMULCAST_ENCRYPTION_KEY (production) or BETTER_AUTH_SECRET, so rotating that secret
  // invalidates every stored Bandsintown key.
  BANDSINTOWN_ENCRYPTION_KEY: z.string().superRefine((value, ctx) => {
    try {
      decodeBandsintownEncryptionKey(value);
    } catch {
      ctx.addIssue({
        code: "custom",
        message: "BANDSINTOWN_ENCRYPTION_KEY must encode exactly 32 bytes as hex or canonical base64/base64url",
      });
    }
  }).optional(),
  // Shared secret tusd appends to its hook URL (`?secret=`); required in production.
  TUSD_HOOK_SECRET: z.string().min(32).optional(),
  LIQUIDSOAP_API_URL: z.string().url().optional(),
  LIQUIDSOAP_RTMP_URL: z.string().default("rtmp://snc-liquidsoap:1936/live/stream"),
  LIQUIDSOAP_CONFIG_DIR: z.string().optional(),
  LIQUIDSOAP_CALLBACK_HOST: z.string().optional(),
  LIQUIDSOAP_CALLBACK_PORT: z.string().optional(),
  SRS_RTMP_HOST: z.string().optional(),
  // Media processing
  MEDIA_TEMP_DIR: z.string().default("/tmp/snc-media"),
  MEDIA_FFMPEG_CONCURRENCY: z.coerce.number().int().min(1).default(2),
  // Authenticated API-to-LXC photo-treatment bridge (optional until configured).
  PHOTO_WORKER_URL: z.string().url().optional(),
  PHOTO_WORKER_SECRET: z.string().min(32).optional(),
  PHOTO_WORKER_ALLOW_INSECURE_HTTP: z.string().default("false").transform((value) => value === "true"),
  PHOTO_WORKER_WALL_SECONDS: z.coerce.number().int().min(10).max(600).default(120),
  PHOTO_WORKER_LOCK_TIMEOUT_S: z.coerce.number().int().min(0).max(300).default(30),
  // Phase 11: ActivityPub federation (off by default — domain must be configured)
  FEDERATION_DOMAIN: z.string().min(1).default("s-nc.org"),
  FEATURE_FEDERATION: z
    .string()
    .default("false")
    .transform((v) => v === "true"),
}).superRefine((cfg, ctx) => {
  const dmcaFields = [
    "DMCA_AGENT_NAME",
    "DMCA_AGENT_EMAIL",
    "DMCA_AGENT_ADDRESS",
    "DMCA_AGENT_PHONE",
  ] as const;
  if (dmcaFields.some((name) => cfg[name] !== undefined)) {
    for (const name of ["DMCA_AGENT_NAME", "DMCA_AGENT_EMAIL", "DMCA_AGENT_ADDRESS"] as const) {
      if (cfg[name] === undefined) {
        ctx.addIssue({
          code: "custom",
          path: [name],
          message: `${name} is required when any DMCA_AGENT_* variable is set`,
        });
      }
    }
  }

  if (cfg.MEDIA_ORIGIN_URL) {
    if (cfg.STORAGE_TYPE !== "s3") {
      ctx.addIssue({
        code: "custom",
        path: ["MEDIA_ORIGIN_URL"],
        message: "MEDIA_ORIGIN_URL requires STORAGE_TYPE=s3",
      });
    }
    const mediaOrigin = new URL(cfg.MEDIA_ORIGIN_URL);
    if (mediaOrigin.origin === new URL(cfg.BETTER_AUTH_URL).origin) {
      ctx.addIssue({
        code: "custom",
        path: ["MEDIA_ORIGIN_URL"],
        message: "MEDIA_ORIGIN_URL must be a distinct origin from BETTER_AUTH_URL",
      });
    }
    if (cfg.NODE_ENV === "production"
      && (mediaOrigin.protocol !== "https:" || isLoopbackUrl(cfg.MEDIA_ORIGIN_URL))) {
      ctx.addIssue({
        code: "custom",
        path: ["MEDIA_ORIGIN_URL"],
        message: "MEDIA_ORIGIN_URL requires a non-loopback HTTPS origin in production",
      });
    }
  }

  if (cfg.PHOTO_WORKER_URL && !cfg.PHOTO_WORKER_SECRET) {
    ctx.addIssue({
      code: "custom",
      path: ["PHOTO_WORKER_SECRET"],
      message: "PHOTO_WORKER_SECRET is required when PHOTO_WORKER_URL is set",
    });
  }
  if (cfg.PHOTO_WORKER_LOCK_TIMEOUT_S >= cfg.PHOTO_WORKER_WALL_SECONDS) {
    ctx.addIssue({
      code: "custom",
      path: ["PHOTO_WORKER_LOCK_TIMEOUT_S"],
      message: "PHOTO_WORKER_LOCK_TIMEOUT_S must be less than PHOTO_WORKER_WALL_SECONDS",
    });
  }
  if (cfg.PHOTO_WORKER_URL) {
    const workerUrl = new URL(cfg.PHOTO_WORKER_URL);
    const localHttp = workerUrl.protocol === "http:"
      && ["127.0.0.1", "localhost", "::1", "[::1]"].includes(workerUrl.hostname)
      && cfg.NODE_ENV !== "production";
    if (workerUrl.protocol !== "https:" && !localHttp
      && !(cfg.NODE_ENV === "production" && cfg.PHOTO_WORKER_ALLOW_INSECURE_HTTP
        && workerUrl.protocol === "http:")) {
      ctx.addIssue({
        code: "custom",
        path: ["PHOTO_WORKER_URL"],
        message: "PHOTO_WORKER_URL requires HTTPS except local development or an explicit encrypted-LAN HTTP opt-in",
      });
    }
  }

  // SRS callback authentication fails open only in development, so this gate
  // keys on "not development" rather than on production like the two below:
  // an unset NODE_ENV (the default under node and bun), `staging` and `test`
  // all refuse to start without the secret.
  if (cfg.NODE_ENV !== "development" && !cfg.SRS_CALLBACK_SECRET) {
    ctx.addIssue({
      code: "custom",
      path: ["SRS_CALLBACK_SECRET"],
      message: "SRS_CALLBACK_SECRET is required unless NODE_ENV=development",
    });
  }

  if (cfg.NODE_ENV !== "production") return;

  if (cfg.AUTH_RATE_LIMIT_PROFILE === "e2e") {
    ctx.addIssue({
      code: "custom",
      path: ["AUTH_RATE_LIMIT_PROFILE"],
      message: "AUTH_RATE_LIMIT_PROFILE=e2e is forbidden when NODE_ENV=production",
    });
  }

  if (cfg.TEST_CONTROL_PROFILE === "e2e") {
    ctx.addIssue({
      code: "custom",
      path: ["TEST_CONTROL_PROFILE"],
      message: "TEST_CONTROL_PROFILE=e2e is forbidden when NODE_ENV=production",
    });
  }

  if (cfg.CORS_ORIGIN.split(",").some((origin) => isLoopbackUrl(origin.trim()))) {
    ctx.addIssue({
      code: "custom",
      path: ["CORS_ORIGIN"],
      message: "CORS_ORIGIN must not use a loopback origin when NODE_ENV=production",
    });
  }

  if (isLoopbackUrl(cfg.BETTER_AUTH_URL)) {
    ctx.addIssue({
      code: "custom",
      path: ["BETTER_AUTH_URL"],
      message: "BETTER_AUTH_URL must not use a loopback origin when NODE_ENV=production",
    });
  }

  for (const name of [
    "GARAGE_ADMIN_TOKEN",
    "PLAYOUT_CALLBACK_SECRET",
    "SIMULCAST_ENCRYPTION_KEY",
    "TUSD_HOOK_SECRET",
  ] as const) {
    if (!cfg[name]) {
      ctx.addIssue({
        code: "custom",
        path: [name],
        message: `${name} is required when NODE_ENV=production`,
      });
    }
  }

  if (cfg.IMGPROXY_URL) {
    for (const name of ["IMGPROXY_KEY", "IMGPROXY_SALT"] as const) {
      if (!cfg[name]) {
        ctx.addIssue({
          code: "custom",
          path: [name],
          message: `${name} is required in production when IMGPROXY_URL is set`,
        });
      }
    }
  }
});

export type Config = z.infer<typeof ENV_SCHEMA>;

// ── Public API ──

/**
 * Parse a CORS_ORIGIN config string into an array of origin strings.
 * Supports a single origin or comma-separated list.
 */
export const parseOrigins = (raw: string): string[] =>
  raw
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);

/**
 * Parse and validate an environment variable record against the config schema.
 * Throws a ZodError if required variables are missing or invalid.
 *
 * Exported for testability — call with a custom env object in tests.
 */
export const parseConfig = (
  env: Record<string, string | undefined>,
): Config => {
  return ENV_SCHEMA.parse(env);
};

/**
 * Warn without blocking startup when production commercial email lacks its configured
 * physical postal address. The address itself is never logged.
 */
export const warnOnMissingOrganizationPostalAddress = (
  source: Pick<Config, "NODE_ENV" | "ORGANIZATION_POSTAL_ADDRESS">,
  logger: StartupWarningLogger,
): void => {
  if (source.NODE_ENV !== "production" || source.ORGANIZATION_POSTAL_ADDRESS !== undefined) {
    return;
  }

  logger.warn(
    { event: "organization_postal_address_missing" },
    "ORGANIZATION_POSTAL_ADDRESS is not set; commercial email footers will omit the physical postal address required by CAN-SPAM. Configure it before sending commercial email",
  );
};

/**
 * Extract feature flags from a parsed Config object.
 */
export const getFeatureFlags = (cfg: Config): FeatureFlags => ({
  subscription: cfg.FEATURE_SUBSCRIPTION,
  merch: cfg.FEATURE_MERCH,
  booking: cfg.FEATURE_BOOKING,
  emissions: cfg.FEATURE_EMISSIONS,
  federation: cfg.FEATURE_FEDERATION,
});

/**
 * Validated application configuration. Crashes at import time if required
 * environment variables are missing.
 */
export const config: Config = parseConfig(process.env);

/** Resolved feature flags for the running environment. */
export const features: FeatureFlags = getFeatureFlags(config);
