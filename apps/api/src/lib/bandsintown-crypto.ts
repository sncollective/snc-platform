import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
} from "node:crypto";

import { AppError, ValidationError, err, ok } from "@snc/shared";
import type { Result } from "@snc/shared";

import { decodeSimulcastEncryptionKey } from "./simulcast-crypto.js";

// ── Constants ──

const ENVELOPE_PREFIX = "enc";
const ENVELOPE_VERSION = "v1";
const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;
const KEY_BYTES = 32;
// Distinct from the simulcast derivation on purpose: one fallback secret never
// yields the same AES key for two domains.
const HKDF_SALT = "snc:bandsintown-api-key:salt:v1";
const HKDF_INFO = "snc:bandsintown-api-key:v1";

// ── Public Types ──

/** The env values the key resolver reads; the parsed app `Config` satisfies it. */
export interface BandsintownEncryptionKeySource {
  readonly BANDSINTOWN_ENCRYPTION_KEY?: string | undefined;
  readonly SIMULCAST_ENCRYPTION_KEY?: string | undefined;
  readonly BETTER_AUTH_SECRET: string;
}

// ── Private Helpers ──

const decodeCanonicalBase64Url = (value: string): Buffer | null => {
  if (!/^[A-Za-z0-9_-]*$/.test(value)) return null;
  const decoded = Buffer.from(value, "base64url");
  return decoded.toString("base64url") === value ? decoded : null;
};

const creatorAad = (creatorId: string): Buffer =>
  Buffer.from(`creator_bandsintown_configs:api_key:v1:${creatorId}`, "utf8");

// ── Public API ──

/**
 * Decode the dedicated Bandsintown key from 64 hexadecimal characters, canonical padded
 * base64, or canonical unpadded base64url. The result is exactly 32 bytes.
 *
 * @throws AppError with `BANDSINTOWN_KEY_CONFIGURATION` when the value is empty, malformed,
 * non-canonical, or the wrong length. The error never includes the value or names any other key.
 */
export const decodeBandsintownEncryptionKey = (value: string): Buffer => {
  let decoded: Buffer | null = null;

  if (/^[A-Fa-f0-9]{64}$/.test(value)) {
    decoded = Buffer.from(value, "hex");
  } else if (/^[A-Za-z0-9+/]{43}=$/.test(value)) {
    const candidate = Buffer.from(value, "base64");
    if (candidate.toString("base64") === value) decoded = candidate;
  } else if (/^[A-Za-z0-9_-]{43}$/.test(value)) {
    decoded = decodeCanonicalBase64Url(value);
  }

  if (decoded?.length !== KEY_BYTES) {
    throw new AppError(
      "BANDSINTOWN_KEY_CONFIGURATION",
      "BANDSINTOWN_ENCRYPTION_KEY must encode exactly 32 bytes as 64 hex characters or canonical base64/base64url",
      500,
    );
  }
  return decoded;
};

/**
 * Resolve the AES-256 key for Bandsintown API keys: the dedicated `BANDSINTOWN_ENCRYPTION_KEY`
 * when set, otherwise a domain-separated HKDF-SHA256 derivation. The fallback takes its input
 * keying material from the dedicated simulcast key (required in production) and only then, in
 * non-production environments, from `BETTER_AUTH_SECRET`. Rotating whichever secret is used
 * invalidates every stored Bandsintown key.
 *
 * @throws AppError with `BANDSINTOWN_KEY_CONFIGURATION` when the dedicated key is set but malformed.
 */
export const resolveBandsintownEncryptionKey = (
  source: BandsintownEncryptionKeySource,
): Buffer => {
  if (source.BANDSINTOWN_ENCRYPTION_KEY !== undefined) {
    return decodeBandsintownEncryptionKey(source.BANDSINTOWN_ENCRYPTION_KEY);
  }

  const inputKeyingMaterial = source.SIMULCAST_ENCRYPTION_KEY !== undefined
    ? decodeSimulcastEncryptionKey(source.SIMULCAST_ENCRYPTION_KEY)
    : Buffer.from(source.BETTER_AUTH_SECRET, "utf8");

  return Buffer.from(hkdfSync(
    "sha256",
    inputKeyingMaterial,
    Buffer.from(HKDF_SALT, "utf8"),
    Buffer.from(HKDF_INFO, "utf8"),
    KEY_BYTES,
  ));
};

/**
 * Encrypt a Bandsintown API key for one creator with AES-256-GCM, a fresh 12-byte IV, a
 * 16-byte tag, and creator-bound AAD, as a `enc:v1:<iv>:<tag>:<ct>` envelope.
 *
 * @throws ValidationError for an empty key or creator id.
 * @throws AppError when the configured encryption key is invalid.
 */
export const encryptBandsintownApiKey = (
  plaintext: string,
  creatorId: string,
  source: BandsintownEncryptionKeySource,
): string => {
  if (plaintext.length === 0) {
    throw new ValidationError("Bandsintown API key must not be empty");
  }
  if (creatorId.length === 0) {
    throw new ValidationError("Creator id must not be empty");
  }

  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(
    "aes-256-gcm",
    resolveBandsintownEncryptionKey(source),
    iv,
    { authTagLength: AUTH_TAG_BYTES },
  );
  cipher.setAAD(creatorAad(creatorId));
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();

  return [
    ENVELOPE_PREFIX,
    ENVELOPE_VERSION,
    iv.toString("base64url"),
    tag.toString("base64url"),
    ciphertext.toString("base64url"),
  ].join(":");
};

/**
 * Authenticate and decrypt a creator's stored Bandsintown API key envelope. There is no
 * plaintext fallback: a malformed envelope, an unsupported version, or a tag mismatch all
 * return `BANDSINTOWN_KEY_DECRYPT_FAILED` (500) without revealing which check failed.
 *
 * @throws ValidationError when the creator id is empty.
 * @throws AppError when the configured encryption key is invalid.
 */
export const decryptBandsintownApiKey = (
  envelope: string,
  creatorId: string,
  source: BandsintownEncryptionKeySource,
): Result<string, AppError> => {
  if (creatorId.length === 0) {
    throw new ValidationError("Creator id must not be empty");
  }

  const parts = envelope.split(":");
  if (parts.length !== 5 || parts[0] !== ENVELOPE_PREFIX || parts[1] !== ENVELOPE_VERSION) {
    return decryptFailed();
  }

  const iv = decodeCanonicalBase64Url(parts[2] ?? "");
  const tag = decodeCanonicalBase64Url(parts[3] ?? "");
  const ciphertext = decodeCanonicalBase64Url(parts[4] ?? "");
  if (iv?.length !== IV_BYTES || tag?.length !== AUTH_TAG_BYTES || ciphertext === null || ciphertext.length === 0) {
    return decryptFailed();
  }

  // Resolved outside the try: an invalid configured key is a configuration error, not an
  // unreadable envelope, and must surface as such.
  const key = resolveBandsintownEncryptionKey(source);
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, iv, { authTagLength: AUTH_TAG_BYTES });
    decipher.setAAD(creatorAad(creatorId));
    decipher.setAuthTag(tag);
    return ok(Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8"));
  } catch {
    return decryptFailed();
  }
};

const decryptFailed = (): Result<never, AppError> =>
  err(new AppError(
    "BANDSINTOWN_KEY_DECRYPT_FAILED",
    "The stored Bandsintown API key could not be decrypted; re-enter it in the calendar settings",
    500,
  ));
