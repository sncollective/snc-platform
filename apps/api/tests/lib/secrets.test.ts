import { timingSafeEqual } from "node:crypto";

import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("node:crypto", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:crypto")>();
  return { ...actual, timingSafeEqual: vi.fn(actual.timingSafeEqual) };
});

import { constantTimeSecretEqual } from "../../src/lib/secrets.js";

const mockTimingSafeEqual = vi.mocked(timingSafeEqual);

beforeEach(() => {
  mockTimingSafeEqual.mockClear();
});

describe("constantTimeSecretEqual", () => {
  it("uses the constant-time primitive for equal-length secrets", () => {
    expect(constantTimeSecretEqual("correct-secret", "correct-secret")).toBe(true);
    expect(constantTimeSecretEqual("invalid-secret", "correct-secret")).toBe(false);
    expect(mockTimingSafeEqual).toHaveBeenCalledTimes(2);
  });

  it("rejects missing, empty, and different-length values", () => {
    expect(constantTimeSecretEqual(undefined, "expected")).toBe(false);
    expect(constantTimeSecretEqual("provided", undefined)).toBe(false);
    expect(constantTimeSecretEqual("", "expected")).toBe(false);
    expect(constantTimeSecretEqual("short", "much-longer")).toBe(false);
    expect(mockTimingSafeEqual).not.toHaveBeenCalled();
  });
});
