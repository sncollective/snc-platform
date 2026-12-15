import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
} from "node:crypto";

import { AppError, ValidationError, err, ok } from "@snc/shared";
import type { Result } from "@snc/shared";

const ENVELOPE_PREFIX = "enc";
const ENVELOPE_VERSION = "v1";
const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;
const KEY_BYTES = 32;
const HKDF_SALT = "snc-platform/simulcast-key-v1";
const HKDF_INFO = "simulcast_destinations:stream_key";

export type SimulcastKeyUnreadableReason =
  | "malformed"
  | "unsupported_version"
  | "authentication_failed";

/** A stored simulcast credential could not be authenticated or decoded. */
export class SimulcastKeyUnreadableError extends AppError {
  constructor(
    readonly destinationId: string,
    readonly reason: SimulcastKeyUnreadableReason,
  ) {
    super(
      "SIMULCAST_KEY_UNREADABLE",
      `Simulcast stream key for destination ${destinationId} is unreadable: ${reason}`,
      500,
    );
  }
}

export interface SimulcastEncryptionKeySource {
  readonly SIMULCAST_ENCRYPTION_KEY?: string | undefined;
  readonly BETTER_AUTH_SECRET: string;
}

interface StartupWarningLogger {
  warn(context: { event: string }, message: string): void;
}

let fallbackWarningEmitted = false;

/**
 * Emit at most one process-wide warning when a non-development/test process
 * selects the HKDF fallback. The composition root calls this once at startup;
 * the guard also prevents repeated application initialization from logging again.
 */
export const warnOnSimulcastKeyFallback = (
  source: SimulcastEncryptionKeySource & { readonly NODE_ENV?: string | undefined },
  logger: StartupWarningLogger,
): void => {
  if (
    fallbackWarningEmitted ||
    source.SIMULCAST_ENCRYPTION_KEY !== undefined ||
    source.NODE_ENV === "development" ||
    source.NODE_ENV === "test"
  ) {
    return;
  }

  fallbackWarningEmitted = true;
  logger.warn(
    { event: "simulcast_key_fallback" },
    "SIMULCAST_ENCRYPTION_KEY is not set — simulcast stream keys are encrypted with a key derived from BETTER_AUTH_SECRET; set a dedicated key on every deployed environment",
  );
};

const decodeCanonicalBase64Url = (value: string): Buffer | null => {
  if (!/^[A-Za-z0-9_-]*$/.test(value)) return null;
  const decoded = Buffer.from(value, "base64url");
  return decoded.toString("base64url") === value ? decoded : null;
};

/**
 * Decode a dedicated simulcast key from 64 hexadecimal characters, canonical
 * padded base64, or canonical unpadded base64url. The result is exactly 32 bytes.
 *
 * @throws AppError with `SIMULCAST_KEY_CONFIGURATION` when the value is empty,
 * malformed, non-canonical, or the wrong length. The error never includes the value.
 */
export const decodeSimulcastEncryptionKey = (value: string): Buffer => {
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
      "SIMULCAST_KEY_CONFIGURATION",
      "SIMULCAST_ENCRYPTION_KEY must be 64 hexadecimal characters or canonical base64/base64url encoding of exactly 32 bytes",
      500,
    );
  }
  return decoded;
};

/**
 * Resolve the AES-256 key, using the dedicated configured key when present and
 * otherwise the domain-separated HKDF-SHA256 development/test fallback.
 * Production absence is rejected by config validation before this is called.
 */
export const resolveSimulcastEncryptionKey = (
  source: SimulcastEncryptionKeySource,
): Buffer => {
  if (source.SIMULCAST_ENCRYPTION_KEY !== undefined) {
    return decodeSimulcastEncryptionKey(source.SIMULCAST_ENCRYPTION_KEY);
  }

  return Buffer.from(hkdfSync(
    "sha256",
    Buffer.from(source.BETTER_AUTH_SECRET, "utf8"),
    Buffer.from(HKDF_SALT, "utf8"),
    Buffer.from(HKDF_INFO, "utf8"),
    KEY_BYTES,
  ));
};

const destinationAad = (destinationId: string): Buffer =>
  Buffer.from(`simulcast_destinations:stream_key:v1:${destinationId}`, "utf8");

/**
 * Encrypt a nonempty third-party stream key for one destination with AES-256-GCM,
 * a fresh 12-byte IV, a 16-byte tag, and destination-bound AAD.
 *
 * @throws ValidationError before encryption for an empty plaintext or destination id.
 * @throws AppError when the configured encryption key is invalid.
 */
