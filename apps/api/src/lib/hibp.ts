import { createHash } from "node:crypto";

import { rootLogger } from "../logging/logger.js";

const HIBP_RANGE_URL = "https://api.pwnedpasswords.com/range";
const DEFAULT_TIMEOUT_MS = 3_000;

export type HibpCheckResult =
  | { readonly status: "compromised"; readonly count: number }
  | { readonly status: "clean" }
  | { readonly status: "unavailable"; readonly reason: string };

export interface HibpCheckLogger {
  warn(context: { readonly event: string; readonly reason: string }, message: string): void;
}

/** Map upstream failures to fixed codes so error text cannot disclose a hash prefix. */
const getFailureReason = (error: unknown): string => {
  if (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    (error.name === "AbortError" || error.name === "TimeoutError")
  ) {
    return "timeout";
  }
  return "network_error";
};

/** Log a credential-free warning and return the fail-open result. */
const unavailable = (reason: string, logger: HibpCheckLogger): HibpCheckResult => {
  logger.warn(
    { event: "hibp_check_unavailable", reason },
    "HIBP password check unavailable; allowing password flow to continue",
  );
  return { status: "unavailable", reason };
};

/**
 * Check a candidate password against HIBP's padded k-anonymity range API. Only the first five
 * uppercase SHA-1 hex characters leave the process. A positive exact suffix match is compromised;
 * padded zero-count matches and absent suffixes are clean. HTTP, timeout, redirect, and network
 * failures return `unavailable` and emit a credential-free warning instead of throwing.
 */
export async function checkPasswordCompromised(
  password: string,
  options?: {
    readonly fetchFn?: typeof fetch;
    readonly timeoutMs?: number;
    readonly logger?: HibpCheckLogger;
  },
): Promise<HibpCheckResult> {
  const fetchFn = options?.fetchFn ?? fetch;
  const logger = options?.logger ?? rootLogger;
  const digest = createHash("sha1").update(password, "utf8").digest("hex").toUpperCase();
  const prefix = digest.slice(0, 5);
  const suffix = digest.slice(5);

  let response: Response;
  try {
    response = await fetchFn(`${HIBP_RANGE_URL}/${prefix}`, {
      headers: {
        "Add-Padding": "true",
        "User-Agent": "snc-platform-api/1.0 (https://s-nc.org)",
      },
      redirect: "error",
      signal: AbortSignal.timeout(options?.timeoutMs ?? DEFAULT_TIMEOUT_MS),
    });
  } catch (error: unknown) {
    return unavailable(getFailureReason(error), logger);
  }

  if (response.status !== 200) {
    return unavailable(`http_${response.status}`, logger);
  }

  let body: string;
  try {
    body = await response.text();
  } catch (error: unknown) {
    return unavailable(getFailureReason(error), logger);
  }

  for (const line of body.split(/\r?\n/)) {
    const [candidateSuffix, countText, extra] = line.trim().split(":");
    if (
      extra !== undefined ||
      candidateSuffix?.toUpperCase() !== suffix ||
      !countText ||
      !/^\d+$/.test(countText)
    ) {
      continue;
    }

    const count = Number(countText);
    if (Number.isSafeInteger(count) && count > 0) {
      return { status: "compromised", count };
    }
  }

  return { status: "clean" };
}
