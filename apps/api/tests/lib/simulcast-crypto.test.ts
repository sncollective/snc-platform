import { describe, expect, it, vi } from "vitest";

import {
  decodeSimulcastEncryptionKey,
  decryptSimulcastStreamKey,
  deriveSimulcastStreamKeyPrefix,
  encryptSimulcastStreamKey,
  isLegacySimulcastStreamKey,
  readLegacySimulcastStreamKey,
  readStoredSimulcastStreamKey,
  resolveSimulcastEncryptionKey,
} from "../../src/lib/simulcast-crypto.js";
import {
  TEST_BETTER_AUTH_SECRET,
  TEST_SIMULCAST_ENCRYPTION_KEY,
} from "../helpers/test-constants.js";

const SOURCE = {
  BETTER_AUTH_SECRET: TEST_BETTER_AUTH_SECRET,
  SIMULCAST_ENCRYPTION_KEY: TEST_SIMULCAST_ENCRYPTION_KEY,
};
const PLAINTEXT = "sk_live_sensitive_key";
const DESTINATION_ID = "destination-1";

const decrypt = (envelope: string, destinationId = DESTINATION_ID, source = SOURCE) => {
  const result = decryptSimulcastStreamKey(envelope, destinationId, source);
  if (!result.ok) throw result.error;
  return result.value;
};

const tamperComponent = (envelope: string, index: number): string => {
  const parts = envelope.split(":");
  const value = Buffer.from(parts[index] ?? "", "base64url");
  value[0] = (value[0] ?? 0) ^ 1;
  parts[index] = value.toString("base64url");
  return parts.join(":");
};

const BASE64URL_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

/**
 * Re-spell a base64url segment so it still decodes to the same bytes under a
 * permissive decoder, but is no longer the canonical encoding: the bits of its
 * final character that fall beyond the byte count are set instead of zero.
 * Returns null when the segment has no such slack bits.
 */
const nonCanonicalSpelling = (segment: string): string | null => {
  const decoded = Buffer.from(segment, "base64url");
  const slackBits = (segment.length * 6) % 8;
  if (slackBits === 0 || segment.length === 0) return null;
  const last = BASE64URL_ALPHABET.indexOf(segment.at(-1) ?? "");
  const flipped = (last & ~((1 << slackBits) - 1)) | 1;
  if (flipped === last) return null;
  return `${segment.slice(0, -1)}${BASE64URL_ALPHABET[flipped]}`;
};

