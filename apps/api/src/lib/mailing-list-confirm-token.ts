import { createHmac, hkdfSync, timingSafeEqual } from "node:crypto";

import { z } from "zod";

import { MAILING_LIST_CONFIRM_TOKEN_TTL_HOURS, ValidationError, err, ok } from "@snc/shared";
import type { Result } from "@snc/shared";

// ── Constants ──

/** How long a confirmation link stays usable after the signup email goes out. */
export const MAILING_LIST_CONFIRM_TOKEN_TTL_MS =
  MAILING_LIST_CONFIRM_TOKEN_TTL_HOURS * 60 * 60 * 1_000;

/**
 * HKDF salt and info of the signing key. A domain of their own, apart from the unsubscribe,
 * simulcast and Bandsintown derivations: a confirmation link signed under this key fails the
 * signature check of every other token purpose that shares the secret, and vice versa.
 */
export const MAILING_LIST_CONFIRM_TOKEN_HKDF_SALT = "snc:mailing-list-confirm:salt:v1";
export const MAILING_LIST_CONFIRM_TOKEN_HKDF_INFO = "snc:mailing-list-confirm:v1";

const TOKEN_VERSION = 1;
const KEY_BYTES = 32;
const MAX_ID_LENGTH = 128;
const MAX_VERSION_LENGTH = 64;
const MAX_TOKEN_LENGTH = 2048;
/** `<payload>.<signature>`, both unpadded base64url; a 32-byte HMAC-SHA256 signature is 43 characters. */
const TOKEN_PATTERN = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/;

// ── Public Types ──

/** The env value the signing key is derived from; the parsed app `Config` satisfies it. */
export interface MailingListConfirmTokenKeySource {
  readonly BETTER_AUTH_SECRET: string;
}

/**
 * Why a confirmation link was refused. A fixed vocabulary: it never carries any part of the
 * token. `superseded` and `not_found` are decided against the subscriber row, not the token,
 * and are raised by the service that applies the link.
 */
export type MailingListConfirmTokenRejectionReason =
  | "malformed"
  | "tampered"
  | "unsupported_version"
  | "expired"
  /** Issued at or before the subscriber's last unsubscribe: the link predates the opt-out. */
  | "superseded"
  /** The subscriber it names no longer exists. */
  | "not_found";

/**
 * A confirmation link that cannot be honored. `reason` is for logs only: the message is the
 * same for every reason, so the response does not tell a caller which check failed, or whether
 * the subscriber exists. `subscriberId` names the subscriber a link that verified pointed at, so
 * the caller's one refusal log can carry it; it is undefined when the link itself was refused.
 */
export class InvalidMailingListConfirmTokenError extends ValidationError {
  readonly subscriberId: string | undefined;

  constructor(
    readonly reason: MailingListConfirmTokenRejectionReason,
    subscriberId?: string,
  ) {
    super("Invalid or expired confirmation link");
    this.subscriberId = subscriberId;
  }
}

/** What a link is signed for: the subscriber, and the copy the subscriber agreed to at signup. */
export interface MailingListConfirmClaims {
  readonly subscriberId: string;
  readonly policyVersion: string;
  readonly consentTextVersion: string;
}

export interface VerifiedMailingListConfirmToken extends MailingListConfirmClaims {
  /** Epoch milliseconds: the instant the signup that triggered this link was accepted. */
  readonly issuedAt: number;
  /** Epoch milliseconds. The link is refused from this instant on. */
  readonly expiresAt: number;
}

// ── Private Helpers ──

/**
 * `iat` and `exp` are in milliseconds, not the seconds the unsubscribe token uses, because
 * `issuedAt` is compared against the subscriber's `unsubscribedAt` to refuse a link that
 * predates an opt-out; whole seconds would misplace that comparison within the same second.
 */
const ClaimsSchema = z
  .object({
    v: z.literal(TOKEN_VERSION),
    sid: z.string().min(1).max(MAX_ID_LENGTH),
    pv: z.string().min(1).max(MAX_VERSION_LENGTH),
    cv: z.string().min(1).max(MAX_VERSION_LENGTH),
    iat: z.number().int().nonnegative(),
    exp: z.number().int().nonnegative(),
  })
  .strict();

const deriveSigningKey = (source: MailingListConfirmTokenKeySource): Buffer =>
  Buffer.from(
    hkdfSync(
      "sha256",
      Buffer.from(source.BETTER_AUTH_SECRET, "utf8"),
      Buffer.from(MAILING_LIST_CONFIRM_TOKEN_HKDF_SALT, "utf8"),
      Buffer.from(MAILING_LIST_CONFIRM_TOKEN_HKDF_INFO, "utf8"),
      KEY_BYTES,
    ),
  );

