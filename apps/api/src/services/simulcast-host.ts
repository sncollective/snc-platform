import { lookup } from "node:dns/promises";

import { ValidationError, err, isPublicIpAddress, ok } from "@snc/shared";
import type { Result } from "@snc/shared";

import { rootLogger } from "../logging/logger.js";

// ── Private Constants ──

const logger = rootLogger.child({ service: "simulcast-host" });

/** Ceiling on the lookup, so a stalled resolver refuses the destination instead of holding the request open. */
const LOOKUP_DEADLINE_MS = 5_000;

/**
 * One message for every refusal, so a 400 never says whether an internal name resolves,
 * or to what.
 */
const REFUSAL_MESSAGE = "RTMP destination host must resolve to a public address";

/** Why a host was refused. Logged, never returned. */
type RefusalReason =
  | "malformed_url"
  | "non_public_literal"
  | "unresolvable"
  | "lookup_failed"
  | "lookup_timeout"
  | "non_public_address";

const DEADLINE = Symbol("lookup deadline");

// ── Private Helpers ──

const refuse = (host: string, reason: RefusalReason, detail: Record<string, unknown> = {}): Result<void> => {
  logger.warn(
    { event: "simulcast_destination_refused", at: "save", host, reason, ...detail },
    "Refused simulcast destination host",
  );
  return err(new ValidationError(REFUSAL_MESSAGE));
};

/** Settles with `work`, or with `DEADLINE` when `work` has not settled in time. */
const withDeadline = async <T>(work: Promise<T>): Promise<T | typeof DEADLINE> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<typeof DEADLINE>((resolve) => {
    timer = setTimeout(() => resolve(DEADLINE), LOOKUP_DEADLINE_MS);
  });
  try {
    return await Promise.race([work, deadline]);
  } finally {
    clearTimeout(timer);
  }
};

const isUnresolvable = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  (error.code === "ENOTFOUND" || error.code === "ENODATA");

// ── Public API ──

/**
 * Resolve the host of an RTMP destination URL and refuse it unless it is a public
 * address or resolves only to public addresses.
 *
 * Preconditions: `rtmpUrl` has already passed the syntactic guard
 * (`isAllowedSimulcastRtmpUrl`). A literal address is classified without a lookup; a
 * name is resolved through the system resolver with every address returned, under a
 * five-second deadline.
 *
 * Fails closed: a malformed URL, an unresolvable name, a resolver error, a timeout,
 * an empty answer or any non-public address refuses the URL. Every refusal is the same
 * `ValidationError` (400); the reason goes to the log.
 *
 * SRS resolves the name again when it connects, so a name whose answer changes
 * afterwards (DNS rebinding) is not caught here.
 */
export async function assertRtmpHostResolvesPublicly(
  rtmpUrl: string,
): Promise<Result<void>> {
  let hostname: string;
  try {
    hostname = new URL(rtmpUrl).hostname;
  } catch {
    return refuse(rtmpUrl, "malformed_url");
  }

  // A bracketed host is an IPv6 literal; a canonical IPv4 literal needs no lookup either.
  if (hostname.startsWith("[")) {
    const literal = hostname.slice(1, -1);
    return isPublicIpAddress(literal)
      ? ok(undefined)
      : refuse(hostname, "non_public_literal");
  }
  if (isPublicIpAddress(hostname)) return ok(undefined);

  let addresses: string[];
  try {
    const answer = await withDeadline(lookup(hostname, { all: true }));
    if (answer === DEADLINE) return refuse(hostname, "lookup_timeout");
    addresses = answer.map((entry) => entry.address);
  } catch (error) {
    return isUnresolvable(error)
      ? refuse(hostname, "unresolvable")
      : refuse(hostname, "lookup_failed", {
          code: typeof error === "object" && error !== null && "code" in error ? error.code : undefined,
        });
  }

  if (addresses.length === 0) return refuse(hostname, "unresolvable");
  if (addresses.some((address) => !isPublicIpAddress(address))) {
    return refuse(hostname, "non_public_address", { addresses });
  }
  return ok(undefined);
}
