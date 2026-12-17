import { describe, expect, it } from "vitest";
import { hkdfSync } from "node:crypto";

import { AppError, ValidationError } from "@snc/shared";

import {
  decodeBandsintownEncryptionKey,
  decryptBandsintownApiKey,
  encryptBandsintownApiKey,
  resolveBandsintownEncryptionKey,
} from "../../src/lib/bandsintown-crypto.js";
import { resolveSimulcastEncryptionKey } from "../../src/lib/simulcast-crypto.js";
import {
  TEST_BETTER_AUTH_SECRET,
  TEST_SIMULCAST_ENCRYPTION_KEY,
} from "../helpers/test-constants.js";

const CREATOR_ID = "creator-1";
const PLAINTEXT = "bit_artist_api_key_9f3a";
const DEDICATED_KEY = Buffer.alloc(32, 11).toString("hex");

const FALLBACK_SOURCE = {
  BETTER_AUTH_SECRET: TEST_BETTER_AUTH_SECRET,
  SIMULCAST_ENCRYPTION_KEY: TEST_SIMULCAST_ENCRYPTION_KEY,
};
const DEDICATED_SOURCE = { ...FALLBACK_SOURCE, BANDSINTOWN_ENCRYPTION_KEY: DEDICATED_KEY };

const decrypt = (
  envelope: string,
  creatorId = CREATOR_ID,
  source: typeof FALLBACK_SOURCE | typeof DEDICATED_SOURCE = DEDICATED_SOURCE,
): string => {
  const result = decryptBandsintownApiKey(envelope, creatorId, source);
  if (!result.ok) throw result.error;
  return result.value;
};

/** Flip the low bit of one base64url component, keeping a well-formed envelope. */
const tamperComponent = (envelope: string, index: number): string => {
  const parts = envelope.split(":");
  const value = Buffer.from(parts[index] ?? "", "base64url");
  value[0] = (value[0] ?? 0) ^ 1;
  parts[index] = value.toString("base64url");
  return parts.join(":");
};

describe("Bandsintown API key envelopes", () => {
  it("round-trips a key with the exact versioned envelope shape and creator-bound AAD", () => {
    const envelope = encryptBandsintownApiKey(PLAINTEXT, CREATOR_ID, DEDICATED_SOURCE);
    const parts = envelope.split(":");

    expect(parts).toHaveLength(5);
    expect(parts.slice(0, 2)).toEqual(["enc", "v1"]);
    expect(Buffer.from(parts[2] ?? "", "base64url")).toHaveLength(12);
    expect(Buffer.from(parts[3] ?? "", "base64url")).toHaveLength(16);
    expect(Buffer.from(parts[4] ?? "", "base64url").length).toBeGreaterThan(0);
    expect(envelope).not.toContain(PLAINTEXT);
    expect(decrypt(envelope)).toBe(PLAINTEXT);
  });

  it("uses a fresh IV for every encryption", () => {
    const first = encryptBandsintownApiKey(PLAINTEXT, CREATOR_ID, DEDICATED_SOURCE);
    const second = encryptBandsintownApiKey(PLAINTEXT, CREATOR_ID, DEDICATED_SOURCE);

    expect(first).not.toBe(second);
    expect(first.split(":")[2]).not.toBe(second.split(":")[2]);
  });

  it("refuses to decrypt a key sealed for another creator", () => {
    const envelope = encryptBandsintownApiKey(PLAINTEXT, CREATOR_ID, DEDICATED_SOURCE);

    const foreign = decryptBandsintownApiKey(envelope, "creator-2", DEDICATED_SOURCE);

    expect(foreign.ok).toBe(false);
    expect(foreign.ok === false && foreign.error).toBeInstanceOf(AppError);
    expect(foreign.ok === false && foreign.error.code).toBe("BANDSINTOWN_KEY_DECRYPT_FAILED");
    expect(foreign.ok === false && foreign.error.statusCode).toBe(500);
    expect(foreign.ok === false && foreign.error.message).not.toContain(PLAINTEXT);
  });

  it("fails closed on tampered, malformed, truncated, and unsupported envelopes with no plaintext fallback", () => {
    const envelope = encryptBandsintownApiKey(PLAINTEXT, CREATOR_ID, DEDICATED_SOURCE);
    const cases = [
      tamperComponent(envelope, 2),
      tamperComponent(envelope, 3),
      tamperComponent(envelope, 4),
      "enc:v2:AAAA:BBBB:CCCC",
      "plain:v1:AAAA:BBBB:CCCC",
      envelope.slice(0, envelope.length - 3),
      `${envelope}:extra`,
      "",
      PLAINTEXT,
    ];

    for (const candidate of cases) {
      const result = decryptBandsintownApiKey(candidate, CREATOR_ID, DEDICATED_SOURCE);
      expect(result.ok, candidate).toBe(false);
      expect(result.ok === false && result.error.code).toBe("BANDSINTOWN_KEY_DECRYPT_FAILED");
    }
  });

  it("cannot read an envelope under a different dedicated key", () => {
    const envelope = encryptBandsintownApiKey(PLAINTEXT, CREATOR_ID, DEDICATED_SOURCE);
    const rotated = { ...DEDICATED_SOURCE, BANDSINTOWN_ENCRYPTION_KEY: Buffer.alloc(32, 12).toString("hex") };

    expect(decryptBandsintownApiKey(envelope, CREATOR_ID, rotated).ok).toBe(false);
  });

  it("rejects empty keys and creator ids before encrypting or decrypting", () => {
    expect(() => encryptBandsintownApiKey("", CREATOR_ID, DEDICATED_SOURCE)).toThrow(ValidationError);
    expect(() => encryptBandsintownApiKey(PLAINTEXT, "", DEDICATED_SOURCE)).toThrow(ValidationError);
    expect(() => decryptBandsintownApiKey("enc:v1:a:b:c", "", DEDICATED_SOURCE)).toThrow(ValidationError);
  });
});

