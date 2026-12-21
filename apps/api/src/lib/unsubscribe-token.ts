import { createHmac, hkdfSync, timingSafeEqual } from "node:crypto";

import { z } from "zod";

import {
  EMAIL_UNSUBSCRIBE_TOKEN_TTL_DAYS,
  ValidationError,
  err,
  ok,
} from "@snc/shared";
import type { Result } from "@snc/shared";

// ── Constants ──

/** How long a signed token stays valid; the shared day count, so old email links keep working. */
export const UNSUBSCRIBE_TOKEN_TTL_MS = EMAIL_UNSUBSCRIBE_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1_000;

/**
 * HKDF salt and info of the signing key. Domain-separated from the simulcast, Bandsintown and
 * mailing-list-confirm derivations on purpose, so one shared secret never yields the same key
 * for two domains.
 */
export const UNSUBSCRIBE_TOKEN_HKDF_SALT = "snc:email-unsubscribe:salt:v1";
export const UNSUBSCRIBE_TOKEN_HKDF_INFO = "snc:email-unsubscribe:v1";

/** Version of the token that names an account by user id. */
const USER_TOKEN_VERSION = 1;
/** Version of the token that names a mailing-list subscriber by subscriber id. */
const MAILING_LIST_TOKEN_VERSION = 2;
const KEY_BYTES = 32;
const MAX_ID_LENGTH = 128;
const MAX_TOKEN_LENGTH = 2048;
/** `<payload>.<signature>`, both unpadded base64url; a 32-byte HMAC-SHA256 signature is 43 characters. */
const TOKEN_PATTERN = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/;

// ── Public Types ──

/** The env value the signing key is derived from; the parsed app `Config` satisfies it. */
export interface UnsubscribeTokenKeySource {
  readonly BETTER_AUTH_SECRET: string;
}

/** Why a token was refused. A fixed vocabulary: it never carries any part of the token. */
export type UnsubscribeTokenRejectionReason =
  | "malformed"
  | "tampered"
  | "unsupported_version"
  | "expired";

/**
 * A token that cannot be honored. `reason` is for logs only: the message is the same for every
 * reason, so the response does not tell a caller which check a token failed.
 */
export class InvalidUnsubscribeTokenError extends ValidationError {
  constructor(readonly reason: UnsubscribeTokenRejectionReason) {
    super("Invalid or expired unsubscribe link");
  }
}

/**
 * What a verified token names. Both kinds opt out of every email for the address, and the
 * service applies the opt-out to both the account and the mailing list, so the kind decides
 * only which row supplies the address.
 */
export type VerifiedUnsubscribeToken =
  | {
      readonly kind: "user";
      readonly userId: string;
      /** Epoch milliseconds. The token is refused from this instant on. */
      readonly expiresAt: number;
    }
  | {
      readonly kind: "mailing_list";
      readonly subscriberId: string;
      /** Epoch milliseconds. The token is refused from this instant on. */
      readonly expiresAt: number;
    };

// ── Private Helpers ──

const TokenTimes = {
  iat: z.number().int().nonnegative(),
  exp: z.number().int().nonnegative(),
} as const;

/**
 * The claims of each version, both strict. The two versions share one signing key; what keeps
 * a token of one version from being honored as the other is that the signed claims name the
 * version, and each version's shape admits nothing of the other's.
 */
const UserClaimsSchema = z
  .object({ v: z.literal(USER_TOKEN_VERSION), uid: z.string().min(1).max(MAX_ID_LENGTH), ...TokenTimes })
  .strict();

const MailingListClaimsSchema = z
  .object({
    v: z.literal(MAILING_LIST_TOKEN_VERSION),
    kind: z.literal("mailing_list"),
    sid: z.string().min(1).max(MAX_ID_LENGTH),
    ...TokenTimes,
  })
  .strict();

