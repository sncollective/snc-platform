import { describe, expect, it } from "vitest";

import { RateLimitError } from "@snc/shared";

import {
  buildExpiredSessionCookieHeaders,
  FailedDeletePasswordThrottle,
} from "../../src/lib/account-deletion-security.js";

const NOW = Date.UTC(2026, 0, 1);

describe("expired session cookies", () => {
  it("preserves Domain and attributes and forces Secure on __Secure- cookie variants", () => {
    expect(buildExpiredSessionCookieHeaders([
      {
        name: "__Secure-better-auth.session_token",
        attributes: {
          domain: "example.test",
          path: "/api",
          sameSite: "lax",
          httpOnly: true,
          secure: false,
        },
      },
      {
        name: "better-auth.session_data",
        attributes: { path: "/", sameSite: "strict", httpOnly: true, secure: true },
      },
    ])).toEqual([
      "__Secure-better-auth.session_token=; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/api; Domain=example.test; HttpOnly; SameSite=Lax; Secure",
      "better-auth.session_data=; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/; HttpOnly; SameSite=Strict; Secure",
    ]);
  });
});

describe("failed delete password throttle", () => {
  it("blocks cross-IP attempts after five failures and opens a fresh window after 15 minutes", () => {
    const throttle = new FailedDeletePasswordThrottle({ AUTH_RATE_LIMIT_PROFILE: "strict" });
    for (let attempt = 0; attempt < 5; attempt += 1) {
      throttle.assertAllowed("user-1", NOW);
      throttle.recordFailure("user-1", NOW);
    }

    expect(() => throttle.assertAllowed("user-1", NOW + 1)).toThrow(RateLimitError);
    expect(() => throttle.assertAllowed("user-2", NOW + 1)).not.toThrow();
    expect(() => throttle.assertAllowed("user-1", NOW + 15 * 60 * 1_000)).not.toThrow();
  });

  it("clears failures after success and relaxes only the explicit e2e profile", () => {
    const throttle = new FailedDeletePasswordThrottle({ AUTH_RATE_LIMIT_PROFILE: "strict" });
    throttle.recordFailure("user-1", NOW);
    throttle.clear("user-1");
    expect(() => throttle.assertAllowed("user-1", NOW)).not.toThrow();

    const e2e = new FailedDeletePasswordThrottle({ AUTH_RATE_LIMIT_PROFILE: "e2e" });
    for (let attempt = 0; attempt < 6; attempt += 1) e2e.recordFailure("user-1", NOW);
    expect(() => e2e.assertAllowed("user-1", NOW)).not.toThrow();
  });
});
