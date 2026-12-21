import { createHmac, hkdfSync } from "node:crypto";

import { describe, expect, it } from "vitest";

import { ValidationError } from "@snc/shared";

import {
  isUnsubscribeToken,
  signMailingListUnsubscribeToken,
  signUnsubscribeToken,
  UNSUBSCRIBE_TOKEN_HKDF_INFO,
  UNSUBSCRIBE_TOKEN_HKDF_SALT,
  UNSUBSCRIBE_TOKEN_TTL_MS,
  verifyUnsubscribeToken,
} from "../../src/lib/unsubscribe-token.js";
import type { UnsubscribeTokenRejectionReason } from "../../src/lib/unsubscribe-token.js";
import { TEST_BETTER_AUTH_SECRET } from "../helpers/test-constants.js";

// ── Fixtures ──

const SOURCE = { BETTER_AUTH_SECRET: TEST_BETTER_AUTH_SECRET };
const OTHER_SOURCE = { BETTER_AUTH_SECRET: "another-secret-that-is-at-least-32-characters" };
const USER_ID = "019f3c2a5b7e4f8aa1c2d3e4f5a6b7c8";
const DAY_MS = 24 * 60 * 60 * 1_000;
const NOW = Date.UTC(2026, 5, 15, 12, 0, 0);

/**
 * Sign arbitrary claims with the key this module derives, independently of the module: the
 * documented HKDF salt and info, then HMAC-SHA256 over the base64url payload segment.
 */
const forgeToken = (claims: Record<string, unknown>, source = SOURCE): string => {
  const key = Buffer.from(
    hkdfSync(
      "sha256",
      Buffer.from(source.BETTER_AUTH_SECRET, "utf8"),
      Buffer.from(UNSUBSCRIBE_TOKEN_HKDF_SALT, "utf8"),
      Buffer.from(UNSUBSCRIBE_TOKEN_HKDF_INFO, "utf8"),
      32,
    ),
  );
  const payloadSegment = Buffer.from(JSON.stringify(claims), "utf8").toString("base64url");
  const signature = createHmac("sha256", key).update(payloadSegment, "ascii").digest("base64url");
  return `${payloadSegment}.${signature}`;
};

const rejectionReason = (token: string, nowMs = NOW): UnsubscribeTokenRejectionReason => {
  const result = verifyUnsubscribeToken(token, SOURCE, nowMs);
  expect(result.ok).toBe(false);
  if (result.ok) throw new Error("expected a refusal");
  return result.error.reason;
};

const V1_CLAIMS = { v: 1, uid: USER_ID, iat: Math.floor(NOW / 1000) };

// ── Tests ──

