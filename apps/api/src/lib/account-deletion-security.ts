import { RateLimitError } from "@snc/shared";

import type { Config } from "../config.js";
import { getScopedRateLimitMax } from "../middleware/rate-limit.js";

const WINDOW_MS = 15 * 60 * 1_000;
const MAX_FAILURES = 5;

interface FailureRecord {
  count: number;
  resetAt: number;
}

/** Process-local fixed-window throttle that stops cross-IP password guessing against account deletion. */
export class FailedDeletePasswordThrottle {
  readonly #records = new Map<string, FailureRecord>();
  readonly #maxFailures: number;

  constructor(config: Pick<Config, "AUTH_RATE_LIMIT_PROFILE">) {
    this.#maxFailures = getScopedRateLimitMax(config, MAX_FAILURES);
  }

  /** Refuse another password check while this user's current 15-minute failure window is exhausted. */
  assertAllowed(userId: string, now: number = Date.now()): void {
    const record = this.#records.get(userId);
    if (!record || now >= record.resetAt) {
      this.#records.delete(userId);
      return;
    }
    if (record.count >= this.#maxFailures) {
      throw new RateLimitError("Too many failed password checks. Try again in 15 minutes.");
    }
  }

  /** Count one failed password check, starting a fresh 15-minute window after the previous one expires. */
  recordFailure(userId: string, now: number = Date.now()): void {
    const current = this.#records.get(userId);
    const record = !current || now >= current.resetAt
      ? { count: 0, resetAt: now + WINDOW_MS }
      : current;
    record.count += 1;
    this.#records.set(userId, record);
  }

  /** Clear the user's failure window after a successful password verification or account deletion. */
  clear(userId: string): void {
    this.#records.delete(userId);
  }
}

export const failedDeletePasswordThrottle = new FailedDeletePasswordThrottle({
  AUTH_RATE_LIMIT_PROFILE: process.env.AUTH_RATE_LIMIT_PROFILE === "e2e" ? "e2e" : "strict",
});

export interface AuthCookieDescriptor {
  readonly name: string;
  readonly attributes?: {
    readonly domain?: string | undefined;
    readonly path?: string | undefined;
    readonly sameSite?: string | undefined;
    readonly httpOnly?: boolean | undefined;
    readonly secure?: boolean | undefined;
  };
}

/** Build expired Set-Cookie values while preserving Better Auth's Domain/Path/SameSite/HttpOnly/Secure attributes. */
export const buildExpiredSessionCookieHeaders = (
  cookies: readonly AuthCookieDescriptor[],
): string[] => cookies.map((cookie) => {
  const attributes = cookie.attributes;
  const parts = [
    `${cookie.name}=`,
    "Max-Age=0",
    "Expires=Thu, 01 Jan 1970 00:00:00 GMT",
    `Path=${attributes?.path ?? "/"}`,
  ];
  if (attributes?.domain) parts.push(`Domain=${attributes.domain}`);
  if (attributes?.httpOnly) parts.push("HttpOnly");
  if (attributes?.sameSite) {
    const sameSite = attributes.sameSite.charAt(0).toUpperCase() + attributes.sameSite.slice(1);
    parts.push(`SameSite=${sameSite}`);
  }
  if (attributes?.secure === true || cookie.name.startsWith("__Secure-")) parts.push("Secure");
  return [parts.join("; ")];
}).flat();