describe("Bandsintown key resolution", () => {
  it("prefers the dedicated key over both fallbacks", () => {
    expect(resolveBandsintownEncryptionKey(DEDICATED_SOURCE).equals(Buffer.alloc(32, 11))).toBe(true);
    expect(resolveBandsintownEncryptionKey(DEDICATED_SOURCE)).not.toEqual(
      resolveBandsintownEncryptionKey(FALLBACK_SOURCE),
    );
  });

  it("derives a domain-separated fallback from the simulcast key when no dedicated key is set", () => {
    const derived = resolveBandsintownEncryptionKey(FALLBACK_SOURCE);

    expect(derived).toHaveLength(32);
    expect(derived.equals(resolveSimulcastEncryptionKey(FALLBACK_SOURCE))).toBe(false);
    expect(derived.equals(Buffer.from(hkdfSync(
      "sha256",
      Buffer.from(TEST_SIMULCAST_ENCRYPTION_KEY, "hex"),
      Buffer.from("snc:bandsintown-api-key:salt:v1", "utf8"),
      Buffer.from("snc:bandsintown-api-key:v1", "utf8"),
      32,
    )))).toBe(true);
  });

  it("is stable across calls and distinct from the simulcast derivation", () => {
    const first = resolveBandsintownEncryptionKey(FALLBACK_SOURCE);
    const second = resolveBandsintownEncryptionKey(FALLBACK_SOURCE);

    expect(first.equals(second)).toBe(true);
    expect(first.equals(resolveSimulcastEncryptionKey(FALLBACK_SOURCE))).toBe(false);
  });

  it("falls back to BETTER_AUTH_SECRET only when the simulcast key is absent", () => {
    const fromAuthSecret = resolveBandsintownEncryptionKey({
      BETTER_AUTH_SECRET: TEST_BETTER_AUTH_SECRET,
    });

    expect(fromAuthSecret).toHaveLength(32);
    expect(fromAuthSecret.equals(resolveBandsintownEncryptionKey(FALLBACK_SOURCE))).toBe(false);
    expect(fromAuthSecret.equals(Buffer.from(hkdfSync(
      "sha256",
      Buffer.from(TEST_BETTER_AUTH_SECRET, "utf8"),
      Buffer.from("snc:bandsintown-api-key:salt:v1", "utf8"),
      Buffer.from("snc:bandsintown-api-key:v1", "utf8"),
      32,
    )))).toBe(true);
  });

  it("accepts 32-byte keys as 64 hex characters and canonical base64 or base64url", () => {
    for (const value of [
      DEDICATED_KEY,
      Buffer.alloc(32, 7).toString("base64"),
      Buffer.alloc(32, 7).toString("base64url"),
    ]) {
      expect(decodeBandsintownEncryptionKey(value)).toHaveLength(32);
      expect(resolveBandsintownEncryptionKey({ ...FALLBACK_SOURCE, BANDSINTOWN_ENCRYPTION_KEY: value }))
        .toHaveLength(32);
    }
  });

  it("rejects a malformed dedicated key naming only BANDSINTOWN_ENCRYPTION_KEY", () => {
    const invalid = [
      "",
      "not-a-key",
      "00".repeat(31),
      "00".repeat(33),
      `${"A".repeat(43)}==`,
      `${"A".repeat(42)}B=`,
      "g".repeat(64),
    ];

    for (const value of invalid) {
      let thrown: unknown;
      try {
        decodeBandsintownEncryptionKey(value);
      } catch (error) {
        thrown = error;
      }
      expect(thrown, value).toBeInstanceOf(AppError);
      const appError = thrown as AppError;
      expect(appError.code, value).toBe("BANDSINTOWN_KEY_CONFIGURATION");
      expect(appError.message, value).toContain("BANDSINTOWN_ENCRYPTION_KEY must encode exactly 32 bytes");
      expect(appError.message, value).not.toContain("SIMULCAST_ENCRYPTION_KEY");
      if (value.length > 0) expect(appError.message, value).not.toContain(value);
    }
  });

  it("surfaces a malformed dedicated key as a configuration error rather than an unreadable envelope", () => {
    const envelope = encryptBandsintownApiKey(PLAINTEXT, CREATOR_ID, DEDICATED_SOURCE);

    expect(() => decryptBandsintownApiKey(envelope, CREATOR_ID, { ...FALLBACK_SOURCE, BANDSINTOWN_ENCRYPTION_KEY: "short" }))
      .toThrow("BANDSINTOWN_ENCRYPTION_KEY must encode exactly 32 bytes");
  });
});
