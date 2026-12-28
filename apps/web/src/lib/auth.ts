import type { Role, User, Session, AuthSession } from "@snc/shared";

import { authClient } from "./auth-client.js";
import { apiGet } from "./fetch-utils.js";

// ── Public API: Re-exports ──

export type { Role, User, Session, AuthSession };

export const useSession = authClient.useSession;

// ── Public API: fetchAuthState ──

export interface AuthState {
  readonly user: User | null;
  readonly roles: Role[];
  readonly isPatron: boolean;
  /** Permanent Founder Supporter status; independent of any live subscription or feature flag. */
  readonly isFounder: boolean;
  readonly founderSince: string | null;
  readonly adminMfaRequired: boolean;
}

/** Default auth state for unauthenticated/guest users. */
export const GUEST_AUTH_STATE: AuthState = {
  user: null,
  roles: [],
  isPatron: false,
  isFounder: false,
  founderSince: null,
  adminMfaRequired: false,
};

interface MeResponseBody {
  readonly user: User | null;
  readonly roles?: Role[];
  readonly isPatron?: boolean;
  readonly isFounder?: boolean;
  readonly founderSince?: string | null;
  readonly adminMfaRequired?: boolean;
}

/**
 * Narrow the `GET /api/me` body to an `AuthState`. Only a literal `true` grants patron or
 * Founder status, so an older API without the fields reads as neither rather than as both.
 */
function toAuthState(body: MeResponseBody): AuthState {
  return {
    user: body.user ?? null,
    roles: body.roles ?? [],
    isPatron: body.isPatron === true,
    isFounder: body.isFounder === true,
    founderSince: typeof body.founderSince === "string" ? body.founderSince : null,
    adminMfaRequired: body.adminMfaRequired === true,
  };
}

/** Fetch the current user's authentication state, returning null user on failure. */
export async function fetchAuthState(): Promise<AuthState> {
  try {
    return toAuthState(await apiGet<MeResponseBody>("/api/me"));
  } catch {
    return GUEST_AUTH_STATE;
  }
}

// ── Public API: hasRole ──

/** Check whether the given roles array includes a specific role. */
export function hasRole(roles: readonly Role[], role: Role): boolean {
  return roles.includes(role);
}
