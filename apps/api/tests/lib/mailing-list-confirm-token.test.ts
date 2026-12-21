import { createHmac, hkdfSync } from "node:crypto";

import { describe, expect, it } from "vitest";

import { ValidationError } from "@snc/shared";

import {
  MAILING_LIST_CONFIRM_TOKEN_HKDF_INFO,
  MAILING_LIST_CONFIRM_TOKEN_HKDF_SALT,
  MAILING_LIST_CONFIRM_TOKEN_TTL_MS,
  signMailingListConfirmToken,
  verifyMailingListConfirmToken,
} from "../../src/lib/mailing-list-confirm-token.js";
import type { MailingListConfirmTokenRejectionReason } from "../../src/lib/mailing-list-confirm-token.js";
import {
  signMailingListUnsubscribeToken,
  signUnsubscribeToken,
  UNSUBSCRIBE_TOKEN_HKDF_INFO,
  UNSUBSCRIBE_TOKEN_HKDF_SALT,
  verifyUnsubscribeToken,
} from "../../src/lib/unsubscribe-token.js";
import { TEST_BETTER_AUTH_SECRET } from "../helpers/test-constants.js";

// ── Fixtures ──

const HOUR_MS = 60 * 60 * 1_000;
const NOW = Date.UTC(2026, 11, 21, 12, 0, 0, 500);
const SOURCE = { BETTER_AUTH_SECRET: TEST_BETTER_AUTH_SECRET };
const OTHER_SOURCE = { BETTER_AUTH_SECRET: "another-secret-that-is-at-least-32-characters" };
const CLAIMS = {
  subscriberId: "019f3c2a5b7e4f8aa1c2d3e4f5a6b7c8",
  policyVersion: "2026-12-21",
  consentTextVersion: "mailing-list-v1",
} as const;

/**
 * Sign arbitrary claims with a given HKDF domain, independently of the module: the documented
 * salt and info, then HMAC-SHA256 over the base64url payload segment.
 */
const forgeWithDomain = (
  claims: Record<string, unknown>,
  salt: string,
  info: string,
  source = SOURCE,
): string => {
  const key = Buffer.from(
    hkdfSync("sha256", Buffer.from(source.BETTER_AUTH_SECRET, "utf8"), Buffer.from(salt, "utf8"), Buffer.from(info, "utf8"), 32),
  );
  const payloadSegment = Buffer.from(JSON.stringify(claims), "utf8").toString("base64url");
  const signature = createHmac("sha256", key).update(payloadSegment, "ascii").digest("base64url");
  return `${payloadSegment}.${signature}`;
};

const forgeToken = (claims: Record<string, unknown>, source = SOURCE): string =>
  forgeWithDomain(claims, MAILING_LIST_CONFIRM_TOKEN_HKDF_SALT, MAILING_LIST_CONFIRM_TOKEN_HKDF_INFO, source);

const decode = (token: string): Record<string, unknown> =>
  JSON.parse(Buffer.from(token.split(".")[0]!, "base64url").toString("utf8")) as Record<string, unknown>;

const rejectionReason = (token: string, nowMs = NOW): MailingListConfirmTokenRejectionReason => {
  const result = verifyMailingListConfirmToken(token, SOURCE, nowMs);
  expect(result.ok).toBe(false);
  if (result.ok) throw new Error("expected a refusal");
  return result.error.reason;
};

// ── Tests ──

