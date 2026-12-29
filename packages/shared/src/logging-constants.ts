/** Credential fields redacted identically by the API and Web SSR Pino loggers. */
export const LOG_REDACTION_PATHS = [
  "req.headers.authorization",
  "req.headers.cookie",
  "res.headers.location",
  'res.headers["location"]',
  'req.headers["x-api-key"]',
  'req.headers["x-photo-worker-signature"]',
  'req.headers["x-photo-worker-response-signature"]',
  'req.headers["x-photo-worker-secret"]',
  'req.headers["x-photo-worker-nonce"]',
  'req.headers["x-photo-worker-content-sha256"]',
  "password",
  "secret",
  "req.query.secret",
  "accessToken",
  "refreshToken",
  "*.password",
  "*.secret",
  "*.accessToken",
  "*.refreshToken",
  // Privacy-request intake accepts an email only to derive a keyed pseudonymous hash.
  "subjectEmail",
  "*.subjectEmail",
  // DMCA claimant contact details are retained for statutory forwarding, never logged.
  "claimantEmail",
  "*.claimantEmail",
  "totpURI",
  "*.totpURI",
  "backupCodes",
  "*.backupCodes",
  // Bandsintown credentials: the per-artist API key in a request body or nested
  // object, and the `app_id` query parameter of any logged URL.
  "apiKey",
  "*.apiKey",
  "req.body.apiKey",
  "app_id",
  "*.app_id",
  // Email unsubscribe tokens: a signed token opts its holder out, so it is treated like
  // a credential wherever it is logged (request body, query string, nested object).
  "req.body.token",
  "req.query.token",
  "*.unsubscribeToken",
  "unsubscribeToken",
  // A mailing-list confirmation token activates a subscription for whoever holds it, and
  // the e2e token helper returns it beside the unsubscribe token: both are redacted alike.
  "*.confirmToken",
  "confirmToken",
] as const;

/** Replacement text for every redacted log field. */
export const LOG_REDACTION_CENSOR = "[REDACTED]";