export const encryptSimulcastStreamKey = (
  plaintext: string,
  destinationId: string,
  source: SimulcastEncryptionKeySource,
): string => {
  if (plaintext.length === 0) {
    throw new ValidationError("Simulcast stream key must not be empty");
  }
  if (destinationId.length === 0) {
    throw new ValidationError("Simulcast destination id must not be empty");
  }

  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(
    "aes-256-gcm",
    resolveSimulcastEncryptionKey(source),
    iv,
    { authTagLength: AUTH_TAG_BYTES },
  );
  cipher.setAAD(destinationAad(destinationId));
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return [
    ENVELOPE_PREFIX,
    ENVELOPE_VERSION,
    iv.toString("base64url"),
    tag.toString("base64url"),
    ciphertext.toString("base64url"),
  ].join(":");
};

const unreadable = (
  destinationId: string,
  reason: SimulcastKeyUnreadableReason,
): Result<string, SimulcastKeyUnreadableError> =>
  err(new SimulcastKeyUnreadableError(destinationId, reason));

/**
 * Authenticate and decrypt a versioned simulcast envelope for its destination.
 * Malformed input, unsupported versions, and authentication failures return
 * `SIMULCAST_KEY_UNREADABLE`; no failure is interpreted as legacy plaintext.
 *
 * @throws ValidationError when the destination id is empty.
 * @throws AppError when the configured encryption key is invalid.
 */
export const decryptSimulcastStreamKey = (
  envelope: string,
  destinationId: string,
  source: SimulcastEncryptionKeySource,
): Result<string, SimulcastKeyUnreadableError> => {
  if (destinationId.length === 0) {
    throw new ValidationError("Simulcast destination id must not be empty");
  }

  const parts = envelope.split(":");
  if (parts.length !== 5 || parts[0] !== ENVELOPE_PREFIX) {
    return unreadable(destinationId, "malformed");
  }
  if (parts[1] !== ENVELOPE_VERSION) {
    return unreadable(destinationId, "unsupported_version");
  }

  const iv = decodeCanonicalBase64Url(parts[2] ?? "");
  const tag = decodeCanonicalBase64Url(parts[3] ?? "");
  const ciphertext = decodeCanonicalBase64Url(parts[4] ?? "");
  if (
    iv?.length !== IV_BYTES ||
    tag?.length !== AUTH_TAG_BYTES ||
    ciphertext === null ||
    ciphertext.length === 0
  ) {
    return unreadable(destinationId, "malformed");
  }

  // Resolved outside the try: an invalid configured key is a configuration error, not
  // an unreadable envelope, and must surface as such.
  const key = resolveSimulcastEncryptionKey(source);
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, iv, { authTagLength: AUTH_TAG_BYTES });
    decipher.setAAD(destinationAad(destinationId));
    decipher.setAuthTag(tag);
    return ok(Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]).toString("utf8"));
  } catch {
    return unreadable(destinationId, "authentication_failed");
  }
};

/**
 * True when a stored value is recognized legacy plaintext: nonempty and without
 * the reserved `enc:` envelope marker. Every other value is read only through the
 * authenticated envelope path, so a malformed envelope never passes as a key.
 */
export const isLegacySimulcastStreamKey = (storedValue: string): boolean =>
  storedValue.length > 0 && !storedValue.startsWith(`${ENVELOPE_PREFIX}:`);

/**
 * Explicitly read a pre-encryption plaintext row during the compatibility window.
 * Values beginning with `enc:` and empty values fail closed instead of being
 * returned as credentials.
 *
 * @throws ValidationError when the destination id is empty.
 */
export const readLegacySimulcastStreamKey = (
  storedValue: string,
  destinationId: string,
): Result<string, SimulcastKeyUnreadableError> => {
  if (destinationId.length === 0) {
    throw new ValidationError("Simulcast destination id must not be empty");
  }
  if (!isLegacySimulcastStreamKey(storedValue)) {
    return unreadable(destinationId, "malformed");
  }
  return ok(storedValue);
};

/**
 * Read a stored credential through the authenticated envelope path or the explicit
 * legacy compatibility path. Callers must handle the typed unreadable result.
 *
 * @throws ValidationError when the destination id is empty.
 * @throws AppError when the configured encryption key is invalid.
 */
export const readStoredSimulcastStreamKey = (
  storedValue: string,
  destinationId: string,
  source: SimulcastEncryptionKeySource,
): Result<string, SimulcastKeyUnreadableError> =>
  isLegacySimulcastStreamKey(storedValue)
    ? readLegacySimulcastStreamKey(storedValue, destinationId)
    : decryptSimulcastStreamKey(storedValue, destinationId, source);

/**
 * Derive the only permitted management prefix: no characters for keys of length
 * eight or less, and exactly eight characters for longer keys.
 */
export const deriveSimulcastStreamKeyPrefix = (plaintext: string): string =>
  plaintext.length <= 8 ? "" : plaintext.slice(0, 8);
