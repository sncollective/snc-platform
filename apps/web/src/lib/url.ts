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
 * Build the authorize-endpoint URL an OIDC login resumes to, from the login page's query string.
 * Returns `null` when the query does not describe an OIDC flow.
 *
 * Only the authorization-request parameters are forwarded, one value each: the first occurrence of a
 * known name, when non-empty and within the length bound. A required parameter (`client_id`,
 * `redirect_uri`) that is missing, empty or too long means there is no flow to resume.
 *
 * Rejected: mirroring the login URL's whole query string, which let any parameter, a repeated key
 * or an unbounded value ride on the authorize request.
 */
export function buildOidcAuthorizeUrl(search: string | URLSearchParams): string | null {
  const params = typeof search === "string" ? new URLSearchParams(search) : search;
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

/**
 * The authorize-endpoint URL for an OIDC flow the current browser URL describes, or `null` outside
 * a flow and during server rendering. Reads the browser URL when called, so it belongs in an event
 * handler or an effect, never in render.
 */
export function getOidcAuthorizeUrl(): string | null {
  if (typeof window === "undefined") return null;
  return buildOidcAuthorizeUrl(window.location.search);
}
