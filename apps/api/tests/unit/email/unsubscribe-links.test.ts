import { afterEach, describe, expect, it, vi } from "vitest";

// ── Module Setup ──

/** The link builders wired to the given web origin, in a fresh module registry. */
const setupModule = async (frontendBaseUrl: string): Promise<typeof import("../../../src/email/unsubscribe-links.js")> => {
  vi.doMock("../../../src/lib/route-utils.js", () => ({
    getFrontendBaseUrl: () => frontendBaseUrl,
  }));
  return import("../../../src/email/unsubscribe-links.js");
};

afterEach(() => {
  vi.resetModules();
});

// ── Fixtures ──

/** Signed-token shape: a base64url payload and a 43-character signature. */
const TOKEN = `eyJ2IjoxLCJ1aWQiOiJ1c2VyLTEifQ.${`sig-nature_${"x".repeat(32)}`}`;

// ── Tests ──

describe("unsubscribe links", () => {
  it("point the one-click header and the page link at the same origin with the same token", async () => {
    const links = await setupModule("https://snc.test");

    expect(links.buildOneClickUnsubscribeUrl(TOKEN)).toBe(
      `https://snc.test/api/email/unsubscribe?token=${TOKEN}`,
    );
    expect(links.buildUnsubscribePageUrl(TOKEN)).toBe(
      `https://snc.test/unsubscribe?token=${TOKEN}`,
    );
  });

  it("adds no query to the page link without a token", async () => {
    const links = await setupModule("https://snc.test");

    expect(links.buildUnsubscribePageUrl()).toBe("https://snc.test/unsubscribe");
    expect(links.buildUnsubscribePageUrl(undefined)).toBe("https://snc.test/unsubscribe");
  });

  it.each([
    ["an empty token", ""],
    ["a header line break", "abc.def\r\nLocation: https://evil.example"],
    ["a path traversal", "../../admin"],
    ["a query separator", "abc.def&next=https://evil.example"],
    ["not base64url", "abc+def/="],
    ["a wrong-length signature", "abc.def"],
  ])("drops %s from the page link instead of reflecting it", async (_name, token) => {
    const links = await setupModule("https://snc.test");

    expect(links.buildUnsubscribePageUrl(token)).toBe("https://snc.test/unsubscribe");
  });

  it("refuses to build a one-click header address from anything but a signed token", async () => {
    const links = await setupModule("https://snc.test");
    // Same registry as the module under test, so `instanceof` holds.
    const { AppError } = await import("@snc/shared");

    for (const value of ["", "abc.def", "abc.def\r\nBcc: victim@example.com", `${TOKEN}&x=1`]) {
      // The builder throws synchronously; the promise wrapper turns each throw into a rejection.
      const rejection = Promise.resolve().then(() => links.buildOneClickUnsubscribeUrl(value));

      await expect(rejection).rejects.toBeInstanceOf(AppError);
      await expect(rejection).rejects.toMatchObject({
        code: "INVALID_UNSUBSCRIBE_TOKEN",
        statusCode: 500,
      });
    }
  });
});
