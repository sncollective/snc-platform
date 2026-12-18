/** Error from an unsuccessful server-side API response, preserving its HTTP status and API code. */
export class ApiServerError extends Error {
  constructor(
    message: string,
    readonly statusCode: number,
    readonly code?: string,
  ) {
    super(message);
    this.name = "ApiServerError";
  }
}

/** Structural guard that remains valid after server-function error serialization. */
export const isApiServerError = (
  error: unknown,
): error is { readonly statusCode: number } =>
  typeof error === "object" &&
  error !== null &&
  "statusCode" in error &&
  typeof error.statusCode === "number";

/** Default message carried by `AccessDeniedError`; preserved across SSR error dehydration. */
export const ACCESS_DENIED_MESSAGE = "You don't have access to this page";

/** Client-side 403 error thrown by route guards when the user lacks required permissions. */
export class AccessDeniedError extends Error {
  readonly statusCode = 403;

  constructor(message = ACCESS_DENIED_MESSAGE) {
    super(message);
    this.name = "AccessDeniedError";
  }
}

/**
 * Structural guard for `AccessDeniedError` that survives TanStack Start SSR-to-client
 * error serialization (where custom `Error` subclasses dehydrate to plain `Error`
 * instances carrying only `message`).
 */
export const isAccessDeniedError = (error: unknown): boolean => {
  if (error instanceof AccessDeniedError) return true;
  if (typeof error !== "object" || error === null) return false;
  const candidate = error as { name?: unknown; statusCode?: unknown; message?: unknown };
  if (candidate.name === "AccessDeniedError" || candidate.statusCode === 403) return true;
  return error instanceof Error && candidate.message === ACCESS_DENIED_MESSAGE;
};
