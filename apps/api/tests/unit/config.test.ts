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