describe("mailing-list confirmation token signing", () => {
  it("is `<base64url(payload)>.<base64url(signature)>` over { v, sid, pv, cv, iat, exp } only", () => {
    const token = signMailingListConfirmToken(CLAIMS, SOURCE, NOW);
    const [payloadSegment, signature] = token.split(".");

    expect(token.split(".")).toHaveLength(2);
    expect(payloadSegment).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(signature).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(decode(token)).toEqual({
      v: 1,
      sid: CLAIMS.subscriberId,
      pv: CLAIMS.policyVersion,
      cv: CLAIMS.consentTextVersion,
      iat: NOW,
      exp: NOW + MAILING_LIST_CONFIRM_TOKEN_TTL_MS,
    });
    // The signature is the HMAC this module is specified to produce, under the documented key.
    expect(token).toBe(
      forgeToken({
        v: 1,
        sid: CLAIMS.subscriberId,
        pv: CLAIMS.policyVersion,
        cv: CLAIMS.consentTextVersion,
        iat: NOW,
        exp: NOW + MAILING_LIST_CONFIRM_TOKEN_TTL_MS,
      }),
    );
  });

  it("gives the link a 48-hour lifetime, in milliseconds so the sub-second issue instant survives", () => {
    expect(MAILING_LIST_CONFIRM_TOKEN_TTL_MS).toBe(48 * HOUR_MS);
    expect(decode(signMailingListConfirmToken(CLAIMS, SOURCE, NOW)).iat).toBe(NOW);
  });

  it("round-trips the subscriber and the consent versions it was signed for", () => {
    expect(verifyMailingListConfirmToken(signMailingListConfirmToken(CLAIMS, SOURCE, NOW), SOURCE, NOW)).toEqual({
      ok: true,
      value: {
        subscriberId: CLAIMS.subscriberId,
        policyVersion: CLAIMS.policyVersion,
        consentTextVersion: CLAIMS.consentTextVersion,
        issuedAt: NOW,
        expiresAt: NOW + 48 * HOUR_MS,
      },
    });
  });

  it("carries a subscriber id and version identifiers only: no email address, no name", () => {
    const claims = decode(signMailingListConfirmToken(CLAIMS, SOURCE, NOW));

    expect(JSON.stringify(claims)).not.toContain("@");
    expect(Object.keys(claims).sort()).toEqual(["cv", "exp", "iat", "pv", "sid", "v"]);
  });

  it("is deterministic per claims and instant, and differs per subscriber, per copy version and per instant", () => {
    const token = signMailingListConfirmToken(CLAIMS, SOURCE, NOW);

    expect(signMailingListConfirmToken(CLAIMS, SOURCE, NOW)).toBe(token);
    expect(signMailingListConfirmToken({ ...CLAIMS, subscriberId: "another" }, SOURCE, NOW)).not.toBe(token);
    expect(signMailingListConfirmToken({ ...CLAIMS, consentTextVersion: "mailing-list-v2" }, SOURCE, NOW)).not.toBe(
      token,
    );
    expect(signMailingListConfirmToken(CLAIMS, SOURCE, NOW + 1)).not.toBe(token);
  });

  it("refuses to sign an empty or oversized subscriber id, and a 128-character one passes", () => {
    for (const subscriberId of ["", "x".repeat(129)]) {
      expect(() => signMailingListConfirmToken({ ...CLAIMS, subscriberId }, SOURCE, NOW)).toThrow(ValidationError);
    }
    expect(signMailingListConfirmToken({ ...CLAIMS, subscriberId: "x".repeat(128) }, SOURCE, NOW)).toMatch(
      /^[A-Za-z0-9_-]+\./,
    );
  });
});

