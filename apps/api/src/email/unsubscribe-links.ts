import { AppError } from "@snc/shared";

import { getFrontendBaseUrl } from "../lib/route-utils.js";
import { isUnsubscribeToken } from "../lib/unsubscribe-token.js";

// ── Private Helpers ──

const UNSUBSCRIBE_PAGE_PATH = "/unsubscribe";
const ONE_CLICK_UNSUBSCRIBE_PATH = "/api/email/unsubscribe";

// ── Public API ──

/**
 * The web confirmation page an email's "Unsubscribe from all emails" link opens. With a token
 * that already has the signed-token shape the page address carries it as `?token=`; with no
 * token, or one of any other shape, the address has no query, and the page says so. A caller
 * may therefore pass a request value straight through: the result can hold nothing but the
 * configured web origin and base64url characters.
 */
export const buildUnsubscribePageUrl = (token?: string): string => {
  const pageUrl = `${getFrontendBaseUrl()}${UNSUBSCRIBE_PAGE_PATH}`;
  return token !== undefined && isUnsubscribeToken(token) ? `${pageUrl}?token=${token}` : pageUrl;
};

/**
 * The RFC 8058 one-click endpoint for one recipient: the web origin, where `/api` routes to
 * the API, plus the signed token as `?token=`. This is the address a mail client posts an
 * `application/x-www-form-urlencoded` body to.
 *
 * @throws {AppError} `INVALID_UNSUBSCRIBE_TOKEN` (500) when `token` is not shaped like a signed
 *   token, because the address is emitted in a mail header.
 */
export const buildOneClickUnsubscribeUrl = (token: string): string => {
  if (!isUnsubscribeToken(token)) {
    throw new AppError(
      "INVALID_UNSUBSCRIBE_TOKEN",
      "A one-click unsubscribe URL requires a signed unsubscribe token",
      500,
    );
  }
  return `${getFrontendBaseUrl()}${ONE_CLICK_UNSUBSCRIBE_PATH}?token=${token}`;
};