describe("unsubscribe token signing", () => {
  it("is `<base64url(payload)>.<base64url(signature)>` over { v, uid, iat, exp } only", () => {
    const token = signUnsubscribeToken(USER_ID, SOURCE, NOW);
    const [payloadSegment, signature] = token.split(".");

    expect(token.split(".")).toHaveLength(2);
    expect(payloadSegment).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(signature).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(JSON.parse(Buffer.from(payloadSegment!, "base64url").toString("utf8"))).toEqual({
      v: 1,
      uid: USER_ID,
      iat: Math.floor(NOW / 1000),
      exp: Math.floor((NOW + UNSUBSCRIBE_TOKEN_TTL_MS) / 1000),
    });
    // The signature is the HMAC this module is specified to produce, under the documented key.
    expect(token).toBe(forgeToken({ v: 1, uid: USER_ID, iat: Math.floor(NOW / 1000), exp: Math.floor((NOW + UNSUBSCRIBE_TOKEN_TTL_MS) / 1000) }));
  });

  it("gives the token a 90-day lifetime, past CAN-SPAM's 30-day floor", () => {
    expect(UNSUBSCRIBE_TOKEN_TTL_MS).toBe(90 * DAY_MS);

    const result = verifyUnsubscribeToken(signUnsubscribeToken(USER_ID, SOURCE, NOW), SOURCE, NOW);
    expect(result).toEqual({
      ok: true,
      value: { kind: "user", userId: USER_ID, expiresAt: NOW + 90 * DAY_MS },
    });
  });

  it("round-trips the user id and nothing else: no email address, no name", () => {
    const token = signUnsubscribeToken(USER_ID, SOURCE, NOW);
    const payload = Buffer.from(token.split(".")[0]!, "base64url").toString("utf8");

    expect(token).not.toContain("@");
    expect(JSON.parse(payload)).toHaveProperty("uid", USER_ID);
    expect(Object.keys(JSON.parse(payload) as object).sort()).toEqual(["exp", "iat", "uid", "v"]);
    expect(verifyUnsubscribeToken(token, SOURCE, NOW)).toEqual({
      ok: true,
      value: { kind: "user", userId: USER_ID, expiresAt: expect.any(Number) },
    });
  });

  it("is deterministic per user and instant, and differs per user", () => {
    const token = signUnsubscribeToken(USER_ID, SOURCE, NOW);

    expect(signUnsubscribeToken(USER_ID, SOURCE, NOW)).toBe(token);
    expect(signUnsubscribeToken("someone-else", SOURCE, NOW)).not.toBe(token);
    expect(signUnsubscribeToken(USER_ID, SOURCE, NOW + 1_000)).not.toBe(token);
  });

  it("refuses to sign an empty or oversized user id", () => {
    for (const userId of ["", "x".repeat(129)]) {
      expect(() => signUnsubscribeToken(userId, SOURCE, NOW)).toThrow(ValidationError);
    }
    expect(signUnsubscribeToken("x".repeat(128), SOURCE, NOW)).toMatch(/^[A-Za-z0-9_-]+\./);
  });

  it("derives a key for this purpose alone: other secrets and other HKDF domains do not verify", () => {
    const token = signUnsubscribeToken(USER_ID, SOURCE, NOW);

    expect(rejectionReason(signUnsubscribeToken(USER_ID, OTHER_SOURCE, NOW))).toBe("tampered");
    expect(verifyUnsubscribeToken(token, OTHER_SOURCE, NOW)).toMatchObject({ ok: false });
    // Same secret, the simulcast domain's salt and info: a different key, so a different signature.
    const simulcastKey = Buffer.from(
      hkdfSync(
        "sha256",
        Buffer.from(SOURCE.BETTER_AUTH_SECRET, "utf8"),
        Buffer.from("snc-platform/simulcast-key-v1", "utf8"),
        Buffer.from("simulcast_destinations:stream_key", "utf8"),
        32,
      ),
    );
    const payloadSegment = token.split(".")[0]!;
    const simulcastSignature = createHmac("sha256", simulcastKey)
      .update(payloadSegment, "ascii")
      .digest("base64url");
    expect(simulcastSignature).not.toBe(token.split(".")[1]);
  });
});