describe("mailing-list confirmation token verification", () => {
  it("accepts a link until its expiry instant and refuses it from then on", () => {
    const token = signMailingListConfirmToken(CLAIMS, SOURCE, NOW);
    const expiresAt = NOW + 48 * HOUR_MS;

    expect(verifyMailingListConfirmToken(token, SOURCE, expiresAt - 1).ok).toBe(true);
    expect(rejectionReason(token, expiresAt)).toBe("expired");
    expect(rejectionReason(token, NOW + 48 * HOUR_MS + 1)).toBe("expired");
  });

  it("refuses a link 48 hours and one millisecond old as expired, and one a millisecond younger still verifies", () => {
    const issued = NOW - 48 * HOUR_MS;
    const token = signMailingListConfirmToken(CLAIMS, SOURCE, issued);

    expect(verifyMailingListConfirmToken(token, SOURCE, NOW - 1).ok).toBe(true);
    expect(rejectionReason(token, NOW)).toBe("expired");
  });

  it("refuses a changed payload as tampered, whichever field is altered", () => {
    const token = signMailingListConfirmToken(CLAIMS, SOURCE, NOW);
    const [payloadSegment, signature] = token.split(".") as [string, string];
    const claims = decode(token);

    for (const altered of [
      { ...claims, sid: "another-subscriber" },
      { ...claims, pv: "2020-01-01" },
      { ...claims, cv: "join-email-contact-v1" },
      { ...claims, iat: Number(claims.iat) + 1 },
      { ...claims, exp: Number(claims.exp) + 1 },
      { ...claims, extra: true },
    ]) {
      const reencoded = Buffer.from(JSON.stringify(altered), "utf8").toString("base64url");
      expect(rejectionReason(`${reencoded}.${signature}`)).toBe("tampered");
    }
  });

  it("refuses a changed or non-canonical signature as tampered", () => {
    const token = signMailingListConfirmToken(CLAIMS, SOURCE, NOW);
    const [payloadSegment, signature] = token.split(".") as [string, string];

    const flipped = signature.slice(0, -1) + (signature.at(-1) === "A" ? "B" : "A");
    expect(rejectionReason(`${payloadSegment}.${flipped}`)).toBe("tampered");

    // The last base64url character of 32 bytes carries two unused bits: set them.
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    const last = alphabet.indexOf(signature.at(-1)!);
    const nonCanonical = signature.slice(0, -1) + alphabet[(last | 1) === last ? last & ~1 : last | 1];
    expect(Buffer.from(nonCanonical, "base64url")).toEqual(Buffer.from(signature, "base64url"));
    expect(rejectionReason(`${payloadSegment}.${nonCanonical}`)).toBe("tampered");
  });

  it("refuses a link signed under another secret as tampered", () => {
    expect(rejectionReason(signMailingListConfirmToken(CLAIMS, OTHER_SOURCE, NOW))).toBe("tampered");
    expect(verifyMailingListConfirmToken(signMailingListConfirmToken(CLAIMS, SOURCE, NOW), OTHER_SOURCE, NOW).ok).toBe(
      false,
    );
  });

  it("refuses a wrong-version token signed under the same key", () => {
    expect(rejectionReason(forgeToken({ v: 2, sid: CLAIMS.subscriberId, iat: NOW, exp: NOW + 1 }))).toBe(
      "unsupported_version",
    );
  });

  it("refuses a signed payload that is not the expected claims", () => {
    for (const claims of [
      { v: 1, sid: CLAIMS.subscriberId, iat: NOW, exp: NOW + 1 },
      { v: 1, pv: CLAIMS.policyVersion, cv: CLAIMS.consentTextVersion, iat: NOW, exp: NOW + 1 },
      { v: 1, sid: "", pv: CLAIMS.policyVersion, cv: CLAIMS.consentTextVersion, iat: NOW, exp: NOW + 1 },
      { v: 1, sid: CLAIMS.subscriberId, pv: "", cv: CLAIMS.consentTextVersion, iat: NOW, exp: NOW + 1 },
      { v: 1, sid: CLAIMS.subscriberId, pv: CLAIMS.policyVersion, cv: CLAIMS.consentTextVersion, iat: "now", exp: NOW + 1 },
      { v: 1, sid: CLAIMS.subscriberId, pv: CLAIMS.policyVersion, cv: CLAIMS.consentTextVersion, iat: NOW },
    ]) {
      expect(rejectionReason(forgeToken(claims))).toBe("malformed");
    }
  });

  it.each([
    ["an empty string", ""],
    ["a missing signature", signMailingListConfirmToken(CLAIMS, SOURCE, NOW).split(".")[0] ?? ""],
    ["a missing payload", `.${signMailingListConfirmToken(CLAIMS, SOURCE, NOW).split(".")[1]}`],
    ["an extra segment", `${signMailingListConfirmToken(CLAIMS, SOURCE, NOW)}.extra`],
    ["a short signature", "abc.def"],
    ["a padded signature", `${signMailingListConfirmToken(CLAIMS, SOURCE, NOW).slice(0, -1)}=`],
    ["a standard-base64 character", signMailingListConfirmToken(CLAIMS, SOURCE, NOW).replace(/./, "+")],
    ["a header line break", "abc.def\r\nBcc: victim@example.com"],
    ["a query separator", "abc.def&token=other"],
    ["an oversized value", `${"a".repeat(2048)}.${"b".repeat(43)}`],
  ])("refuses %s as malformed without consulting the key", (_name, token) => {
    expect(rejectionReason(token)).toBe("malformed");
  });
});

