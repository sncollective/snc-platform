import { fetchAuthStateServer } from "./api-server.js";
import type { AuthState } from "./auth.js";

// ── Public API ──

/**
 * The auth state a route guard reads.
 *
 * The root route resolves `GET /api/me` once per navigation in its `beforeLoad` and hands the
 * result down as `context.authState`, so a guard reads that instead of fetching again on the same
 * server render. When no root context reaches the call (a guard invoked on its own), it falls back
 * to its own server fetch and never throws.
 */
export async function resolveRouteAuthState(
  context: Readonly<{ authState?: AuthState | undefined }> | undefined,
): Promise<AuthState> {
  return context?.authState ?? fetchAuthStateServer();
}
