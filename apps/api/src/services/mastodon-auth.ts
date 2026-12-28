import { randomUUID, randomBytes } from "node:crypto";
import { lookup } from "node:dns/promises";

import { and, eq } from "drizzle-orm";
import { AppError, isPublicIpAddress, ok, err } from "@snc/shared";
import type { Result } from "@snc/shared";

import { db } from "../db/connection.js";
import { mastodonApps } from "../db/schema/mastodon.schema.js";
import { users, accounts, sessions } from "../db/schema/user.schema.js";
import { config } from "../config.js";
import { createOAuthPkcePair, createOAuthStateStore } from "../lib/oauth-state-store.js";
import { rootLogger } from "../logging/logger.js";

// ── Types ──

interface MastodonAppRegistration {
  client_id: string;
  client_secret: string;
}

interface MastodonTokenResponse {
  access_token: string;
  token_type: string;
  scope: string;
  created_at: number;
}

interface MastodonAccount {
  id: string;
  username: string;
  acct: string;
  display_name: string;
  avatar: string | null;
}

interface MastodonAuthResult {
  userId: string;
  sessionToken: string;
  sessionId: string;
  expiresAt: Date;
}

// ── CSRF State Store ──

interface StateEntry {
  instanceDomain: string;
  codeVerifier: string;
}

const stateStore = createOAuthStateStore<StateEntry>();

// ── Private Helpers ──

/**
 * Build the Mastodon redirect URI from config or fall back to the default.
 */
const getMastodonRedirectUri = (): string =>
  config.MASTODON_REDIRECT_URI ??
  `${config.BETTER_AUTH_URL}/api/auth/mastodon/callback`;

/**
 * Fixed copy for an unreachable instance. The instance domain is caller-supplied, so it
 * stays a logged structured field; echoing it would put caller text in the client response.
 */
const UNREACHABLE_INSTANCE_MESSAGE = "Could not reach the Mastodon instance";
const MASTODON_FETCH_TIMEOUT_MS = 10_000;

/** Refuse instances whose complete DNS answer is not ordinary public unicast. */
async function assertPublicInstance(instanceDomain: string): Promise<Result<void>> {
  let addresses: string[];
  try {
    const answer = await lookup(instanceDomain, { all: true });
    addresses = answer.map((entry) => entry.address);
  } catch (e) {
    rootLogger.warn(
      { instanceDomain, error: e instanceof Error ? e.message : String(e) },
      "Mastodon instance DNS resolution failed",
    );
    return err(new AppError("MASTODON_UNREACHABLE", UNREACHABLE_INSTANCE_MESSAGE, 502));
  }

  if (addresses.length > 0 && addresses.every(isPublicIpAddress)) return ok(undefined);

  rootLogger.warn(
    { instanceDomain },
    "Mastodon instance refused because it did not resolve only to public addresses",
  );
  return err(new AppError(
    "MASTODON_INSTANCE_NOT_PUBLIC",
    "Mastodon instance must resolve to a public address",
    400,
  ));
}

// ── Public API ──

/**
 * Look up or register an OAuth app for a Mastodon instance.
 * Caches app credentials in the mastodon_apps table to avoid re-registration.
 * Refuses private, loopback, link-local, shared and other non-public DNS answers
 * before any cache read or provider request; provider fetches reject redirects
 * and time out after ten seconds.
 */
export async function getOrRegisterApp(
  instanceDomain: string,
  redirectUri: string,
): Promise<Result<MastodonAppRegistration>> {
  const publicInstance = await assertPublicInstance(instanceDomain);
  if (!publicInstance.ok) return publicInstance;

  // Check DB cache first
  const [existing] = await db
    .select()
    .from(mastodonApps)
    .where(eq(mastodonApps.instanceDomain, instanceDomain));

  if (existing) {
    return ok({ client_id: existing.clientId, client_secret: existing.clientSecret });
  }

  // Register a new app with the instance
  let regResponse: Response;
  try {
    regResponse = await fetch(`https://${instanceDomain}/api/v1/apps`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_name: "S/NC",
        redirect_uris: redirectUri,
        scopes: "read:accounts",
        website: config.BETTER_AUTH_URL,
      }),
      redirect: "error",
      signal: AbortSignal.timeout(MASTODON_FETCH_TIMEOUT_MS),
    });
  } catch (e) {
    rootLogger.error({ instanceDomain, error: e instanceof Error ? e.message : String(e) }, "Mastodon app registration fetch failed");
    return err(new AppError("MASTODON_UNREACHABLE", UNREACHABLE_INSTANCE_MESSAGE, 502));
  }

  if (!regResponse.ok) {
    rootLogger.error({ instanceDomain, status: regResponse.status }, "Mastodon app registration rejected");
    return err(new AppError("MASTODON_REGISTRATION_FAILED", `Mastodon instance rejected app registration`, 502));
  }

  const registration = (await regResponse.json()) as MastodonAppRegistration;

  // Persist to DB cache
  await db
    .insert(mastodonApps)
    .values({
      instanceDomain,
      clientId: registration.client_id,
      clientSecret: registration.client_secret,
    })
    .onConflictDoNothing();

  return ok(registration);
}

/**
 * Generate an authorization URL for the Mastodon OAuth flow.
 * Returns the URL and a CSRF state token stored in memory.
 */
export async function startMastodonAuth(
  instanceDomain: string,
): Promise<Result<{ authorizationUrl: string; state: string }>> {
  const redirectUri = getMastodonRedirectUri();
  const appResult = await getOrRegisterApp(instanceDomain, redirectUri);
  if (!appResult.ok) return appResult;

  const state = randomBytes(32).toString("hex");
  const { codeVerifier, codeChallenge } = createOAuthPkcePair();
  stateStore.set(state, { instanceDomain, codeVerifier });

  const params = new URLSearchParams({
    client_id: appResult.value.client_id,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "read:accounts",
    state,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
  });

  const authorizationUrl = `https://${instanceDomain}/oauth/authorize?${params.toString()}`;
  return ok({ authorizationUrl, state });
}