describe("simulcast stream-key envelopes", () => {
  it("round-trips UTF-8 plaintext with the exact versioned envelope shape", () => {
    const envelope = encryptSimulcastStreamKey(PLAINTEXT, DESTINATION_ID, SOURCE);
    const parts = envelope.split(":");

    expect(parts).toHaveLength(5);
    expect(parts.slice(0, 2)).toEqual(["enc", "v1"]);
    expect(Buffer.from(parts[2]!, "base64url")).toHaveLength(12);
    expect(Buffer.from(parts[3]!, "base64url")).toHaveLength(16);
    expect(Buffer.from(parts[4]!, "base64url").length).toBeGreaterThan(0);
    expect(envelope).not.toContain(PLAINTEXT);
    expect(decrypt(envelope)).toBe(PLAINTEXT);
  });

  it("uses a fresh IV and envelope for every encryption", () => {
    const first = encryptSimulcastStreamKey(PLAINTEXT, DESTINATION_ID, SOURCE);
    const second = encryptSimulcastStreamKey(PLAINTEXT, DESTINATION_ID, SOURCE);

    expect(first).not.toBe(second);
    expect(first.split(":")[2]).not.toBe(second.split(":")[2]);
    expect(decrypt(first)).toBe(PLAINTEXT);
    expect(decrypt(second)).toBe(PLAINTEXT);
  });

  it("rejects empty plaintext and destination ids before encryption", () => {
    expect(() => encryptSimulcastStreamKey("", DESTINATION_ID, SOURCE)).toThrow(
      "stream key must not be empty",
    );
    expect(() => encryptSimulcastStreamKey(PLAINTEXT, "", SOURCE)).toThrow(
      "destination id must not be empty",
    );
    expect(() => decryptSimulcastStreamKey("enc:v1:a:b:c", "", SOURCE)).toThrow(
      "destination id must not be empty",
    );
  });

  it("refuses the wrong key, destination AAD, and an envelope moved between rows", () => {
    const envelope = encryptSimulcastStreamKey(PLAINTEXT, DESTINATION_ID, SOURCE);
    const other = encryptSimulcastStreamKey(PLAINTEXT, "destination-2", SOURCE);
    const wrongKey = {
      ...SOURCE,
      SIMULCAST_ENCRYPTION_KEY: "ff".repeat(32),
    };

    for (const result of [
      decryptSimulcastStreamKey(envelope, DESTINATION_ID, wrongKey),
      decryptSimulcastStreamKey(envelope, "destination-2", SOURCE),
      decryptSimulcastStreamKey(other, DESTINATION_ID, SOURCE),
    ]) {
      expect(result).toMatchObject({
        ok: false,
        error: { code: "SIMULCAST_KEY_UNREADABLE", reason: "authentication_failed" },
      });
    }
  });

  it.each([2, 3, 4])("refuses a bit flip in envelope component %i", (index) => {
    const envelope = encryptSimulcastStreamKey(PLAINTEXT, DESTINATION_ID, SOURCE);
    const tampered = tamperComponent(envelope, index);

    const result = decryptSimulcastStreamKey(tampered, DESTINATION_ID, SOURCE);
    expect(result).toMatchObject({
      ok: false,
      error: { code: "SIMULCAST_KEY_UNREADABLE" },
    });
    expect(JSON.stringify(result)).not.toContain(PLAINTEXT);
    expect(JSON.stringify(result)).not.toContain(tampered);
  });

  it.each([
    "enc:v1",
    "enc:v1:AA:AA:AA",
    "enc:v1:AA:AA:AA:extra",
    "enc:v1:not!canonical:AA:AA",
    `enc:v1:${"A".repeat(16)}:${"A".repeat(22)}:`,
    `enc:v1:${Buffer.alloc(11).toString("base64url")}:${Buffer.alloc(16).toString("base64url")}:YQ`,
    `enc:v1:${Buffer.alloc(12).toString("base64url")}:${Buffer.alloc(15).toString("base64url")}:YQ`,
    "enc:v2:AAAAAAAAAAAAAAAA:AAAAAAAAAAAAAAAAAAAAAA:YQ",
  ])("fails closed for malformed or unsupported input: %s", (stored) => {
    const result = readStoredSimulcastStreamKey(stored, DESTINATION_ID, SOURCE);

    expect(result).toMatchObject({
      ok: false,
      error: { code: "SIMULCAST_KEY_UNREADABLE" },
    });
    expect(JSON.stringify(result)).not.toContain(stored);
  });

  it("reads non-envelope values only through the explicit legacy compatibility path", () => {
    expect(readLegacySimulcastStreamKey(PLAINTEXT, DESTINATION_ID)).toEqual({
      ok: true,
      value: PLAINTEXT,
    });
    expect(readStoredSimulcastStreamKey(PLAINTEXT, DESTINATION_ID, SOURCE)).toEqual({
      ok: true,
      value: PLAINTEXT,
    });
    expect(readLegacySimulcastStreamKey("enc:legacy-looking", DESTINATION_ID)).toMatchObject({
      ok: false,
      error: { code: "SIMULCAST_KEY_UNREADABLE", reason: "malformed" },
    });
    expect(readStoredSimulcastStreamKey("", DESTINATION_ID, SOURCE)).toMatchObject({
      ok: false,
      error: { code: "SIMULCAST_KEY_UNREADABLE", reason: "malformed" },
    });
  });

  it("recognizes as legacy only a nonempty value without the reserved envelope marker", () => {
    expect(isLegacySimulcastStreamKey(PLAINTEXT)).toBe(true);
    expect(isLegacySimulcastStreamKey("enc")).toBe(true);
    expect(isLegacySimulcastStreamKey("enc-")).toBe(true);
    expect(isLegacySimulcastStreamKey("")).toBe(false);
    expect(isLegacySimulcastStreamKey("enc:")).toBe(false);
    expect(isLegacySimulcastStreamKey("enc:v1:AAAA:BBBB:CCCC")).toBe(false);
    expect(isLegacySimulcastStreamKey(encryptSimulcastStreamKey(PLAINTEXT, DESTINATION_ID, SOURCE))).toBe(false);
  });

  it.each([3, 4])("refuses a non-canonical base64url spelling of envelope component %i a lenient decoder would accept", (index) => {
    // 22 bytes: neither the ciphertext nor the 16-byte tag lands on a byte boundary.
    const envelope = encryptSimulcastStreamKey(`${PLAINTEXT}!`, DESTINATION_ID, SOURCE);
    const parts = envelope.split(":");
    const lenient = nonCanonicalSpelling(parts[index] ?? "");
    if (lenient === null) throw new Error("the fixture segment has no slack bits to re-spell");
    expect(Buffer.from(lenient, "base64url")).toEqual(Buffer.from(parts[index] ?? "", "base64url"));
    parts[index] = lenient;

    const result = readStoredSimulcastStreamKey(parts.join(":"), DESTINATION_ID, SOURCE);

    expect(result).toMatchObject({
      ok: false,
      error: { code: "SIMULCAST_KEY_UNREADABLE", reason: "malformed" },
    });
  });

  it("names a wrong row, a wrong key, and tampering by a fixed reason that carries no key material", () => {
    const envelope = encryptSimulcastStreamKey(PLAINTEXT, DESTINATION_ID, SOURCE);

    for (const result of [
      readStoredSimulcastStreamKey(envelope, "destination-2", SOURCE),
      readStoredSimulcastStreamKey(envelope, DESTINATION_ID, { ...SOURCE, SIMULCAST_ENCRYPTION_KEY: "ff".repeat(32) }),
      readStoredSimulcastStreamKey(tamperComponent(envelope, 4), DESTINATION_ID, SOURCE),
      readStoredSimulcastStreamKey("enc:v2:AAAA:BBBB:CCCC", DESTINATION_ID, SOURCE),
      readStoredSimulcastStreamKey("enc:v1:AAAA", DESTINATION_ID, SOURCE),
    ]) {
      expect(result.ok).toBe(false);
      if (result.ok) throw new Error("expected an unreadable result");
      const serialized = `${result.error.code} ${result.error.message} ${JSON.stringify(result.error.reason)}`;
      expect(serialized).not.toContain(PLAINTEXT);
      expect(serialized).not.toContain(envelope);
      expect(serialized).not.toContain(SOURCE.SIMULCAST_ENCRYPTION_KEY);
    }
  });

  it("reports an invalid configured key as a configuration error, not as an unreadable envelope", () => {
    const envelope = encryptSimulcastStreamKey(PLAINTEXT, DESTINATION_ID, SOURCE);
    const misconfigured = { ...SOURCE, SIMULCAST_ENCRYPTION_KEY: PLAINTEXT };

    expect(() => decryptSimulcastStreamKey(envelope, DESTINATION_ID, misconfigured)).toThrowError(
      expect.objectContaining({ code: "SIMULCAST_KEY_CONFIGURATION" }),
    );
    expect(() => readStoredSimulcastStreamKey(envelope, DESTINATION_ID, misconfigured)).toThrowError(
      expect.objectContaining({ code: "SIMULCAST_KEY_CONFIGURATION" }),
    );
    // A legacy row needs no key and still reads.
    expect(readStoredSimulcastStreamKey("legacy-key", DESTINATION_ID, misconfigured)).toEqual({
      ok: true,
      value: "legacy-key",
    });
  });

  it("does not expose plaintext or ciphertext in thrown configuration errors", () => {
    expect(() => encryptSimulcastStreamKey(PLAINTEXT, DESTINATION_ID, {
      ...SOURCE,
      SIMULCAST_ENCRYPTION_KEY: PLAINTEXT,
    })).toThrowError(expect.not.objectContaining({
      message: expect.stringContaining(PLAINTEXT),
    }));
  });
});

