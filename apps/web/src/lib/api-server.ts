import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";

import type { AuthState } from "./auth.js";
import { GUEST_AUTH_STATE } from "./auth.js";
import { ApiServerError } from "./errors.js";
import { extractErrorMessage } from "./fetch-utils.js";
import { getSsrLogger } from "./logger.js";

const FORBIDDEN_API_PREFIXES = [
  "/api/tusd",
  "/api/streaming/callbacks",
  "/api/test-control",
] as const;

interface MeResponseBody {
  readonly user: unknown;
  readonly roles?: unknown[];
  readonly isPatron?: boolean;
  readonly isFounder?: boolean;
  readonly founderSince?: string | null;
  readonly adminMfaRequired?: boolean;
}

/** Resolve the API base URL from server-only env vars with fallback. */
function getServerBaseUrl(): string {
  const env =
    (globalThis as Record<string, unknown>).process as
      | { env?: Record<string, string | undefined> }
      | undefined;
  return (
    env?.env?.API_INTERNAL_URL ??
    env?.env?.VITE_API_URL ??
    "http://localhost:3000"
  );
}

/**
 * Build a headers object forwarding the incoming request's cookie.
 * Returns empty headers when called outside an SSR request context
 * (e.g. during client-side navigation RPC).
 */
function forwardCookies(): HeadersInit {
  const headers: HeadersInit = {};
  try {
    const cookie = getRequestHeader("cookie");
    if (cookie) {
      headers.cookie = cookie;
    }
  } catch {
    // getRequestHeader throws outside of SSR request context
  }
  return headers;
}

/** Resolve a caller-supplied server-function endpoint onto the configured API origin. */
function resolveApiEndpoint(endpoint: string, baseUrl: string): URL {
  const invalid = (): never => {
    throw new ApiServerError("Invalid API endpoint", 400, "INVALID_API_ENDPOINT");
  };

  if (
    typeof endpoint !== "string" ||
    !endpoint.startsWith("/api/") ||
    endpoint.startsWith("//") ||
    endpoint.includes("@") ||
    endpoint.includes("\\") ||
    endpoint.includes("://") ||
    /[\u0000-\u0020\u007f]/.test(endpoint)
  ) {
    return invalid();
  }

  const rawPath = endpoint.split(/[?#]/, 1)[0] ?? "";
  let decodedPath: string;
  try {
    decodedPath = decodeURIComponent(rawPath);
  } catch {
    return invalid();
  }
  if (
    decodedPath.includes("@") ||
    decodedPath.includes("\\") ||
    decodedPath.split("/").some((segment) => segment === "..")
  ) {
    return invalid();
  }

  let base: URL;
  let resolved: URL;
  try {
    base = new URL(baseUrl);
    resolved = new URL(endpoint, base);
  } catch {
    return invalid();
  }
  let decodedResolvedPath: string;
  try {
    decodedResolvedPath = decodeURIComponent(resolved.pathname);
  } catch {
    return invalid();
  }
  const forbiddenApiPath = FORBIDDEN_API_PREFIXES.some(
    (prefix) => decodedResolvedPath === prefix || decodedResolvedPath.startsWith(`${prefix}/`),
  );
  if (
    resolved.origin !== base.origin ||
    !resolved.pathname.startsWith("/api/") ||
    decodedResolvedPath.includes("//") ||
    decodedResolvedPath.includes("\\") ||
    forbiddenApiPath
  ) {
    return invalid();
  }
  return resolved;
}

/**
 * Server-side API fetch. Runs exclusively on the server — during SSR it
 * executes directly; during client navigation TanStack Start calls it
 * via an RPC endpoint.
 *
 * Uses API_INTERNAL_URL (non-VITE_, server-only) so the SSR process can
 * reach the API without routing through the public domain / reverse proxy.
 */
export const fetchApiServer = createServerFn({ method: "GET" })
  .validator((endpoint: string) => endpoint)
  .handler(async ({ data: endpoint }) => {
    const url = resolveApiEndpoint(endpoint, getServerBaseUrl());
    const res = await fetch(url.toString(), {
      headers: forwardCookies(),
    });
    if (!res.ok) {
      const message = await extractErrorMessage(res);
      getSsrLogger().warn(
        { endpoint, statusCode: res.status, error: message },
        "SSR API fetch failed",
      );
      throw new ApiServerError(message, res.status);
    }
    return res.json();
  });

/**
 * Server-side auth state fetch. Same cookie-forwarding approach as
 * fetchApiServer but hardcoded to /api/me and returns AuthState with
 * graceful degradation (never throws).
 */
export const fetchAuthStateServer = createServerFn({ method: "GET" })
  .handler(async (): Promise<AuthState> => {
    let res: Response;
    try {
      res = await fetch(`${getServerBaseUrl()}/api/me`, {
        headers: forwardCookies(),
      });
    } catch (e) {
      getSsrLogger().warn(
        { error: e instanceof Error ? e.message : String(e) },
        "SSR auth state fetch failed — network error",
      );
      return GUEST_AUTH_STATE;
    }

    if (!res.ok) {
      return GUEST_AUTH_STATE;
    }

    const body = (await res.json()) as MeResponseBody;
    return {
      user: (body.user ?? null) as AuthState["user"],
      roles: (body.roles ?? []) as AuthState["roles"],
      // Only a literal `true` grants patron or Founder status; an older API reads as neither.
      isPatron: body.isPatron === true,
      isFounder: body.isFounder === true,
      founderSince: typeof body.founderSince === "string" ? body.founderSince : null,
      adminMfaRequired: body.adminMfaRequired === true,
    };
  });
