import { afterEach, describe, expect, it, vi } from "vitest";

import { makeTestConfig } from "./helpers/test-constants.js";

afterEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
});

describe("app route assembly", () => {
  it("fails startup when a required route module cannot load", async () => {
    vi.doMock("../src/config.js", () => ({
      config: makeTestConfig(),
      features: {
        subscription: false,
        merch: false,
        booking: false,
        emissions: false,
        federation: false,
      },
      parseOrigins: (raw: string) => raw.split(","),
    }));
    vi.doMock("../src/routes/chat.routes.js", () => ({ chatRoutes: null }));

    await expect(import("../src/app.js")).rejects.toThrow();
  });
});
