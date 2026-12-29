interface ContentSecurityPolicyOptions {
  readonly nonce: string;
  readonly siteUrl: string;
  readonly imgProxyUrl: string | undefined;
  readonly mediaUrl: string | undefined;
  readonly storageUrl: string | undefined;
  readonly mediaOriginUrl?: string | undefined;
  readonly shopifyStoreDomain: string | undefined;
}

const STRIPE_SCRIPT_ORIGIN = "https://js.stripe.com";
const STRIPE_FRAME_ORIGINS = [
  STRIPE_SCRIPT_ORIGIN,
  "https://hooks.stripe.com",
  "https://checkout.stripe.com",
] as const;
const STRIPE_CONNECT_ORIGINS = ["https://api.stripe.com", "https://hooks.stripe.com"] as const;
const SHOPIFY_IMAGE_ORIGIN = "https://cdn.shopify.com";
const PUBLIC_SITE_ORIGINS = ["https://s-nc.org", "https://s-nc.tv"] as const;

/** Return only an HTTP(S) origin, never a path or arbitrary CSP source expression. */
const httpOrigin = (raw: string | undefined): string | undefined => {
  if (!raw) return undefined;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" || url.protocol === "http:" ? url.origin : undefined;
  } catch {
    return undefined;
  }
};

const unique = (sources: ReadonlyArray<string | undefined>): string[] =>
  [...new Set(sources.filter((source): source is string => source !== undefined))];

/**
 * Build the production HTML policy around a request-specific nonce. The nonce authorizes
 * TanStack Start's streamed hydration scripts and the appearance bootstrap; inline style
 * attributes remain enabled because creator theming and layout measurements rely on them.
 */
export const buildContentSecurityPolicy = ({
  nonce,
  siteUrl,
  imgProxyUrl,
  mediaUrl,
  storageUrl,
  mediaOriginUrl,
  shopifyStoreDomain,
}: ContentSecurityPolicyOptions): string => {
  const siteOrigins = unique([httpOrigin(siteUrl), ...PUBLIC_SITE_ORIGINS]);
  const webSocketOrigins = siteOrigins.map((origin) => {
    const url = new URL(origin);
    return `${url.protocol === "https:" ? "wss" : "ws"}://${url.host}`;
  });
  const shopifyImageOrigin = shopifyStoreDomain ? SHOPIFY_IMAGE_ORIGIN : undefined;

  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' ${STRIPE_SCRIPT_ORIGIN}`,
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    `img-src ${unique(["'self'", "data:", "blob:", httpOrigin(imgProxyUrl), httpOrigin(mediaOriginUrl), shopifyImageOrigin]).join(" ")}`,
    `media-src ${unique(["'self'", "blob:", httpOrigin(mediaUrl), httpOrigin(mediaOriginUrl)]).join(" ")}`,
    `connect-src ${unique(["'self'", ...webSocketOrigins, httpOrigin(mediaUrl), httpOrigin(storageUrl), httpOrigin(mediaOriginUrl), ...STRIPE_CONNECT_ORIGINS]).join(" ")}`,
    `frame-src ${STRIPE_FRAME_ORIGINS.join(" ")}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
    "form-action 'self'",
  ];

  return `${directives.join("; ")};`;
};