describe("unsubscribe token verification", () => {
  it("accepts a token until its expiry instant and refuses it from then on", () => {
    const issued = NOW - 89 * DAY_MS;
    const token = signUnsubscribeToken(USER_ID, SOURCE, issued);
    const expiresAt = issued + UNSUBSCRIBE_TOKEN_TTL_MS;

    expect(verifyUnsubscribeToken(token, SOURCE, expiresAt - 1)).toEqual({
      ok: true,
      value: { kind: "user", userId: USER_ID, expiresAt },
    });
    expect(rejectionReason(token, expiresAt)).toBe("expired");
  });

  it("refuses a token 90 days old as expired, and one a second younger still verifies", () => {
    expect(rejectionReason(signUnsubscribeToken(USER_ID, SOURCE, NOW - 90 * DAY_MS))).toBe("expired");
    expect(
      verifyUnsubscribeToken(signUnsubscribeToken(USER_ID, SOURCE, NOW - 90 * DAY_MS + 1_000), SOURCE, NOW).ok,
    ).toBe(true);
  });

  it("refuses a changed payload as tampered, whichever field is altered", () => {
    const token = signUnsubscribeToken(USER_ID, SOURCE, NOW);
    const [payloadSegment, signature] = token.split(".") as [string, string];
    const claims = JSON.parse(Buffer.from(payloadSegment, "base64url").toString("utf8")) as Record<string, unknown>;

    for (const altered of [
      { ...claims, uid: "another-user" },
      { ...claims, exp: Number(claims.exp) + 86_400 },
      { ...claims, iat: 1 },
      { ...claims, extra: true },
    ]) {
      const reencoded = Buffer.from(JSON.stringify(altered), "utf8").toString("base64url");
      expect(rejectionReason(`${reencoded}.${signature}`)).toBe("tampered");
    }
  });

  it("refuses a changed signature as tampered", () => {
    const token = signUnsubscribeToken(USER_ID, SOURCE, NOW);
    const [payloadSegment, signature] = token.split(".") as [string, string];

    const flipped = signature.slice(0, -1) + (signature.at(-1) === "A" ? "B" : "A");
    expect(rejectionReason(`${payloadSegment}.${flipped}`)).toBe("tampered");
  });

  it("refuses a non-canonical signature spelling even though it decodes to the same bytes", () => {
    const token = signUnsubscribeToken(USER_ID, SOURCE, NOW);
    const [payloadSegment, signature] = token.split(".") as [string, string];

    // The last base64url character of 32 bytes carries two unused bits: set them.
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    const last = alphabet.indexOf(signature.at(-1)!);
    const nonCanonical = signature.slice(0, -1) + alphabet[(last | 1) === last ? last & ~1 : last | 1];
    expect(Buffer.from(nonCanonical, "base64url")).toEqual(Buffer.from(signature, "base64url"));
    expect(rejectionReason(`${payloadSegment}.${nonCanonical}`)).toBe("tampered");
  });

  it("refuses a wrong-version token signed under the same key", () => {
    const token = forgeToken({ ...V1_CLAIMS, v: 3, exp: Math.floor((NOW + DAY_MS) / 1000) });

    expect(rejectionReason(token)).toBe("unsupported_version");
  });

  it("refuses a signed payload that is not the expected claims", () => {
    const exp = Math.floor((NOW + DAY_MS) / 1000);

    for (const claims of [
      { v: 1, iat: V1_CLAIMS.iat, exp },
      { v: 1, uid: "", iat: V1_CLAIMS.iat, exp },
      { v: 1, uid: USER_ID, iat: "now", exp },
      { v: 1, uid: USER_ID, iat: V1_CLAIMS.iat },
    ]) {
      expect(rejectionReason(forgeToken(claims as Record<string, unknown>))).toBe("malformed");
    }
  });

  it.each([
    ["an empty string", ""],
    ["a missing signature", signUnsubscribeToken(USER_ID, SOURCE, NOW).split(".")[0] ?? ""],
    ["a missing payload", `.${signUnsubscribeToken(USER_ID, SOURCE, NOW).split(".")[1]}`],
    ["an extra segment", `${signUnsubscribeToken(USER_ID, SOURCE, NOW)}.extra`],
    ["a short signature", "abc.def"],
    ["a padded signature", `${signUnsubscribeToken(USER_ID, SOURCE, NOW).slice(0, -1)}=`],
    ["a standard-base64 character", signUnsubscribeToken(USER_ID, SOURCE, NOW).replace(/./, "+")],
    ["a path traversal", "../../../etc/passwd"],
    ["a header line break", "abc.def\r\nBcc: victim@example.com"],
    ["a query separator", "abc.def&token=other"],
    ["a URL-encoded value", "abc%2Edef"],
    ["an oversized value", `${"a".repeat(2048)}.${"b".repeat(43)}`],
  ])("refuses %s as malformed without consulting the key", (_name, token) => {
    expect(rejectionReason(token)).toBe("malformed");
  });

  it("answers every refusal with the same 400 message, the reason only on the error", () => {
    const refusals = [
      verifyUnsubscribeToken("", SOURCE, NOW),
      verifyUnsubscribeToken(signUnsubscribeToken(USER_ID, OTHER_SOURCE, NOW), SOURCE, NOW),
      verifyUnsubscribeToken(signUnsubscribeToken(USER_ID, SOURCE, NOW - 91 * DAY_MS), SOURCE, NOW),
      verifyUnsubscribeToken(forgeToken({ ...V1_CLAIMS, v: 3, exp: 1 }), SOURCE, NOW),
    ];

    for (const refusal of refusals) {
      expect(refusal.ok).toBe(false);
      if (refusal.ok) throw new Error("expected a refusal");
      expect(refusal.error).toMatchObject({
        name: "InvalidUnsubscribeTokenError",
        code: "VALIDATION_ERROR",
        statusCode: 400,
        message: "Invalid or expired unsubscribe link",
      });
      // Nothing a response could echo: no details, and the message holds no part of the token.
      expect(refusal.error.details).toBeUndefined();
      expect(JSON.stringify(refusal.error.message)).not.toContain(USER_ID);
    }
    expect(refusals.map((refusal) => (refusal.ok ? "" : refusal.error.reason))).toEqual([
      "malformed",
      "tampered",
      "expired",
      "unsupported_version",
    ]);
  });
});

