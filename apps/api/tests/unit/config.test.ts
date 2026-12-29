import { describe, expect, it, vi } from "vitest";

import {
  parseConfig,
  warnOnMissingOrganizationPostalAddress,
} from "../../src/config.js";
import {
  TEST_BETTER_AUTH_SECRET,
  TEST_DATABASE_URL,
} from "../helpers/test-constants.js";

const BASE_ENV = {
  NODE_ENV: "development",
  DATABASE_URL: TEST_DATABASE_URL,
  BETTER_AUTH_SECRET: TEST_BETTER_AUTH_SECRET,
};

describe("organization postal address config", () => {
  it("defaults to undefined and trims a configured address", () => {
    expect(parseConfig(BASE_ENV).ORGANIZATION_POSTAL_ADDRESS).toBeUndefined();
    expect(parseConfig({
      ...BASE_ENV,
      ORGANIZATION_POSTAL_ADDRESS: "  PO Box 42, Detroit, MI 48201  ",
    }).ORGANIZATION_POSTAL_ADDRESS).toBe("PO Box 42, Detroit, MI 48201");
  });

  it.each(["", "   \n\t"])("rejects an empty or whitespace-only address: %j", (value) => {
    expect(() => parseConfig({
      ...BASE_ENV,
      ORGANIZATION_POSTAL_ADDRESS: value,
    })).toThrow("ORGANIZATION_POSTAL_ADDRESS");
  });
});

describe("DMCA designated-agent config", () => {
  it("normalizes empty and whitespace-only fields to an unconfigured agent", () => {
    const parsed = parseConfig({
      ...BASE_ENV,
      DMCA_AGENT_NAME: "",
      DMCA_AGENT_EMAIL: "   \n\t",
      DMCA_AGENT_ADDRESS: "",
      DMCA_AGENT_PHONE: "  ",
    });

    expect(parsed.DMCA_AGENT_NAME).toBeUndefined();
    expect(parsed.DMCA_AGENT_EMAIL).toBeUndefined();
    expect(parsed.DMCA_AGENT_ADDRESS).toBeUndefined();
    expect(parsed.DMCA_AGENT_PHONE).toBeUndefined();
  });

  it.each([
    { DMCA_AGENT_NAME: "Registered Agent" },
    { DMCA_AGENT_EMAIL: "dmca@example.test" },
    { DMCA_AGENT_ADDRESS: "1 Civic Way, Denver, CO 80202" },
    { DMCA_AGENT_PHONE: "+1 555 0100" },
  ])("rejects partial agent configuration: %o", (partial) => {
    expect(() => parseConfig({ ...BASE_ENV, ...partial })).toThrow("DMCA_AGENT_");
  });

  it("accepts a complete agent with optional phone", () => {
    const parsed = parseConfig({
      ...BASE_ENV,
      DMCA_AGENT_NAME: "Registered Agent",
      DMCA_AGENT_EMAIL: "dmca@example.test",
      DMCA_AGENT_ADDRESS: "1 Civic Way, Denver, CO 80202",
      DMCA_AGENT_PHONE: "+1 555 0100",
    });

    expect(parsed.DMCA_AGENT_NAME).toBe("Registered Agent");
    expect(parsed.DMCA_AGENT_EMAIL).toBe("dmca@example.test");
    expect(parsed.DMCA_AGENT_ADDRESS).toBe("1 Civic Way, Denver, CO 80202");
    expect(parsed.DMCA_AGENT_PHONE).toBe("+1 555 0100");
  });
});

describe("privacy request log key config", () => {
  it("accepts an independent key of at least 32 characters and rejects shorter values", () => {
    const key = "test-secret-".padEnd(32, "0");
    expect(parseConfig({ ...BASE_ENV, PRIVACY_LOG_HMAC_KEY: key }).PRIVACY_LOG_HMAC_KEY).toBe(key);
    expect(() => parseConfig({ ...BASE_ENV, PRIVACY_LOG_HMAC_KEY: "short" })).toThrow("PRIVACY_LOG_HMAC_KEY");
  });
});

