const SKIP_RETURN_TO = new Set(["/", "/login", "/register"]);

/**
 * ASCII control characters (C0 and DEL). Browsers, proxies and redirect handling may strip or
 * reinterpret them, so a path carrying one is refused rather than normalised.
 */
const ASCII_CONTROL_CHARS = /[\x00-\x1f\x7f]/;

/**
 * Parse base for splitting a validated relative path. It is never requested: it only lets the
 * URL parser separate the path from its query and fragment.
 */
const PLACEHOLDER_ORIGIN = "http://placeholder.local";

/** A router navigation target derived from a validated `returnTo` path. */
export interface ReturnToTarget {
  readonly to: string;
  readonly search?: Record<string, string>;
  readonly hash?: string;
}

/** Where an invalid or missing `returnTo` lands instead of the requested path. */
const DEFAULT_RETURN_TO = "/feed";

/** Build a login redirect object, attaching a returnTo param unless the current path is trivial. */
export function buildLoginRedirect(currentPath: string): {
  to: string;
  search?: { returnTo: string };
} {
  if (SKIP_RETURN_TO.has(currentPath)) {
    return { to: "/login" };
  }

  return { to: "/login", search: { returnTo: currentPath } };
}

/**
 * Sanitize a returnTo value, rejecting anything that is not a plain relative path and falling
 * back to "/feed". Refused: a missing or non-string value, a path not starting with a single
 * `/` (protocol-relative `//host` and absolute `scheme://` URLs), any backslash (browsers treat
 * `/` and `\` alike in some positions, so `/\evil.com` is a protocol-relative URL in disguise),
 * and any ASCII control character (a leading tab or newline is stripped by URL parsers before
 * the host is parsed, so `/\t/evil.com` becomes `//evil.com`).
 */
export function getValidReturnTo(returnTo: unknown): string {
  if (typeof returnTo !== "string" || returnTo.length === 0) return DEFAULT_RETURN_TO;

  if (
    !returnTo.startsWith("/") ||
    returnTo.startsWith("//") ||
    returnTo.includes("://") ||
    returnTo.includes("\\") ||
    ASCII_CONTROL_CHARS.test(returnTo)
  ) {
    return DEFAULT_RETURN_TO;
  }

  return returnTo;
}

/**
 * Split a validated `returnTo` into a router navigation target so its query string (and
 * fragment) survive the redirect: `/checkout/success?kind=founder&session_id=cs_1` becomes
 * `{ to: "/checkout/success", search: { kind: "founder", session_id: "cs_1" } }`. Invalid
 * input resolves to the `/feed` fallback, same as `getValidReturnTo`.
 */
export function parseReturnToTarget(returnTo: unknown): ReturnToTarget {
  const url = new URL(getValidReturnTo(returnTo), PLACEHOLDER_ORIGIN);
  // Dot segments are resolved before the path is read, so `/.//evil.com` arrives here as the
  // protocol-relative `//evil.com` even though it passed the raw-string checks. Refuse it.
  if (url.pathname.startsWith("//")) return { to: DEFAULT_RETURN_TO };

  const search: Record<string, string> = {};
  url.searchParams.forEach((value, key) => {
    search[key] = value;
  });

  return {
    to: url.pathname,
    ...(url.search !== "" && { search }),
    ...(url.hash !== "" && { hash: url.hash.slice(1) }),
  };
}