describe("simulcast prefix policy", () => {
  it.each([1, 4, 6, 8, 9, 12, 500])("applies the cutoff at length %i", (length) => {
    const plaintext = "x".repeat(length);
    const prefix = deriveSimulcastStreamKeyPrefix(plaintext);

    expect(prefix).toBe(length <= 8 ? "" : plaintext.slice(0, 8));
    expect(prefix.length).toBeLessThan(plaintext.length);
  });

  it("never reveals a complete nonempty key at any supported length", () => {
    for (let length = 1; length <= 500; length += 1) {
      const plaintext = "k".repeat(length);
      const prefix = deriveSimulcastStreamKeyPrefix(plaintext);
      expect(prefix).toBe(length <= 8 ? "" : "k".repeat(8));
      expect(prefix.length).toBeLessThan(plaintext.length);
    }
    expect(deriveSimulcastStreamKeyPrefix("sixchr")).toBe("");
    expect(deriveSimulcastStreamKeyPrefix("sk_valid")).toBe("");
  });
});

describe("simulcast encryption key configuration", () => {
  it("matches the fixed HKDF fallback vector", () => {
    expect(resolveSimulcastEncryptionKey({
      BETTER_AUTH_SECRET: TEST_BETTER_AUTH_SECRET,
    }).toString("hex")).toBe("12be04a3dab270353f7246ac74085b2a290ef2b092744f4ab91559a59ddce924");
  });

  it("prefers the dedicated key over the fallback", () => {
    expect(resolveSimulcastEncryptionKey(SOURCE).toString("hex")).toBe(
      TEST_SIMULCAST_ENCRYPTION_KEY,
    );
  });

  it("accepts canonical base64 and base64url encodings of 32 bytes", () => {
    const key = Buffer.alloc(32, 7);
    expect(decodeSimulcastEncryptionKey(key.toString("base64"))).toEqual(key);
    expect(decodeSimulcastEncryptionKey(key.toString("base64url"))).toEqual(key);
  });

  it.each(["", "abc", "00".repeat(31), "g".repeat(64), `${"A".repeat(43)}==`])(
    "rejects malformed, non-canonical, empty, and wrong-length values: %j",
    (value) => {
      expect(() => decodeSimulcastEncryptionKey(value)).toThrow(
        "SIMULCAST_ENCRYPTION_KEY must",
      );
    },
  );
});

