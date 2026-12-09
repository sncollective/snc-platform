// ── Private Constants ──

/**
 * The authorization-request parameters the OIDC provider's authorize endpoint
 * reads. Nothing else on the login URL is forwarded: the endpoint would ignore
 * it, so passing it on only widens what a crafted login link can put on the
 * authorize request.
 */
const OIDC_AUTHORIZE_PARAMS = [
  "client_id",
  "redirect_uri",
  "response_type",
  "scope",
  "state",
  "nonce",
  "code_challenge",
  "code_challenge_method",
  "prompt",
  "max_age",
] as const;

/** Longest value forwarded for any one parameter. */
const MAX_OIDC_PARAM_LENGTH = 2048;

// ── Public API ──

/**
 * The current page's path: `window.location.pathname` in the browser, an empty
 * string during server rendering. Read when called, so an event handler that
 * builds browser-side metadata sees the page the visitor is on.
 */
export function getCurrentPathname(): string {
  return typeof window === "undefined" ? "" : window.location.pathname;
}

/** Navigate to an external URL via full page load. */
export function navigateExternal(url: string): void {
  window.location.href = url;
}

/**
 * Detect OIDC context from the authorize params that Better Auth puts in
 * the login page URL. Returns the authorize endpoint URL to redirect to
 * after login. Returns `null` when not in an OIDC flow or during SSR.
 *
 * Only the authorization-request parameters are forwarded, one value each:
 * the first occurrence of a known name, when non-empty and within the length
 * bound. A required parameter (`client_id`, `redirect_uri`) that is missing,
 * empty or too long means there is no flow to resume.
 *
 * Rejected: mirroring the login URL's whole query string, which let any
 * parameter, a repeated key or an unbounded value ride on the authorize request.
 */
export function getOidcAuthorizeUrl(): string | null {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  const forwarded = new URLSearchParams();
  for (const name of OIDC_AUTHORIZE_PARAMS) {
    const value = params.get(name);
    if (value !== null && value.length > 0 && value.length <= MAX_OIDC_PARAM_LENGTH) {
      forwarded.set(name, value);
    }
  }
  if (!forwarded.has("client_id") || !forwarded.has("redirect_uri")) return null;
  return `/api/auth/oauth2/authorize?${forwarded.toString()}`;
}
