import type { ErrorHandler } from "hono";
import { HTTPException } from "hono/http-exception";
import type { ContentfulStatusCode } from "hono/utils/http-status";

import { AppError } from "@snc/shared";

import { rootLogger } from "../logging/logger.js";

// ── Public Types ──

export interface ErrorResponseBody {
  readonly error: {
    readonly code: string;
    readonly message: string;
    readonly details?: unknown;
  };
}

// ── Private Helpers ──

const MALFORMED_JSON_MESSAGE = "Malformed JSON in request body";

const HTTP_CLIENT_ERROR_DEFAULTS: Readonly<Record<number, { readonly code: string; readonly message: string }>> = {
  400: { code: "VALIDATION_ERROR", message: "Invalid request" },
  401: { code: "UNAUTHORIZED", message: "Unauthorized" },
  403: { code: "FORBIDDEN", message: "Forbidden" },
  404: { code: "NOT_FOUND", message: "Not found" },
  413: { code: "PAYLOAD_TOO_LARGE", message: "Payload too large" },
  415: { code: "UNSUPPORTED_MEDIA_TYPE", message: "Unsupported media type" },
  429: { code: "RATE_LIMITED", message: "Too many requests" },
};

const toErrorBody = (
  code: string,
  message: string,
  details?: unknown,
): ErrorResponseBody => ({
  error: {
    code,
    message,
    ...(details !== undefined && { details }),
  },
});

// ── Public API ──

/**
 * Hono error handler for use with `app.onError()`.
 *
 * - `AppError` instances are mapped to structured JSON at the error's statusCode.
 * - Client `HTTPException` errors (400–499, e.g. malformed JSON from Hono's
 *   validator) are mapped to safe structured JSON without leaking raw parser text.
 * - Server `HTTPException` (>= 500) and unknown errors are logged and returned as
 *   500 INTERNAL_ERROR.
 */
export const errorHandler: ErrorHandler = (e, c) => {
  if (e instanceof AppError) {
    if (e.statusCode === 401 || e.statusCode === 403) {
      const logger = c.var?.logger ?? rootLogger;
      logger.debug(
        {
          event: "authz_error",
          code: e.code,
          statusCode: e.statusCode,
          path: c.req.path,
          method: c.req.method,
        },
        "Authorization error",
      );
    }
    const details = "details" in e ? (e as { details?: unknown }).details : undefined;
    return c.json(toErrorBody(e.code, e.message, details), e.statusCode as ContentfulStatusCode);
  }

  if (e instanceof HTTPException && e.status >= 400 && e.status < 500) {
    if (e.status === 400 && e.message === MALFORMED_JSON_MESSAGE) {
      return c.json(toErrorBody("VALIDATION_ERROR", MALFORMED_JSON_MESSAGE), 400);
    }
    const fallback = HTTP_CLIENT_ERROR_DEFAULTS[e.status] ?? {
      code: "BAD_REQUEST",
      message: "Bad request",
    };
    return c.json(toErrorBody(fallback.code, fallback.message), e.status as ContentfulStatusCode);
  }

  const logger = c.var?.logger ?? rootLogger;
  logger.error(
    {
      error: e instanceof Error ? e.message : String(e),
      path: c.req.path,
      method: c.req.method,
    },
    "Unhandled error",
  );

  return c.json(toErrorBody("INTERNAL_ERROR", "Internal server error"), 500);
};