const assertId = (id: string, label: string): void => {
  if (id.length === 0 || id.length > MAX_ID_LENGTH) {
    throw new ValidationError(`${label} must be between 1 and ${MAX_ID_LENGTH} characters`);
  }
};

const deriveSigningKey = (source: UnsubscribeTokenKeySource): Buffer =>
  Buffer.from(
    hkdfSync(
      "sha256",
      Buffer.from(source.BETTER_AUTH_SECRET, "utf8"),
      Buffer.from(UNSUBSCRIBE_TOKEN_HKDF_SALT, "utf8"),
      Buffer.from(UNSUBSCRIBE_TOKEN_HKDF_INFO, "utf8"),
      KEY_BYTES,
    ),
  );

/** HMAC-SHA256 over the exact payload segment, as unpadded base64url. */
const signPayloadSegment = (payloadSegment: string, key: Buffer): string =>
  createHmac("sha256", key).update(payloadSegment, "ascii").digest("base64url");

/** `<payload>.<signature>` for a claims object, signed under this module's key. */
const seal = (claims: Record<string, unknown>, source: UnsubscribeTokenKeySource): string => {
  const payloadSegment = Buffer.from(JSON.stringify(claims), "utf8").toString("base64url");
  return `${payloadSegment}.${signPayloadSegment(payloadSegment, deriveSigningKey(source))}`;
};

/** Decode the signed claims, or `null` when they are not readable JSON. */
const decodeClaims = (payloadSegment: string): unknown => {
  try {
    return JSON.parse(Buffer.from(payloadSegment, "base64url").toString("utf8"));
  } catch {
    return null;
  }
};

/** The `v` a decoded payload declares, or `undefined` when it declares none. */
const declaredVersion = (claims: unknown): unknown =>
  typeof claims === "object" && claims !== null && "v" in claims
    ? (claims as { v: unknown }).v
    : undefined;

/** Apply the expiry check shared by both versions, or build the verified value. */
const finish = (
  expSeconds: number,
  nowMs: number,
  verified: (expiresAt: number) => VerifiedUnsubscribeToken,
): Result<VerifiedUnsubscribeToken, InvalidUnsubscribeTokenError> => {
  const expiresAt = expSeconds * 1000;
  if (nowMs >= expiresAt) {
    return err(new InvalidUnsubscribeTokenError("expired"));
  }
  return ok(verified(expiresAt));
};

// ── Public API ──

/**
 * True when `value` already has the token shape: `<payload>.<signature>` in base64url with a
 * 43-character signature, at most 2048 characters. A shape check only, with no key involved, so
 * a caller that echoes a request value into a URL or header knows it can carry nothing but
 * base64url characters and one dot: no whitespace, CR/LF or query separator.
 *
 * @returns Whether the value is shaped like a signed token; not that its signature is valid.
 */
export const isUnsubscribeToken = (value: string): boolean =>
  value.length <= MAX_TOKEN_LENGTH && TOKEN_PATTERN.test(value);

/**
 * Sign a user's unsubscribe token: `<base64url(payload)>.<base64url(signature)>`, where the
 * payload is `{ v, uid, iat, exp }` with `iat`/`exp` in Unix seconds and `exp = iat + 90 days`.
 * The token holds the user id only, never an email address. Deterministic for a given user and
 * instant: the same user signed in the same second gets the same token. The wire format is
 * unchanged from before mailing-list tokens existed, so links already in recipients' inboxes
 * keep verifying.
 *
 * @param nowMs - Injected clock; defaults to `Date.now()`.
 * @throws {ValidationError} When `userId` is empty or longer than 128 characters.
 */
export const signUnsubscribeToken = (
  userId: string,
  source: UnsubscribeTokenKeySource,
  nowMs: number = Date.now(),
): string => {
  assertId(userId, "User id");
  return seal(
    {
      v: USER_TOKEN_VERSION,
      uid: userId,
      iat: Math.floor(nowMs / 1000),
      exp: Math.floor((nowMs + UNSUBSCRIBE_TOKEN_TTL_MS) / 1000),
    },
    source,
  );
};

