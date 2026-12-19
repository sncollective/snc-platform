import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

/** One `/api/` response the browser received with a 4xx or 5xx status. */
export interface FailedApiRequest {
  readonly status: number;
  readonly method: string;
  readonly path: string;
}

export interface AssertCleanOptions {
  /**
    * Name the `/api/` refusals a journey is supposed to provoke (for example the 400 an
    * invalid unsubscribe token earns). Anything else still fails the assertion.
    */
  readonly allowApiFailure?: (failure: FailedApiRequest) => boolean;
}

export interface PageHealth {
  readonly pageErrors: readonly string[];
  readonly failedApiRequests: readonly FailedApiRequest[];
  /** Assert zero uncaught page errors and zero 4xx/5xx `/api/` responses. */
  readonly assertClean: (options?: AssertCleanOptions) => void;
}

/**
 * Capture uncaught browser errors and failing API responses for a soft-launch journey.
 * Call before the first navigation so nothing escapes the record.
 */
export function trackPageHealth(page: Page): PageHealth {
  const pageErrors: string[] = [];
  const failedApiRequests: FailedApiRequest[] = [];

  page.on("pageerror", (error) => {
    // Vite's HMR socket closes on navigation against the local dev server; that noise is
    // not a product error.
    if (error.message.includes("WebSocket closed without opened")) return;
    pageErrors.push(error.message);
  });
  page.on("response", (response) => {
    const url = new URL(response.url());
    if (url.pathname.startsWith("/api/") && response.status() >= 400) {
      failedApiRequests.push({ status: response.status(), method: response.request().method(), path: url.pathname });
    }
  });

  return {
    pageErrors,
    failedApiRequests,
    assertClean: (options = {}) => {
      expect(pageErrors).toEqual([]);
      expect(failedApiRequests.filter((failure) => !options.allowApiFailure?.(failure))).toEqual([]);
    },
  };
}
