import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockCreateRouter = vi.hoisted(() => vi.fn());

vi.mock("../../src/routeTree.gen", () => ({
  routeTree: {},
}));

vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...await importOriginal<typeof import("@tanstack/react-router")>(),
  createRouter: mockCreateRouter,
}));

import { getRouter } from "../../src/router.js";

beforeEach(() => {
  mockCreateRouter.mockImplementation((options) => ({ options }));
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("SSR CSP nonce ownership", () => {
  it("creates a distinct nonce for each production server router", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubGlobal("window", undefined);

    const first = getRouter();
    const second = getRouter();

    expect(first.options.ssr?.nonce).toMatch(/^[0-9a-f-]{36}$/);
    expect(second.options.ssr?.nonce).toMatch(/^[0-9a-f-]{36}$/);
    expect(first.options.ssr?.nonce).not.toBe(second.options.ssr?.nonce);
  });

  it("leaves development without a nonce so the root emits no HMR-breaking CSP", () => {
    vi.stubEnv("NODE_ENV", "development");

    expect(getRouter().options.ssr?.nonce).toBeUndefined();
  });
});
