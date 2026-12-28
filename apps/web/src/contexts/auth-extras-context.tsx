import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactElement, ReactNode } from "react";

import type { Role } from "@snc/shared";

import { fetchAuthState, useSession } from "../lib/auth.js";
import type { AuthState } from "../lib/auth.js";

// ── Public Types ──

/** What the shell needs beyond the session user: roles and Patron / Founder status. */
export interface AuthExtras {
  readonly roles: Role[];
  readonly isPatron: boolean;
  readonly isFounder: boolean;
  readonly founderSince: string | null;
  readonly adminMfaRequired: boolean;
}

export interface AuthExtrasProviderProps {
  readonly children: ReactNode;
  /**
   * The root route's server-rendered auth state (`GET /api/me` on the server). It is what the
   * shell shows from the first paint until the live session and its own `/api/me` settle.
   */
  readonly serverAuth?: AuthState | undefined;
}

// ── Private Constants ──

/** A guest's extras: no roles and neither supporter status. */
export const NO_EXTRAS: AuthExtras = {
  roles: [],
  isPatron: false,
  isFounder: false,
  founderSince: null,
  adminMfaRequired: false,
};

// ── Context ──

const AuthExtrasContext = createContext<AuthExtras | null>(null);

// ── Private Helpers ──

const extrasOf = (state: AuthState): AuthExtras => ({
  roles: state.roles,
  isPatron: state.isPatron,
  isFounder: state.isFounder,
  founderSince: state.founderSince,
  adminMfaRequired: state.adminMfaRequired,
});

const extrasEqual = (a: AuthExtras, b: AuthExtras): boolean =>
  a.isPatron === b.isPatron &&
  a.isFounder === b.isFounder &&
  a.founderSince === b.founderSince &&
  a.adminMfaRequired === b.adminMfaRequired &&
  a.roles.length === b.roles.length &&
  a.roles.every((role, index) => role === b.roles[index]);

interface SessionShape {
  readonly data: {
    readonly user: { readonly id: string; readonly twoFactorEnabled?: boolean | null | undefined };
  } | null;
  readonly isPending: boolean;
}

/**
 * Resolve the extras to show now, fetching `/api/me` at most once per user/MFA-state transition.
 *
 * The user is tracked by id and `twoFactorEnabled`, never by the session object: a session refetch
 * that hands back a new object for the same user and MFA state does not refetch, while enrolling
 * or disabling MFA does. While the session is still pending the seed's user is resolved for, so
 * the first client `/api/me` starts alongside the session request rather than after it. The seed
 * stays on screen until the fetch for the *current* user and MFA state settles; a response for a
 * user who has since been replaced or signed out is dropped rather than shown. A confirmed guest
 * clears the settled result, so the next sign-in fetches again. When the response matches this
 * user's current seed, verification is tracked in a ref and the seed remains the settled value,
 * avoiding a state update while the shell's children are hydrating.
 */
function useResolvedAuthExtras(
  session: SessionShape,
  seed: AuthState | undefined,
  enabled: boolean,
): AuthExtras {
  const seedExtras = useMemo(() => (seed === undefined ? null : extrasOf(seed)), [seed]);
  const seedUserId = seed?.user?.id;
  const sessionUser = session.data?.user;
  const userId = sessionUser?.id ?? (session.isPending ? seedUserId ?? null : null);
  const twoFactorEnabled = sessionUser?.twoFactorEnabled === true ||
    (sessionUser === undefined && session.isPending && seed?.user?.twoFactorEnabled === true);
  const resolutionKey = userId === null ? null : `${userId}:${twoFactorEnabled}`;
  const [settled, setSettled] = useState<{
    readonly resolutionKey: string;
    readonly extras: AuthExtras;
  } | null>(null);
  const inFlightRef = useRef<Set<string>>(new Set());
  const activeResolutionRef = useRef<string | null>(null);
  const verifiedRef = useRef<{ readonly resolutionKey: string; readonly viaSeed: boolean } | null>(null);
  const latestSeedRef = useRef<{ readonly seed: AuthState | undefined; readonly extras: AuthExtras | null }>({
    seed,
    extras: seedExtras,
  });
  latestSeedRef.current = { seed, extras: seedExtras };

  useEffect(() => {
    activeResolutionRef.current = resolutionKey;
    if (!enabled || userId === null || resolutionKey === null) {
      inFlightRef.current.clear();
      verifiedRef.current = null;
      setSettled((previous) => (previous === null ? previous : null));
      return;
    }
    const verified = verifiedRef.current;
    if (
      inFlightRef.current.has(resolutionKey) ||
      settled?.resolutionKey === resolutionKey ||
      (verified !== null && verified.resolutionKey === resolutionKey && (!verified.viaSeed || seedUserId === userId))
    ) {
      return;
    }

    inFlightRef.current.add(resolutionKey);
    void (async () => {
      const state = await fetchAuthState();
      inFlightRef.current.delete(resolutionKey);
      // A response for someone who is no longer signed in, or whose MFA state changed, must not surface.
      if (activeResolutionRef.current !== resolutionKey) return;
      const nextExtras = extrasOf(state);
      const { seed: currentSeed, extras: currentSeedExtras } = latestSeedRef.current;
      if (currentSeed?.user?.id === userId && currentSeedExtras !== null && extrasEqual(nextExtras, currentSeedExtras)) {
        verifiedRef.current = { resolutionKey, viaSeed: true };
        return;
      }
      verifiedRef.current = { resolutionKey, viaSeed: false };
      setSettled({ resolutionKey, extras: nextExtras });
    })();
  }, [enabled, userId, resolutionKey, settled, seedUserId]);

  if (settled !== null && settled.resolutionKey === resolutionKey) return settled.extras;
  // Only the seed for this user is worth holding: the live session may already name someone else.
  if (seedExtras !== null && (session.isPending || seed?.user?.id === userId)) return seedExtras;
  return NO_EXTRAS;
}

// ── Provider ──

/**
 * Resolves `AuthExtras` once for the whole shell.
 *
 * Seeded with the root route's SSR auth state, it shows that seed from the first paint and keeps
 * showing it until its own `GET /api/me` for the signed-in user settles, so the header never
 * drops a Founder ring or a role-gated item between hydration and the first client response. The
 * fetch runs at most once per user/MFA-state transition however many components read the context.
 */
export function AuthExtrasProvider({ children, serverAuth }: AuthExtrasProviderProps): ReactElement {
  const session = useSession();
  const extras = useResolvedAuthExtras(session, serverAuth, true);

  return <AuthExtrasContext.Provider value={extras}>{children}</AuthExtrasContext.Provider>;
}

// ── Consumer Hook ──

/**
 * The current user's roles and Patron / Founder status.
 *
 * Inside `AuthExtrasProvider` it reads the shell's single resolved value. Mounted without the
 * provider (an isolated component test) it resolves its own extras from the live session with the
 * same once-per-user/MFA-state rule, starting from the guest extras.
 */
export function useAuthExtras(): AuthExtras {
  const provided = useContext(AuthExtrasContext);
  const session = useSession();
  const local = useResolvedAuthExtras(session, undefined, provided === null);

  return provided ?? local;
}