describe("simulcast fallback startup warning", () => {
  it.each([undefined, "staging"])("warns exactly once for NODE_ENV=%s", async (nodeEnv) => {
    vi.resetModules();
    const { warnOnSimulcastKeyFallback } = await import("../../src/lib/simulcast-crypto.js");
    const logger = { warn: vi.fn() };
    const source = { BETTER_AUTH_SECRET: TEST_BETTER_AUTH_SECRET, NODE_ENV: nodeEnv };

    warnOnSimulcastKeyFallback(source, logger);
    warnOnSimulcastKeyFallback(source, logger);

    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(logger.warn).toHaveBeenCalledWith(
      { event: "simulcast_key_fallback" },
      expect.not.stringContaining(TEST_BETTER_AUTH_SECRET),
    );
    const logged = JSON.stringify(logger.warn.mock.calls);
    expect(logged).not.toContain(TEST_BETTER_AUTH_SECRET);
    expect(logged).not.toContain(String(nodeEnv));
  });

  it.each(["development", "test"])("stays quiet for NODE_ENV=%s", async (nodeEnv) => {
    vi.resetModules();
    const { warnOnSimulcastKeyFallback } = await import("../../src/lib/simulcast-crypto.js");
    const logger = { warn: vi.fn() };

    warnOnSimulcastKeyFallback({ BETTER_AUTH_SECRET: TEST_BETTER_AUTH_SECRET, NODE_ENV: nodeEnv }, logger);
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it("stays quiet with a dedicated key", async () => {
    vi.resetModules();
    const { warnOnSimulcastKeyFallback } = await import("../../src/lib/simulcast-crypto.js");
    const logger = { warn: vi.fn() };

    warnOnSimulcastKeyFallback({ ...SOURCE, NODE_ENV: "staging" }, logger);
    expect(logger.warn).not.toHaveBeenCalled();
  });
});