describe("mailing-list unsubscribe token", () => {
  const SUBSCRIBER_ID = "019f3c2a5b7e4f8aa1c2d3e4f5a6b7c9";

  it("is `<base64url(payload)>.<base64url(signature)>` over { v, kind, sid, iat, exp } only", () => {
    const token = signMailingListUnsubscribeToken(SUBSCRIBER_ID, SOURCE, NOW);
    const [payloadSegment, signature] = token.split(".");

    expect(signature).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(JSON.parse(Buffer.from(payloadSegment!, "base64url").toString("utf8"))).toEqual({
      v: 2,
      kind: "mailing_list",
      sid: SUBSCRIBER_ID,
      iat: Math.floor(NOW / 1000),
      exp: Math.floor((NOW + UNSUBSCRIBE_TOKEN_TTL_MS) / 1000),
    });
    // Signed under the same documented key as the user token; the signed claims tell them apart.
    expect(token).toBe(
      forgeToken({
        v: 2,
        kind: "mailing_list",
        sid: SUBSCRIBER_ID,
        iat: Math.floor(NOW / 1000),
        exp: Math.floor((NOW + UNSUBSCRIBE_TOKEN_TTL_MS) / 1000),
      }),
    );
  });

  it("verifies as a mailing-list token with the same 90-day lifetime, and never as a user token", () => {
    const result = verifyUnsubscribeToken(signMailingListUnsubscribeToken(SUBSCRIBER_ID, SOURCE, NOW), SOURCE, NOW);

    expect(result).toEqual({
      ok: true,
      value: { kind: "mailing_list", subscriberId: SUBSCRIBER_ID, expiresAt: NOW + 90 * DAY_MS },
    });
    expect(rejectionReason(signMailingListUnsubscribeToken(SUBSCRIBER_ID, SOURCE, NOW - 90 * DAY_MS))).toBe("expired");
  });

  it("holds a subscriber id only: no email address, no name, no user id field", () => {
    const token = signMailingListUnsubscribeToken(SUBSCRIBER_ID, SOURCE, NOW);
    const claims = JSON.parse(Buffer.from(token.split(".")[0]!, "base64url").toString("utf8")) as Record<string, unknown>;

    expect(token).not.toContain("@");
    expect(Object.keys(claims).sort()).toEqual(["exp", "iat", "kind", "sid", "v"]);
    expect(claims).not.toHaveProperty("uid");
  });

  it("is a different token from a user token for the same identifier, so neither can stand in for the other", () => {
    const userToken = signUnsubscribeToken(SUBSCRIBER_ID, SOURCE, NOW);
    const mailingListToken = signMailingListUnsubscribeToken(SUBSCRIBER_ID, SOURCE, NOW);

    expect(userToken).not.toBe(mailingListToken);
    expect(verifyUnsubscribeToken(userToken, SOURCE, NOW)).toMatchObject({ ok: true, value: { kind: "user" } });
    expect(verifyUnsubscribeToken(mailingListToken, SOURCE, NOW)).toMatchObject({
      ok: true,
      value: { kind: "mailing_list" },
    });
  });

  it("is deterministic per subscriber and instant, and differs per subscriber", () => {
    const token = signMailingListUnsubscribeToken(SUBSCRIBER_ID, SOURCE, NOW);

    expect(signMailingListUnsubscribeToken(SUBSCRIBER_ID, SOURCE, NOW)).toBe(token);
    expect(signMailingListUnsubscribeToken("another-subscriber", SOURCE, NOW)).not.toBe(token);
    expect(signMailingListUnsubscribeToken(SUBSCRIBER_ID, SOURCE, NOW + 1_000)).not.toBe(token);
  });

  it("refuses to sign an empty or oversized subscriber id", () => {
    for (const subscriberId of ["", "x".repeat(129)]) {
      expect(() => signMailingListUnsubscribeToken(subscriberId, SOURCE, NOW)).toThrow(ValidationError);
    }
    expect(signMailingListUnsubscribeToken("x".repeat(128), SOURCE, NOW)).toMatch(/^[A-Za-z0-9_-]+\./);
  });

  it("is refused as tampered under another secret, and under the simulcast domain's key", () => {
    expect(rejectionReason(signMailingListUnsubscribeToken(SUBSCRIBER_ID, OTHER_SOURCE, NOW))).toBe("tampered");

    // Same secret, the simulcast domain's salt and info: the signature that key produces is refused.
    const token = signMailingListUnsubscribeToken(SUBSCRIBER_ID, SOURCE, NOW);
    const simulcastKey = Buffer.from(
      hkdfSync(
        "sha256",
        Buffer.from(SOURCE.BETTER_AUTH_SECRET, "utf8"),
        Buffer.from("snc-platform/simulcast-key-v1", "utf8"),
        Buffer.from("simulcast_destinations:stream_key", "utf8"),
        32,
      ),
    );
    const payloadSegment = token.split(".")[0]!;
    const simulcastSigned = `${payloadSegment}.${createHmac("sha256", simulcastKey).update(payloadSegment, "ascii").digest("base64url")}`;
    expect(rejectionReason(simulcastSigned)).toBe("tampered");
  });

  it("refuses a signed v: 2 payload that is not the mailing-list claims", () => {
    const exp = Math.floor((NOW + DAY_MS) / 1000);

    for (const claims of [
      { v: 2, sid: SUBSCRIBER_ID, iat: Math.floor(NOW / 1000), exp },
      { v: 2, kind: "user", uid: SUBSCRIBER_ID, iat: Math.floor(NOW / 1000), exp },
      { v: 2, kind: "mailing_list", sid: "", iat: Math.floor(NOW / 1000), exp },
      { v: 2, kind: "mailing_list", sid: SUBSCRIBER_ID, iat: "now", exp },
      { v: 2, kind: "mailing_list", sid: SUBSCRIBER_ID, iat: Math.floor(NOW / 1000), exp, extra: true },
    ]) {
      expect(rejectionReason(forgeToken(claims))).toBe("malformed");
    }
  });

  it("refuses a payload whose version is spelled as a string", () => {
    expect(rejectionReason(forgeToken({ ...V1_CLAIMS, v: "1", exp: Math.floor((NOW + DAY_MS) / 1000) }))).toBe(
      "unsupported_version",
    );
  });

  it("refuses a changed sid or exp as tampered", () => {
    const token = signMailingListUnsubscribeToken(SUBSCRIBER_ID, SOURCE, NOW);
    const [payloadSegment, signature] = token.split(".") as [string, string];
    const claims = JSON.parse(Buffer.from(payloadSegment, "base64url").toString("utf8")) as Record<string, unknown>;

    for (const altered of [{ ...claims, sid: "another-subscriber" }, { ...claims, exp: Number(claims.exp) + 86_400 }]) {
      const reencoded = Buffer.from(JSON.stringify(altered), "utf8").toString("base64url");
      expect(rejectionReason(`${reencoded}.${signature}`)).toBe("tampered");
    }
  });
});

describe("isUnsubscribeToken", () => {
  it("accepts the shape of a signed token and of nothing that could smuggle a character", () => {
    const token = signUnsubscribeToken(USER_ID, SOURCE, NOW);

    expect(isUnsubscribeToken(token)).toBe(true);
    expect(isUnsubscribeToken("a.b")).toBe(false);
    expect(isUnsubscribeToken(`${token}.`)).toBe(false);
    expect(isUnsubscribeToken(`${token}\n`)).toBe(false);
    expect(isUnsubscribeToken(`?${token}`)).toBe(false);
    expect(isUnsubscribeToken(`${token}&x=1`)).toBe(false);
    expect(isUnsubscribeToken("abc.def\r\nLocation: https://evil.example")).toBe(false);
    expect(isUnsubscribeToken(`${"a".repeat(2048)}.${"b".repeat(43)}`)).toBe(false);
  });
});