/**
 * Sign a mailing-list subscriber's unsubscribe token: the same envelope, with the payload
 * `{ v: 2, kind: "mailing_list", sid, iat, exp }` and the same 90-day lifetime as a user
 * token. The token holds the subscriber id only, never an email address. Deterministic for a
 * given subscriber and instant.
 *
 * @param nowMs - Injected clock; defaults to `Date.now()`.
 * @throws {ValidationError} When `subscriberId` is empty or longer than 128 characters.
 */
export const signMailingListUnsubscribeToken = (
  subscriberId: string,
  source: UnsubscribeTokenKeySource,
  nowMs: number = Date.now(),
): string => {
  assertId(subscriberId, "Subscriber id");
  return seal(
    {
      v: MAILING_LIST_TOKEN_VERSION,
      kind: "mailing_list",
      sid: subscriberId,
      iat: Math.floor(nowMs / 1000),
      exp: Math.floor((nowMs + UNSUBSCRIBE_TOKEN_TTL_MS) / 1000),
    },
    source,
  );
};

/**
 * Verify a token's signature and expiry. The signature is compared over the payload segment as
 * transmitted, in constant time, before the payload is read, so a re-encoded or altered payload
 * fails as a bad signature rather than being interpreted. Only then is the version read to
 * select the claims schema. The key is derived for this token purpose alone, which is what
 * makes a payload signed by any other HMAC user of the same secret fail the signature check.
 *
 * @param nowMs - Injected clock; defaults to `Date.now()`.
 * @returns Who the token was issued for, a user or a mailing-list subscriber, or
 *   `InvalidUnsubscribeTokenError` with the reason: `malformed` (not the token shape, or signed
 *   claims that do not parse), `tampered` (signature mismatch), `unsupported_version` (a `v`
 *   other than the two this module signs) or `expired` (`nowMs` has reached `exp`).
 */
export const verifyUnsubscribeToken = (
  token: string,
  source: UnsubscribeTokenKeySource,
  nowMs: number = Date.now(),
): Result<VerifiedUnsubscribeToken, InvalidUnsubscribeTokenError> => {
  if (!isUnsubscribeToken(token)) {
    return err(new InvalidUnsubscribeTokenError("malformed"));
  }

  const separatorIndex = token.indexOf(".");
  const payloadSegment = token.slice(0, separatorIndex);
  // Both operands are 43 ASCII bytes once the shape check has passed, so they compare directly.
  const signatureMatches = timingSafeEqual(
    Buffer.from(token.slice(separatorIndex + 1), "ascii"),
    Buffer.from(signPayloadSegment(payloadSegment, deriveSigningKey(source)), "ascii"),
  );
  if (!signatureMatches) {
    return err(new InvalidUnsubscribeTokenError("tampered"));
  }

  // Only a token this key signed gets here, so the payload is the JSON this module emitted.
  const claims = decodeClaims(payloadSegment);
  if (declaredVersion(claims) === MAILING_LIST_TOKEN_VERSION) {
    const mailingList = MailingListClaimsSchema.safeParse(claims);
    if (!mailingList.success) {
      return err(new InvalidUnsubscribeTokenError("malformed"));
    }
    return finish(mailingList.data.exp, nowMs, (expiresAt) => ({
      kind: "mailing_list",
      subscriberId: mailingList.data.sid,
      expiresAt,
    }));
  }

  if (declaredVersion(claims) === USER_TOKEN_VERSION) {
    const user = UserClaimsSchema.safeParse(claims);
    if (!user.success) {
      return err(new InvalidUnsubscribeTokenError("malformed"));
    }
    return finish(user.data.exp, nowMs, (expiresAt) => ({
      kind: "user",
      userId: user.data.uid,
      expiresAt,
    }));
  }

  return err(new InvalidUnsubscribeTokenError("unsupported_version"));
};
