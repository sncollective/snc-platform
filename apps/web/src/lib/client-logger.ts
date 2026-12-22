// ── Types ──

interface ErrorContext {
  /** Where the error originated */
  source: "error-boundary" | "global-error" | "unhandled-rejection";
  /** Component or location name */
  location?: string;
  /** Error message */
  error: string;
  /** Error name/type */
  errorType?: string | undefined;
  /** URL where the error occurred */
  url?: string | undefined;
}

// ── Public API ──

/**
 * Log a client-side error with structured context.
 * Console-only for now — swap implementation when log aggregation lands.
 */
export function logClientError(ctx: ErrorContext): void {
  console.error("[client-error]", JSON.stringify(ctx));
}

/**
 * Structured warning for the browser, with the same object-then-message shape as the server's pino
 * calls so a reader recognizes the pair. Console-only like `logClientError`.
 */
export function logClientWarn(context: Readonly<Record<string, unknown>>, message: string): void {
  console.warn(`[warn] ${message}`, JSON.stringify(context));
}
