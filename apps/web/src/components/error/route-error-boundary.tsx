import type { ErrorComponentProps } from "@tanstack/react-router";

import { AccessDeniedError } from "../../lib/errors.js";
import { logClientError } from "../../lib/client-logger.js";
import { ErrorPage } from "./error-page.js";

/**
 * Fixed description for an unexpected error. Boundaries catch arbitrary exceptions —
 * network, server-serialized and third-party messages among them — so the message is
 * logged and never rendered; raw text could expose internal hosts, paths and stack detail.
 */
export const UNEXPECTED_ERROR_DESCRIPTION =
  "An unexpected error occurred. Please try again.";

export function RouteErrorBoundary({ error, reset }: ErrorComponentProps) {
  logClientError({
    source: "error-boundary",
    location: "RouteErrorBoundary",
    error: error instanceof Error ? error.message : String(error),
    errorType: error instanceof Error ? error.name : undefined,
    url: typeof window !== "undefined" ? window.location.href : undefined,
  });

  if (error instanceof AccessDeniedError) {
    return (
      <ErrorPage
        statusCode={403}
        title="Access denied"
        description="You don't have permission to view this page."
      />
    );
  }

  return (
    <ErrorPage
      statusCode={500}
      title="Something went wrong"
      description={UNEXPECTED_ERROR_DESCRIPTION}
      showRetry
      onRetry={reset}
    />
  );
}
