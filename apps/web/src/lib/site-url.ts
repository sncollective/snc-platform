// ── Public API ──

/**
 * Public origin of this deployment, without a trailing slash: the base for every absolute
 * canonical and social-share URL. Read from `VITE_SITE_URL` when called; the production domain is
 * the fallback when it is unset (local development), so rendered links stay absolute.
 */
export function siteUrl(): string {
  return (import.meta.env.VITE_SITE_URL ?? "https://s-nc.org").replace(/\/+$/, "");
}
