/**
 * Shared auth mock factory for web tests.
 *
 * Eliminates ~200 lines of duplicated auth mock blocks across 13 test files.
 *
 * Usage (useSession only — most common):
 *   const { mockUseSession } = vi.hoisted(() => ({
 *     mockUseSession: vi.fn(),
 *   }));
 *   vi.mock("../../../src/lib/auth.js", () =>
 *     createAuthMock({ useSession: mockUseSession }),
 *   );
 *
 * Usage (useSession + the hasRole helper the auth menu needs — nav-bar, user-menu):
 *   const { mockUseSession, mockUseAuthExtras } = vi.hoisted(() => ({
 *     mockUseSession: vi.fn(),
 *     mockUseAuthExtras: vi.fn(),
 *   }));
 *   vi.mock("../../../src/lib/auth.js", () =>
 *     createAuthMock({ useSession: mockUseSession, hasRole: true }),
 *   );
 *   vi.mock("../../../src/contexts/auth-extras-context.js", () =>
 *     createAuthExtrasMock({ useAuthExtras: mockUseAuthExtras }),
 *   );
 *
 * Usage (fetchAuthState only — route guards):
 *   const { mockFetchAuthState } = vi.hoisted(() => ({
 *     mockFetchAuthState: vi.fn(),
 *   }));
 *   vi.mock("../../../src/lib/auth.js", () =>
 *     createAuthMock({ fetchAuthState: mockFetchAuthState }),
 *   );
 */

const standardHasRole = (roles: string[], role: string): boolean => roles.includes(role);

// ── Factory options ──

interface AuthMockOptions {
  /** Mock for useSession hook. */
  useSession?: unknown;
  /** Includes `hasRole` with the standard implementation (the auth menu reads it). */
  hasRole?: boolean;
  /** Mock for fetchAuthState (used in route beforeLoad guards). */
  fetchAuthState?: unknown;
  /** Additional top-level exports to include. */
  extras?: Record<string, unknown>;
}

/**
 * Creates a mock module object for `lib/auth.js`.
 *
 * Can be used as the factory argument to `vi.mock()`:
 * ```ts
 * vi.mock("../../../src/lib/auth.js", () => createAuthMock({ ... }));
 * ```
 */
export function createAuthMock(options: AuthMockOptions = {}): Record<string, unknown> {
  const mock: Record<string, unknown> = {};

  if (options.useSession !== undefined) {
    mock.useSession = options.useSession;
  }

  if (options.hasRole === true) {
    mock.hasRole = standardHasRole;
  }

  if (options.fetchAuthState !== undefined) {
    mock.fetchAuthState = options.fetchAuthState;
  }

  if (options.extras) {
    Object.assign(mock, options.extras);
  }

  return mock;
}

/**
 * Creates a mock module for `contexts/auth-extras-context.js`, which owns `useAuthExtras`.
 *
 * ```ts
 * vi.mock("../../../src/contexts/auth-extras-context.js", () =>
 *   createAuthExtrasMock({ useAuthExtras: mockUseAuthExtras }),
 * );
 * ```
 */
export function createAuthExtrasMock(options: { useAuthExtras: unknown }): Record<string, unknown> {
  return { useAuthExtras: options.useAuthExtras };
}