describe("organization postal address startup warning", () => {
  it("warns without throwing when production starts without an address", () => {
    const logger = { warn: vi.fn() };

    expect(() => warnOnMissingOrganizationPostalAddress(
      { NODE_ENV: "production" },
      logger,
    )).not.toThrow();
    expect(logger.warn).toHaveBeenCalledOnce();
    expect(logger.warn).toHaveBeenCalledWith(
      { event: "organization_postal_address_missing" },
      expect.stringContaining("ORGANIZATION_POSTAL_ADDRESS is not set"),
    );
  });

  it.each([
    { NODE_ENV: "production", ORGANIZATION_POSTAL_ADDRESS: "PO Box 42, Detroit, MI 48201" },
    { NODE_ENV: "development" },
    { NODE_ENV: "test" },
  ])("does not warn when the address is configured or startup is not production: %o", (source) => {
    const logger = { warn: vi.fn() };

    warnOnMissingOrganizationPostalAddress(source, logger);

    expect(logger.warn).not.toHaveBeenCalled();
  });
});

describe("upload malware scanning and isolated media origin config", () => {
  it("normalizes blank opt-in hosts and applies bounded scanner defaults", () => {
    const parsed = parseConfig({ ...BASE_ENV, CLAMAV_HOST: "  \t", MEDIA_ORIGIN_URL: " " });

    expect(parsed.CLAMAV_HOST).toBeUndefined();
    expect(parsed.MEDIA_ORIGIN_URL).toBeUndefined();
    expect(parsed.CLAMAV_PORT).toBe(3310);
    expect(parsed.CLAMAV_TIMEOUT_MS).toBe(30_000);
    expect(parsed.CLAMAV_MAX_SCAN_BYTES).toBe(26_214_400);
    expect(parsed.MEDIA_ORIGIN_SIGNED_TTL_SECONDS).toBe(300);
  });

  it("rejects whitespace in a configured ClamAV host", () => {
    expect(() => parseConfig({ ...BASE_ENV, CLAMAV_HOST: "clamd internal" })).toThrow("CLAMAV_HOST");
  });

  it("normalizes a root trailing slash on an isolated media origin", () => {
    const parsed = parseConfig({
      ...BASE_ENV,
      STORAGE_TYPE: "s3",
      MEDIA_ORIGIN_URL: "http://localhost:3900/",
    });

    expect(parsed.MEDIA_ORIGIN_URL).toBe("http://localhost:3900");
  });

  it("requires S3 storage and a distinct origin from the application", () => {
    expect(() => parseConfig({
      ...BASE_ENV,
      MEDIA_ORIGIN_URL: "https://storage.s-nc.org",
    })).toThrow("MEDIA_ORIGIN_URL requires STORAGE_TYPE=s3");
    expect(() => parseConfig({
      ...BASE_ENV,
      STORAGE_TYPE: "s3",
      MEDIA_ORIGIN_URL: "http://localhost:3080",
    })).toThrow("MEDIA_ORIGIN_URL must be a distinct origin from BETTER_AUTH_URL");
  });

  it.each([
    "https://user:pass@storage.s-nc.org",
    "https://storage.s-nc.org/media",
    "https://storage.s-nc.org?query=yes",
    "https://storage.s-nc.org#fragment",
    "ftp://storage.s-nc.org",
  ])("rejects a non-origin-only media URL: %s", (value) => {
    expect(() => parseConfig({
      ...BASE_ENV,
      STORAGE_TYPE: "s3",
      MEDIA_ORIGIN_URL: value,
    })).toThrow();
  });

  it("requires non-loopback HTTPS for the media origin in production", () => {
    const productionEnv = {
      ...BASE_ENV,
      NODE_ENV: "production",
      BETTER_AUTH_URL: "https://s-nc.org",
      CORS_ORIGIN: "https://s-nc.org",
      STORAGE_TYPE: "s3",
      GARAGE_ADMIN_TOKEN: "production-garage-token",
      PLAYOUT_CALLBACK_SECRET: "production-playout-secret-that-is-32-chars",
      SRS_CALLBACK_SECRET: "production-srs-secret-that-is-32-chars",
      SIMULCAST_ENCRYPTION_KEY: "00".repeat(32),
      TUSD_HOOK_SECRET: "production-tusd-secret-that-is-32-chars",
    };

    expect(() => parseConfig({
      ...productionEnv,
      MEDIA_ORIGIN_URL: "http://storage.s-nc.org",
    })).toThrow("MEDIA_ORIGIN_URL requires a non-loopback HTTPS origin in production");
    expect(() => parseConfig({
      ...productionEnv,
      MEDIA_ORIGIN_URL: "https://localhost:3900",
    })).toThrow("MEDIA_ORIGIN_URL requires a non-loopback HTTPS origin in production");
    expect(parseConfig({
      ...productionEnv,
      MEDIA_ORIGIN_URL: "https://storage.s-nc.org",
    }).MEDIA_ORIGIN_URL).toBe("https://storage.s-nc.org");
  });
});