/** HMAC-SHA256 over the exact payload segment, as unpadded base64url. */
const signPayloadSegment = (payloadSegment: string, key: Buffer): string =>
  createHmac("sha256", key).update(payloadSegment, "ascii").digest("base64url");

/** Decode the signed claims, or `null` when they are not readable JSON. */
const decodeClaims = (payloadSegment: string): unknown => {
  try {
    return JSON.parse(Buffer.from(payloadSegment, "base64url").toString("utf8"));
  } catch {
    return null;
  }
};

// ── Public API ──

/**
 * Sign a mailing-list confirmation link: `<base64url(payload)>.<base64url(signature)>`, where
 * the payload is `{ v, sid, pv, cv, iat, exp }` with `iat`/`exp` in Unix milliseconds and
 * `exp = iat + 48 hours`. The token holds the subscriber id and the version identifiers of the
 * copy the subscriber agreed to; never an email address or a name. Deterministic for a given
 * claims object and instant.
 *
 * @param nowMs - Injected clock; defaults to `Date.now()`.
 * @throws {ValidationError} When `subscriberId` is empty or longer than 128 characters.
 */
export const signMailingListConfirmToken = (
  claims: MailingListConfirmClaims,
  source: MailingListConfirmTokenKeySource,
  nowMs: number = Date.now(),
): string => {
  if (claims.subscriberId.length === 0 || claims.subscriberId.length > MAX_ID_LENGTH) {
    throw new ValidationError(
      `Subscriber id must be between 1 and ${MAX_ID_LENGTH} characters`,
    );
  }

  const payloadSegment = Buffer.from(
    JSON.stringify({
      v: TOKEN_VERSION,
      sid: claims.subscriberId,
      pv: claims.policyVersion,
      cv: claims.consentTextVersion,
      iat: nowMs,
      exp: nowMs + MAILING_LIST_CONFIRM_TOKEN_TTL_MS,
    }),
    "utf8",
  ).toString("base64url");

  return `${payloadSegment}.${signPayloadSegment(payloadSegment, deriveSigningKey(source))}`;
};

/**
 * Verify a confirmation link's signature and expiry. The signature is compared over the payload
 * segment as transmitted, in constant time, before the payload is read, so a re-encoded or
 * altered payload fails as a bad signature rather than being interpreted.
 *
 * @param nowMs - Injected clock; defaults to `Date.now()`.
 * @returns The subscriber and consent versions the link was signed for, or
 *   `InvalidMailingListConfirmTokenError` with the reason: `malformed` (not the token shape, or
 *   signed claims that do not parse), `tampered` (signature mismatch), `unsupported_version`
 *   (a `v` other than the one this module signs) or `expired` (`nowMs` has reached `exp`).
 */
export const verifyMailingListConfirmToken = (
  token: string,
  source: MailingListConfirmTokenKeySource,
  nowMs: number = Date.now(),
): Result<VerifiedMailingListConfirmToken, InvalidMailingListConfirmTokenError> => {
  if (token.length > MAX_TOKEN_LENGTH || !TOKEN_PATTERN.test(token)) {
    return err(new InvalidMailingListConfirmTokenError("malformed"));
  }

  const separatorIndex = token.indexOf(".");
  const payloadSegment = token.slice(0, separatorIndex);
  // Both operands are 43 ASCII bytes once the shape check has passed, so they compare directly.
  const signatureMatches = timingSafeEqual(
    Buffer.from(token.slice(separatorIndex + 1), "ascii"),
    Buffer.from(signPayloadSegment(payloadSegment, deriveSigningKey(source)), "ascii"),
  );
  if (!signatureMatches) {
    return err(new InvalidMailingListConfirmTokenError("tampered"));
  }

  // Only a token this key signed gets here, so the payload is the JSON this module emitted.
  const claims = ClaimsSchema.safeParse(decodeClaims(payloadSegment));
  if (!claims.success) {
    const wrongVersion = claims.error.issues.some((issue) => issue.path[0] === "v");
    return err(
      new InvalidMailingListConfirmTokenError(wrongVersion ? "unsupported_version" : "malformed"),
    );
  }

  if (nowMs >= claims.data.exp) {
    return err(new InvalidMailingListConfirmTokenError("expired"));
  }
  return ok({
    subscriberId: claims.data.sid,
    policyVersion: claims.data.pv,
    consentTextVersion: claims.data.cv,
    issuedAt: claims.data.iat,
    expiresAt: claims.data.exp,
  });
};