/**
 * Handle the Mastodon OAuth callback: exchange code for token, fetch profile,
 * and create or link the user account. Returns a session for the authenticated user.
 */
export async function handleMastodonCallback(
  code: string,
  state: string,
): Promise<Result<MastodonAuthResult>> {
  // Validate and consume CSRF state before app lookup, provider access, or account writes.
  const consumed = stateStore.consume(state);
  if (consumed.status === "invalid") {
    return err(new AppError("MASTODON_INVALID_STATE", "Invalid or expired OAuth state", 400));
  }
  if (consumed.status === "expired") {
    return err(new AppError("MASTODON_STATE_EXPIRED", "OAuth state has expired", 400));
  }

  const { instanceDomain, codeVerifier } = consumed.value;
  const redirectUri = getMastodonRedirectUri();

  const appResult = await getOrRegisterApp(instanceDomain, redirectUri);
  if (!appResult.ok) return appResult;

  // Exchange code for token
  let tokenResponse: Response;
  try {
    tokenResponse = await fetch(`https://${instanceDomain}/oauth/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_id: appResult.value.client_id,
        client_secret: appResult.value.client_secret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
        code,
        code_verifier: codeVerifier,
        scope: "read:accounts",
      }),
      redirect: "error",
      signal: AbortSignal.timeout(MASTODON_FETCH_TIMEOUT_MS),
    });
  } catch (e) {
    rootLogger.error({ instanceDomain, error: e instanceof Error ? e.message : String(e) }, "Mastodon token exchange fetch failed");
    return err(new AppError("MASTODON_UNREACHABLE", UNREACHABLE_INSTANCE_MESSAGE, 502));
  }

  if (!tokenResponse.ok) {
    return err(new AppError("MASTODON_TOKEN_FAILED", "Failed to exchange authorization code", 502));
  }

  const tokenData = (await tokenResponse.json()) as MastodonTokenResponse;

  // Fetch the user profile
  let profileResponse: Response;
  try {
    profileResponse = await fetch(`https://${instanceDomain}/api/v1/accounts/verify_credentials`, {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
      redirect: "error",
      signal: AbortSignal.timeout(MASTODON_FETCH_TIMEOUT_MS),
    });
  } catch (e) {
    rootLogger.error({ instanceDomain, error: e instanceof Error ? e.message : String(e) }, "Mastodon profile fetch failed");
    return err(new AppError("MASTODON_UNREACHABLE", UNREACHABLE_INSTANCE_MESSAGE, 502));
  }

  if (!profileResponse.ok) {
    return err(new AppError("MASTODON_PROFILE_FAILED", "Failed to fetch Mastodon profile", 502));
  }

  const profile = (await profileResponse.json()) as MastodonAccount;
  const providerAccountId = `${profile.username}@${instanceDomain}`;

  // Check for existing linked account
  const [existingAccount] = await db
    .select()
    .from(accounts)
    .where(
      and(
        eq(accounts.providerId, "mastodon"),
        eq(accounts.accountId, providerAccountId),
      ),
    );

  let userId: string;

  if (existingAccount) {
    userId = existingAccount.userId;

    // Update access token
    const now = new Date();
    await db
      .update(accounts)
      .set({ accessToken: tokenData.access_token, updatedAt: now })
      .where(eq(accounts.id, existingAccount.id));
  } else {
    // A Mastodon username is not proof of control over the matching email address.
    // Always create a distinct user with a random reserved-domain placeholder;
    // only the verified provider-account link above may select an existing user.
    const newUserId = randomUUID();
    const emailPlaceholder = `mastodon+${randomUUID()}@users.invalid`;
    const now = new Date();
    const displayName = profile.display_name || profile.username;
    await db.insert(users).values({
      id: newUserId,
      name: displayName,
      email: emailPlaceholder,
      emailVerified: false,
      image: profile.avatar ?? null,
      createdAt: now,
      updatedAt: now,
    });
    userId = newUserId;

    // Create the account link
    await db.insert(accounts).values({
      id: randomUUID(),
      userId,
      accountId: providerAccountId,
      providerId: "mastodon",
      accessToken: tokenData.access_token,
      refreshToken: null,
      accessTokenExpiresAt: null,
      refreshTokenExpiresAt: null,
      scope: tokenData.scope,
      idToken: null,
      password: null,
      createdAt: now,
      updatedAt: now,
    });
  }

  // Create a Better Auth-compatible session
  const sessionToken = randomBytes(32).toString("hex");
  const sessionId = randomUUID();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days
  const now = new Date();

  await db.insert(sessions).values({
    id: sessionId,
    userId,
    token: sessionToken,
    expiresAt,
    ipAddress: null,
    userAgent: null,
    createdAt: now,
    updatedAt: now,
  });

  rootLogger.info({ event: "mastodon_login", userId, instanceDomain }, "Mastodon login successful");

  return ok({ userId, sessionToken, sessionId, expiresAt });
}

/**
 * Remove every expired Mastodon OAuth state with a full store scan. This is an explicit
 * maintenance hook; insertion also prunes and callbacks independently enforce their own expiry.
 */
export function cleanExpiredStates(): void {
  stateStore.prune();
}

/**
 * Clear every Mastodon OAuth state for deterministic test or process isolation. This is not a
 * scheduled production cleanup mechanism; outstanding callbacks become invalid immediately.
 */
export function clearMastodonAuthStates(): void {
  stateStore.clear();
}
