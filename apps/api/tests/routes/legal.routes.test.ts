import { Hono } from "hono";
import { afterEach, describe, expect, it, vi } from "vitest";

import { makeTestConfig } from "../helpers/test-constants.js";

const requestLegalConfig = async (overrides: Record<string, string | undefined>): Promise<Response> => {
  vi.doMock("../../src/config.js", () => ({ config: makeTestConfig(overrides) }));
  const { legalRoutes } = await import("../../src/routes/legal.routes.js");
  const app = new Hono();
  app.route("/api/legal", legalRoutes);
  return app.request("/api/legal/dmca");
};

afterEach(() => {
  vi.resetModules();
});

describe("GET /api/legal/dmca", () => {
  it("returns an explicit pending registration and public cache policy when unconfigured", async () => {
    const response = await requestLegalConfig({});

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=300");
    expect(await response.json()).toEqual({
      registrationPending: true,
      agent: null,
      fallbackEmail: "admin@s-nc.org",
      repeatInfringerThreshold: 3,
      repeatInfringerWindowDays: 365,
      counterNoticeMinBusinessDays: 10,
      counterNoticeMaxBusinessDays: 14,
    });
  });

  it("returns only the complete configured agent and repeat-infringer policy constants", async () => {
    const response = await requestLegalConfig({
      DMCA_AGENT_NAME: "Registered Agent",
      DMCA_AGENT_EMAIL: "dmca@example.test",
      DMCA_AGENT_ADDRESS: "1 Civic Way, Denver, CO 80202",
      DMCA_AGENT_PHONE: "+1 555 0100",
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      registrationPending: false,
      agent: {
        name: "Registered Agent",
        email: "dmca@example.test",
        address: "1 Civic Way, Denver, CO 80202",
        phone: "+1 555 0100",
      },
      fallbackEmail: "admin@s-nc.org",
      repeatInfringerThreshold: 3,
      repeatInfringerWindowDays: 365,
      counterNoticeMinBusinessDays: 10,
      counterNoticeMaxBusinessDays: 14,
    });
  });
});