describe("token domains stay apart", () => {
  it("refuses a confirmation payload signed under the unsubscribe key", () => {
    const token = signMailingListConfirmToken(CLAIMS, SOURCE, NOW);
    const [payloadSegment] = token.split(".") as [string, string];

    const crossSigned = `${payloadSegment}.${createHmac(
      "sha256",
      Buffer.from(
        hkdfSync(
          "sha256",
          Buffer.from(SOURCE.BETTER_AUTH_SECRET, "utf8"),
          Buffer.from(UNSUBSCRIBE_TOKEN_HKDF_SALT, "utf8"),
          Buffer.from(UNSUBSCRIBE_TOKEN_HKDF_INFO, "utf8"),
          32,
        ),
      ),
    )
      .update(payloadSegment, "ascii")
      .digest("base64url")}`;

    expect(rejectionReason(crossSigned)).toBe("tampered");
  });

  it("refuses a confirmation link presented to the unsubscribe verifier, and an unsubscribe token presented here", () => {
    expect(verifyUnsubscribeToken(signMailingListConfirmToken(CLAIMS, SOURCE, NOW), SOURCE, NOW)).toMatchObject({
      ok: false,
      error: { reason: "tampered" },
    });
    expect(rejectionReason(signUnsubscribeToken(CLAIMS.subscriberId, SOURCE, NOW))).toBe("tampered");
    expect(rejectionReason(signMailingListUnsubscribeToken(CLAIMS.subscriberId, SOURCE, NOW))).toBe("tampered");
  });
});

describe("InvalidMailingListConfirmTokenError", () => {
  it("answers every refusal with the same 400 message, the reason only on the error", () => {
    const refusals = [
      verifyMailingListConfirmToken("", SOURCE, NOW),
      verifyMailingListConfirmToken(signMailingListConfirmToken(CLAIMS, OTHER_SOURCE, NOW), SOURCE, NOW),
      verifyMailingListConfirmToken(signMailingListConfirmToken(CLAIMS, SOURCE, NOW - 48 * HOUR_MS), SOURCE, NOW),
      verifyMailingListConfirmToken(forgeToken({ v: 2, sid: CLAIMS.subscriberId, iat: NOW, exp: NOW + 1 }), SOURCE, NOW),
    ];

    for (const refusal of refusals) {
      expect(refusal.ok).toBe(false);
      if (refusal.ok) throw new Error("expected a refusal");
      expect(refusal.error).toMatchObject({
        name: "InvalidMailingListConfirmTokenError",
        code: "VALIDATION_ERROR",
        statusCode: 400,
        message: "Invalid or expired confirmation link",
      });
      // Nothing a response could echo: no details, and the message holds no part of the token.
      expect(refusal.error.details).toBeUndefined();
      expect(JSON.stringify(refusal.error.message)).not.toContain(CLAIMS.subscriberId);
    }
    expect(refusals.map((refusal) => (refusal.ok ? "" : refusal.error.reason))).toEqual([
      "malformed",
      "tampered",
      "expired",
      "unsupported_version",
    ]);
  });
});
