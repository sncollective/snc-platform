# Authentication & Authorization

S/NC uses [Better Auth](https://www.better-auth.com/) for session-based authentication with email/password credentials and optional TOTP multi-factor authentication (MFA), backed by a Drizzle/PostgreSQL adapter. The API server also acts as an **OIDC identity provider** (via `@better-auth/oauth-provider`'s `oauthProvider` plugin), allowing external services like Seafile to authenticate against S/NC. Authorization is role-based: platform roles (`admin`, `stakeholder`) are stored in a custom `user_roles` join table and loaded into every authenticated request's Hono context. Users without any platform role are registered users; paying users with an active platform subscription are patrons. "Creator" is an entity type, not a role — users participate in creator teams (see [creators.md](creators.md)).

## How It Works

### Server-side (API)

1. **Better Auth instance** (`apps/api/src/auth/auth.ts`) is configured with email/password auth, email verification, email OTP (for password resets and sign-in codes), TOTP MFA, a JWT plugin (RS256 JWKS), and the OIDC provider plugin. Plugin order is security-relevant: JWT → twoFactor → OIDC provider → email OTP → local MFA guards → HIBP password guard → observational audit logging. This makes twoFactor delete the temporary password-only session before OIDC can act on a signed `oauth_query`, and makes audit events observe the final MFA/OIDC outcome. Passwords are explicitly bounded to 8–128 characters. Email/password signup requires the additional body field `ageEligibilityConfirmed: true`; a Better Auth before hook refuses any other value with 400 before creating an account, and an after hook appends the Terms and age-eligibility attestation to `consent_log` with source `signup:age-18-plus`. The flow never collects a birthdate, and a consent-log failure is logged by user id without invalidating the account. Sessions expire after seven days (`session.expiresIn: 604800`) and refresh at most once per day (`session.updateAge: 86400`), once at least one day has elapsed since creation or the last refresh; each refresh resets the seven-day expiry window from that refresh. The email OTP plugin stores only hashed codes, expires them after ten minutes (`expiresIn: 600`, matching the email copy), and sets `disableSignUp: false` so sign-in OTP verification can create an account for email-capture flows. The Drizzle adapter uses `usePlural: true`, so table names match the schema (`users`, `sessions`, etc.).

   MFA uses six-digit, 30-second TOTP with issuer `Signal to Noise Collective`. Enrollment requires a password and a valid code (`skipVerificationOnEnable: false`); passwordless accounts cannot enroll until they set a password (`allowPasswordless: false`). Better Auth encrypts the TOTP secret and ten single-use backup codes with `BETTER_AUTH_SECRET`. The pending-login cookie lasts ten minutes, an opted-in trusted-device cookie lasts 30 days, and ten consecutive failed second-factor attempts lock the account for 15 minutes. `/api/auth/two-factor/*` also shares the strict auth rate limit.

   An MFA-enabled account cannot use `/sign-in/email-otp` or `/email-otp/verify-email` to bypass its password and authenticator. The guard returns rate-limited `403 MFA_EMAIL_OTP_DISABLED` with an actionable password-and-authenticator message; this explicit policy refusal is accepted and uses the same strict auth bucket as the other sign-in/sign-up paths, including `/sign-up/email`. Email verification still succeeds, but only a session freshly created for an unauthenticated MFA user is stripped. A matching pre-existing session is preserved, so an already-signed-in user clicking a verification link is not signed out.

   Optional breached-password screening is enabled with `HIBP_PASSWORD_CHECK_ENABLED=true`. Before `/sign-up/email`, `/change-password`, and `/email-otp/reset-password`, the API hashes the non-empty candidate locally with SHA-1 and sends only the uppercase five-character prefix to HIBP's k-anonymity range endpoint. `Add-Padding: true` obscures which range entries are real, and the client uses an identifying User-Agent, rejects redirects, and times out after three seconds. Only an exact remaining-suffix match with a count greater than zero is refused with `400 PASSWORD_COMPROMISED`; padded `:0` entries are not breaches. A timeout, network failure, or non-200 response fails open so a HIBP outage cannot block account or password recovery. The audit events `password_compromised_rejected` and `hibp_check_unavailable` contain fixed metadata only, never the password, full hash, suffix, or email address. The flag defaults to `false`, so no HIBP request occurs unless an operator opts in.

2. **Session validation** happens in Hono middleware. Three middleware variants cover all cases:
   - `requireAuth` (`middleware/require-auth.ts`) — resolves the session from request headers via `auth.api.getSession()`, hydrates user/session/roles onto the Hono context, and throws `UnauthorizedError` (401) if no valid session exists.
   - `optionalAuth` (`middleware/optional-auth.ts`) — same resolution, but sets `null`/empty values instead of throwing. Never errors.
   - `requireRole(...roles)` (`middleware/require-role.ts`) — factory that checks if the authenticated user holds at least one of the specified roles. Throws `ForbiddenError` (403) if not. Must be chained after `requireAuth`. With `REQUIRE_ADMIN_MFA=true`, an authorization that depends specifically on `admin` also requires `user.twoFactorEnabled`; refusal is `403 MFA_REQUIRED`. This enforces enrollment, not a fresh TOTP proof on every request. Settings, `GET /api/me`, `GET /api/me/providers`, and Better Auth's `/api/auth/two-factor/*` endpoints stay reachable so an admin can enroll without lockout.

3. **Context hydration** (`middleware/auth-helpers.ts`) normalizes the raw Better Auth session into typed `User`, `Session`, and `Role[]` values. Dates are converted to ISO strings; `image` is normalized to `null`. Roles are fetched from the `user_roles` table via `getUserRoles()`.

4. **Typed Hono env** (`middleware/auth-env.ts`) defines `AuthEnv` with `Variables: { user, session, roles, logger }` so route handlers get full type safety via `c.get("user")` etc. `OptionalAuthEnv` (in `optional-auth.ts`) makes `user` and `session` nullable.

5. **OIDC provider** — S/NC acts as an identity provider. The `oauthProvider` plugin (`@better-auth/oauth-provider`) issues JWTs with `roles` in the user info claim (via `customUserInfoClaims`). Trusted clients are cached via `cachedTrustedClients` in the Better Auth config and seeded into `oauth_clients` at startup by `seed-oidc-clients.ts` (upsert on `clientId` with SHA-256 base64url hashed client secret). PKCE is optional per client (`requirePKCE: false` on Seafile; a client that sends a challenge still gets it verified; see Key Decisions). Consent is skipped for trusted clients (`skipConsent: true`). A signed-out authorize request lands on the login page with the request's query string; after sign-in the page resumes it with only the authorization-request parameters (`client_id`, `redirect_uri`, `response_type`, `scope`, `state`, `nonce`, `code_challenge`, `code_challenge_method`, `prompt`, `max_age`), forwarding the first value of each when it is non-empty and at most 2048 characters.

6. **Role lookup** (`auth/user-roles.ts`) provides `getUserRoles(userId)` and `batchGetUserRoles(userIds)` for single and batch role queries against the `user_roles` table.

### Client-side (Web)

1. **Better Auth client** (`apps/web/src/lib/auth-client.ts`) — a `createAuthClient()` instance with the `emailOTPClient` and `twoFactorClient` plugins. Provides `useSession()` for reactive session state. Settings also calls `revokeOtherSessions()` to sign out every other browser and device while preserving the current session, with pending, success, and failure feedback. Email-capture UI uses `emailOtp.sendVerificationOtp({ type: "sign-in" })` followed by `signIn.emailOtp()` so anonymous users can create/sign into an account with a code before completing capture actions.

2. **Auth state fetching** (`apps/web/src/lib/auth.ts`) — `fetchAuthState()` calls `GET /api/me` and returns `{ user, roles, isPatron, isFounder, founderSince, adminMfaRequired }`. `isFounder` and `founderSince` are permanent Founder Supporter status, independent of any live subscription; both patron and Founder status are read only from a literal `true`, so an older API without the fields reads as neither. `hasRole(roles, role)` is a pure helper for role checks.

3. **Auth extras context** (`apps/web/src/contexts/auth-extras-context.tsx`) — `useAuthExtras()` returns the signed-in user's roles and Patron / Founder status from one shell-wide `AuthExtrasProvider`, mounted in the root layout and seeded with the root route's server-rendered auth state. The provider tracks the user by id, fetches `GET /api/me` at most once per user-id transition, and keeps showing the seed until that fetch settles, so the header never drops a Founder ring or a role-gated item between hydration and the first client response. Rendered outside the provider (an isolated component test), the hook resolves its own extras from the live session with the same once-per-user rule.

4. **Root auth state and route guards** — the root route resolves `GET /api/me` in its `beforeLoad` and returns it as `context.authState`; every child guard and loader reads it through `resolveRouteAuthState(context)` (`apps/web/src/lib/route-auth.ts`) instead of fetching the same endpoint again for one server render. The helper falls back to its own fetch when no root context reaches it.

5. **Login redirects** (`apps/web/src/lib/return-to.ts`) — `buildLoginRedirect(currentPath)` attaches a `returnTo` query param (skipping `/`, `/login`, `/register`). `getValidReturnTo(returnTo)` sanitizes the value, rejecting non-relative paths and falling back to `/feed`. `parseReturnToTarget(returnTo)` turns a validated path into a router target `{ to, search?, hash? }`, so a `returnTo` that carries a query string (such as `/checkout/success?kind=founder&session_id=...`) keeps it through the redirect. Both `/login` and `/register` accept `validateSearch` of `returnTo`, hand it to the OAuth `callbackURL` (as the validated string), and preserve it on the `/login` to `/register` cross-links.

   The Settings security section provides the five MFA states: password-gated setup, QR/manual-key enrollment with six-digit verification, one-time backup-code copy/download, enabled-state regeneration and password-gated disable, and set-password guidance for OAuth-only users. QR images are generated locally; no third-party QR service receives the TOTP URI. The `/login` credential form switches inline to TOTP or backup-code verification without losing `returnTo` or the OIDC authorize query, with an unchecked-by-default **Trust this device for 30 days** option. When admin enrollment is required, `/admin` renders a notice linking to Settings rather than mounting admin resources. Existing creator-join and live-notification capture forms explain the password-and-authenticator path when the API returns `MFA_EMAIL_OTP_DISABLED`.

6. **Guest pages** — `/register` presents an unchecked-by-default confirmation that the visitor meets the current minimum account age and agrees to the linked Terms of Service; client validation and the API both require it. `/login`, `/register` and `/forgot-password` send an already-signed-in visitor on in `beforeLoad` (to the validated `returnTo`, default `/feed`) and otherwise render the full guest form on the server; nothing on them waits on the client session, so a hard load is never blank and a background session refetch cannot unmount a half-filled form. After a successful email sign-in or sign-up the form calls `router.invalidate()`, which re-runs the route guard against the fresh session (the guard performs the redirect and refreshes the shell's auth state on the way). `useGuestRedirect()` (`apps/web/src/hooks/use-guest-redirect.ts`) covers a session that appears while such a page is already open (a sign-in in another tab): keyed on the user id, it re-runs the guards the same way. `/login` leaves an OIDC authorize request on the URL to the form, which resumes it with `navigateExternal(getOidcAuthorizeUrl())` read at submit time.

7. **Access denied** (`apps/web/src/lib/errors.ts`) — `AccessDeniedError` (403) is thrown by route `beforeLoad` guards when a user lacks required permissions.

## Routes

### Auth endpoints (`/api/auth/*`)

All auth endpoints are handled by Better Auth's built-in handler via a catch-all route. The following are explicitly documented with OpenAPI schemas:

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/auth/sign-up/email` | None | Register with name, email, password (8–128 chars), and `ageEligibilityConfirmed: true`. Refuses an unconfirmed signup with 400, records its consent on success, and sends verification email. |
| POST | `/api/auth/sign-in/email` | None | Authenticate with email and password. Sets a session cookie, or returns `twoFactorRedirect` and a ten-minute challenge cookie without an active session when MFA is required. |
| POST | `/api/auth/sign-out` | Session | Destroy the current session. |
| GET | `/api/auth/get-session` | Optional | Return current session and user info, or null. |
| ALL | `/api/auth/*` | Varies | Catch-all for other Better Auth endpoints (OIDC, email verification, verification resend, password reset and reset request, OTP sign-in, JWKS, etc.). |

`POST /api/auth/revoke-other-sessions` is handled by the `ALL /api/auth/*` catch-all rather than an explicit OpenAPI schema. It requires an authoritative database-verified session through Better Auth's `sensitiveSessionMiddleware` (not `Fresh session`) and destroys every other session for the current user while preserving this device.

### Session info endpoint

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/me` | Optional | Returns `{ user, session, roles, isPatron, isFounder, founderSince, adminMfaRequired }` when authenticated; `{ user: null }` otherwise. `user.twoFactorEnabled` is always explicit. Patron status is derived from an active platform-type subscription. |

### Self-service privacy endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/me/export` | Session | Download the complete allowlisted, versioned JSON account export as a no-store attachment. Email-keyed foreign records are included only when the account email is verified. |
| POST | `/api/me/delete` | Session + re-authentication | Erase the account with JSON body `{ confirmation: "DELETE", password? }`. Credential accounts require their current password. Passwordless accounts require the current authoritative `sessions.createdAt` to be within ten minutes; a stale session returns `403 REAUTH_REQUIRED`. |

Account deletion refuses the sole platform admin, sole owner of a non-archived creator, and
blocking recurring subscriptions. Successful deletion expires Better Auth's `sessionToken` and,
when present, `sessionData` cookies using the exact cookie names and attributes from
`auth.$context.authCookies`, including `Domain`, `Path`, `SameSite`, `HttpOnly`, and `Secure` on
`__Secure-` variants. A non-JSON form body is rejected by the JSON validator.

The privacy-request log hashes normalized email with keyed HMAC-SHA256 (`hashVersion = 1`).
`PRIVACY_LOG_HMAC_KEY` is the preferred independent key for 24-month correlation. When unset,
the key is derived from `BETTER_AUTH_SECRET` using HKDF-SHA256 with info
`snc-privacy-request-subject-hash-v1`; rotating that fallback secret changes later hashes and
breaks correlation with older request rows. Raw subject email is never stored in the request log.

### OAuth connect and sign-in endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/streaming/connect/twitch/start`, `/api/streaming/connect/youtube/start` | Creator `manageStreaming` | Start a streaming-account connect flow; returns the provider authorization URL. |
| GET | `/api/streaming/connect/twitch/callback`, `/api/streaming/connect/youtube/callback` | None (state-bound) | Complete the connect flow, auto-create the simulcast destination, redirect to the creator's streaming page. |
| POST | `/api/auth/mastodon/start` | None | Start a Mastodon sign-in for an instance domain; returns the authorization URL. |
| GET | `/api/auth/mastodon/callback` | None (state-bound) | Complete the Mastodon sign-in, create or link the account, set the session cookie. |

The two Mastodon endpoints are mounted only when `FEATURE_SOCIAL_MASTODON=true`; the flag defaults to `false`. Disabled requests return 404 and the endpoints are omitted from OpenAPI. The router also retains its own feature guard before validation, start-specific limiting or provider work. When enabled, the service resolves every instance hostname and refuses the flow unless every answer is public unicast. App registration, token exchange and profile fetches reject redirects and have ten-second timeouts. A callback selects an existing user only through its exact `mastodon` account link; it never treats the synthesized `username@instance` identity as proof of an existing email account. New identities receive a random `mastodon+<uuid>@users.invalid` placeholder with `emailVerified: false`. The response uses Better Auth's HMAC-signed session-cookie value and the `__Secure-better-auth.session_token` name on HTTPS. Like Better Auth's default, the cookie is host-only and has no `Domain` attribute.

## Rate limiting

Every API limiter is a fixed-window counter **per client IP, held in memory by each API process**. There is no shared store: a restart empties every bucket, and processes behind a load balancer each count for themselves. The limiters bound application-side abuse; connection-level volumetric defense belongs to the reverse proxy and firewall.

`POST /api/me/delete` also has a **process-local per-user failed-password throttle**: five failed
credential checks in a 15-minute fixed window refuse further checks with 429, preventing a stolen
session from brute-forcing the password across rotating IPs. Like every other in-memory S/NC
limiter, its counters are per API process, disappear on restart, and are not shared across
replicas. A successful verification clears the user's window. Only the explicit non-production
`AUTH_RATE_LIMIT_PROFILE=e2e` raises this cap to 1,000; production rejects that profile.

Each refusal is `429` with `{ "error": { "code": "RATE_LIMIT_EXCEEDED", "message": "…" } }` and a `Retry-After` header giving the seconds left in the window.

| Surface | Limit (per minute) | Scope |
|---------|--------------------|-------|
| Better Auth strict paths under `/api/auth/`: `sign-in/*`, `sign-up/*`, `email-otp/*`, `forget-password`, `reset-password`, `request-password-reset`, `send-verification-email`, `verify-email`, `change-password`, `change-email`, `delete-user`, `two-factor/*` | 10 | One shared bucket per client IP. The password-reset request and the verification-resend path are strict because both are active in Better Auth 1.6.23 and can trigger outbound email. |
| Every other `/api/auth/*` path (session lookup, sign-out, social callback, OIDC authorize/token/JWKS, Mastodon callback) | 60 | General auth bucket; relaxed to `1_000` only under `AUTH_RATE_LIMIT_PROFILE=e2e`. |
| `POST /api/auth/mastodon/start` | 10 | Own start bucket **in addition to** the general auth bucket; applied before hostname validation, app lookup or registration, and state allocation. |
| `POST /api/streaming/connect/twitch/start` and `/youtube/start` | 10 | One bucket shared by both platforms, ahead of `requireAuth`, validation, permission queries, and state allocation. |
| `GET /api/streaming/connect/twitch/callback` and `/youtube/callback` | 60 | One bucket shared by both platforms, ahead of query validation, so invalid-state callbacks cannot force unlimited work. |
| `/api/uploads/*` | 300 | Router-wide, ahead of authentication; generous enough for multipart signing while bounding storage operations. |
| `/api/chat/*` | 120 | Router-wide; covers REST reads, moderation calls, and the WebSocket **upgrade request**. Individual WebSocket frames have the separate per-connection budgets below. |
| `POST /api/invites` and `POST /api/invites/:token/accept` | 10 | One bucket shared by both mutations, ahead of authentication, invite creation, email sending, and role/membership changes. |
| `GET /api/invites/:token` | 30 | Public token lookup, independently of the mutation bucket. Successful and error responses are `Cache-Control: no-store`. |
| `GET /api/join/:handleOrId` | 60 | Join-page payload; a fixed value that no profile relaxes. |
| `/api/streaming/callbacks/*` (SRS) | 30 | `1_000` under `TEST_CONTROL_PROFILE=e2e`. |
| `GET /api/sse` | 30 | Per subscription request; a reconnect counts again. |
| `GET /api/me/export` | 3 | Own per-client-IP bucket; relaxed to 1,000 only under the e2e profile. |
| `POST /api/me/delete` | 5 | Own per-client-IP bucket; relaxed to 1,000 only under the e2e profile. |
| `POST /api/studio/inquiries` | 5 | Public inquiry form. |
| `POST /api/mailing-list/subscribe` | 5 | Public double-opt-in signup; each accepted submission may send a confirmation email. |
| `POST /api/mailing-list/confirm` | 20 | Public confirmation; each attempt verifies a signed token. |
| Press PDF renders (`one-pager.pdf`, `one-sheet.pdf`, release `one-sheet.pdf` and `epk.pdf` under `/api/creators/:creatorId/press/`) | 6 | Chromium PDF rendering is expensive. |

The profile-aware caps resolve through `getAuthStrictRateLimitMax()` and `getScopedRateLimitMax()` in `apps/api/src/middleware/rate-limit.ts`:

- `AUTH_RATE_LIMIT_PROFILE=strict` (default) applies the limits in the table.
- `AUTH_RATE_LIMIT_PROFILE=e2e` raises the strict and general auth buckets and the OAuth start/callback, upload, chat, invite-lookup, invite-mutation and mailing-list caps to `1_000` per minute. It is set only for the PM2 development API (`ecosystem.config.cjs`) and the CI Playwright web server so browser/setup traffic is never throttled.
- `NODE_ENV=production` together with `AUTH_RATE_LIMIT_PROFILE=e2e` is a startup configuration error: `apps/api/src/config.ts` refuses to load, so "production stays strict" is enforced rather than merely a deployment convention. The join-page limit is a fixed value and is not relaxed by any profile.

One global scoping decision is deliberate:

- **No global `/api/*` limiter.** One budget would mix unrelated browser, upload, SSE, WebSocket-upgrade, internal SSR, and machine-callback traffic, couple NAT-shared users and e2e runs, and still not stop volumetric attacks. Limits are scoped to the route groups above.

A chat WebSocket upgrade with an `Origin` header succeeds only when that origin exactly matches one of the configured `CORS_ORIGIN` entries; other browser origins receive 403. Headerless upgrades remain available to non-browser clients. Once connected, each socket may send 10 message frames per 10 seconds and 10 join frames per 60 seconds. These baseline budgets apply even when a room's slow mode is disabled, and a refused frame performs no room or database work.

## OAuth state stores and PKCE

The streaming-connect flow (`apps/api/src/services/streaming-connect.ts`) and the Mastodon sign-in flow (`apps/api/src/services/mastodon-auth.ts`) each keep their CSRF state in a separate instance of the bounded store in `apps/api/src/lib/oauth-state-store.ts`. Both are **process-local**:

- **Ten-minute TTL, fixed at insertion.** A state expires exactly ten minutes after it was created; lookups and other activity never extend it.
- **Cap of 10,000 entries per store, per process.** Each insertion first prunes the expired oldest prefix of the store, then — if the store is still at capacity — evicts insertion-oldest entries until the new state fits. Eviction is chosen over refusing a new flow: refusing would let anyone who fills the store deny every new sign-in. `cleanExpiredStates()` on each service runs a full explicit prune; nothing schedules it, and callbacks check their own state's expiry regardless.
- **S256 PKCE on every custom flow.** Starting Mastodon, Twitch, or YouTube OAuth generates a fresh 256-bit verifier, stores it with the state, and sends only its SHA-256 base64url `code_challenge` plus `code_challenge_method=S256` to the provider. A successful state check supplies the original `code_verifier` to that provider's token exchange. The verifier is never included in the authorization URL, returned to the browser, or written to audit logs.
- **Single use, consumed first.** A callback consumes its state before any provider token, profile, key, or database request. An unknown or evicted state is `*_INVALID_STATE`, an expired one `*_STATE_EXPIRED`, and a streaming-connect state presented to the other platform's callback `*_WRONG_PLATFORM` — all 400 errors. The streaming-connect callback routes turn them into a login redirect carrying the code; the Mastodon callback returns the 400. A valid state cannot be replayed even when the provider exchange that follows fails.
- **Eviction and restarts invalidate in-flight flows.** A user whose state was evicted, or whose callback lands on another process or after a restart, must start the flow again. `clearStreamingConnectStates()` and `clearMastodonAuthStates()` exist for test and process isolation only; they are not a production cleanup mechanism.

## Schema

### `users` (Better Auth core)

| Column | Type | Notes |
|--------|------|-------|
| `id` | text PK | |
| `name` | text | Required |
| `email` | text | Unique |
| `email_verified` | boolean | Default `false` |
| `image` | text | Nullable |
| `created_at` | timestamptz | |
| `updated_at` | timestamptz | |
| `two_factor_enabled` | boolean | Default `false`; flips only after verified TOTP enrollment |

### `two_factor` (Better Auth twoFactor)

| Column | Type | Notes |
|--------|------|-------|
| `id` | text PK | |
| `secret` | text | Encrypted TOTP secret; indexed |
| `backup_codes` | text | Encrypted single-use backup-code set |
| `user_id` | text FK | Unique; references `users.id`, cascade delete |
| `verified` | boolean | `false` until the first valid TOTP confirms enrollment |
| `failed_verification_count` | integer | Default `0`; consecutive sign-in challenge failures |
| `locked_until` | timestamptz | Nullable account-lock expiry |

### `sessions` (Better Auth core)

| Column | Type | Notes |
|--------|------|-------|
| `id` | text PK | |
| `user_id` | text FK | References `users.id`, cascade delete |
| `token` | text | Unique session token |
| `expires_at` | timestamptz | |
| `ip_address` | text | Nullable |
| `user_agent` | text | Nullable |
| `created_at` | timestamptz | |
| `updated_at` | timestamptz | |

### `accounts` (Better Auth core)

| Column | Type | Notes |
|--------|------|-------|
| `id` | text PK | |
| `user_id` | text FK | References `users.id`, cascade delete |
| `account_id` | text | |
| `provider_id` | text | e.g. `"credential"` for email/password |
| `access_token` | text | Nullable |
| `refresh_token` | text | Nullable |
| `password` | text | Hashed, for credential provider |
| `created_at` | timestamptz | |
| `updated_at` | timestamptz | |

### `verifications` (Better Auth core)

| Column | Type | Notes |
|--------|------|-------|
| `id` | text PK | |
| `identifier` | text | e.g. email address |
| `value` | text | Hashed OTP or verification token |
| `expires_at` | timestamptz | |

### `user_roles` (custom)

| Column | Type | Notes |
|--------|------|-------|
| `user_id` | text FK | References `users.id`, cascade delete |
| `role` | text | `"admin"` or `"stakeholder"` |
| `created_at` | timestamptz | Default `now()` |

Composite primary key on `(user_id, role)`.

### OIDC tables

`@better-auth/oauth-provider` manages its own tables (defined in `db/schema/oidc.schema.ts`), including `oauth_clients`, `oauth_resources`, `oauth_client_resources`, `oauth_refresh_tokens`, `oauth_provider_access_tokens`, `oauth_provider_consents`, and `oauth_client_assertions` (legacy `oauth_applications`, `oauth_access_tokens`, and `oauth_consents` tables are retained for expand-migrate-contract compatibility).

## Configuration

| Variable | Required | Description |
|----------|----------|-------------|
| `BETTER_AUTH_SECRET` | Yes | Signing secret for sessions and tokens. Min 32 characters. |
| `BETTER_AUTH_URL` | Yes | Base URL of the API server (e.g. `http://localhost:3080`). Used as the JWT issuer prefix. |
| `PRIVACY_LOG_HMAC_KEY` | No | Min 32 characters when set. Dedicated keyed-HMAC secret for the 24-month pseudonymous privacy-request log. Unset, the key is HKDF-derived from `BETTER_AUTH_SECRET`; configure this independent key to preserve correlation across Better Auth secret rotation. |
| `REQUIRE_ADMIN_MFA` | No | `false` by default. When `true`, platform-admin authorization requires verified TOTP enrollment and passwordless email-OTP sign-in remains blocked for MFA accounts. |
| `HIBP_PASSWORD_CHECK_ENABLED` | No | `false` by default. When `true`, screens signup, password-change, and email-OTP password-reset candidates through HIBP's k-anonymity API; upstream failure allows the flow to continue. |
| `FEATURE_SOCIAL_MASTODON` | No | `false` by default. Set to `true` to enable the custom Mastodon sign-in routes; set `VITE_SOCIAL_MASTODON=true` at web build time as well to show its button. |
| `MASTODON_REDIRECT_URI` | No | Explicit Mastodon OAuth callback URL. Defaults to `${BETTER_AUTH_URL}/api/auth/mastodon/callback`. |
| `CORS_ORIGIN` | Yes | Comma-separated allowed origins for CORS, Better Auth `trustedOrigins`, and browser WebSocket upgrade `Origin` validation. |
| `SEAFILE_OIDC_CLIENT_ID` | No | Client ID for the Seafile OIDC integration. When absent, the OIDC provider has no trusted clients. |
| `SEAFILE_OIDC_CLIENT_SECRET` | No | Client secret for Seafile. Min 32 characters when provided. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | No | SMTP credentials for sending verification, password reset OTP, and sign-in OTP emails. Email features degrade gracefully when absent. |
| `EMAIL_FROM` | No | Sender address. Defaults to `S/NC <noreply@s-nc.org>`. |
| `AUTH_RATE_LIMIT_PROFILE` | No | `strict` (default) or `e2e`. `e2e` raises the strict auth and scoped abuse limits to 1,000/minute and is rejected when `NODE_ENV=production`. |

## Client IP, proxies and the SSR boundary

`getClientIp()` in `apps/api/src/lib/request-helpers.ts` is the single source of the client address for every limiter and audit log:

1. It splits `X-Forwarded-For` on commas, trims each element, drops empty ones, and takes the **last** remaining value.
2. If no usable forwarded value exists, it uses a trimmed, non-empty `X-Real-IP`.
3. Otherwise it returns `null`.

The first `X-Forwarded-For` value is never used: a client can prepend arbitrary addresses to that header, and keying on the first value would let it choose its own limiter bucket. The current topology is one proxy hop — Caddy appends the address of the peer it observed — so the rightmost value is the proxy-observed client. Every Caddy `/api/*` reverse-proxy block in `deploy/Caddyfile.prod.example` and `Caddyfile.dev` overwrites **both** headers with `{remote_host}`, making the Caddy-observed peer authoritative even when the client sent either header. Rightmost parsing is still required, because a deployment using Caddy's default append behaviour depends on it.

Limiters key on `getClientIp(c) ?? "unknown"`: requests with neither header share **one bucket per limiter**, failing closed instead of receiving a fresh bucket per request. Where headerless requests come from matters:

- **Through Caddy, a headerless browser request is a misconfiguration.** Caddy always sets both headers on `/api/*`. The API origin (`APP_IP:3000` in production) must not be publicly reachable: only Caddy and explicitly authorized internal machine callers — the web SSR server, the tusd hook callbacks, and the SRS HTTP callbacks — may connect to it. A client that can reach the origin directly can supply arbitrary forwarding headers, and no amount of header parsing closes that path. There is no `TRUST_PROXY` switch: it would neither authenticate the proxy nor protect a reachable origin.
- **Direct internal calls are expected to be headerless.** In production the TanStack Start SSR server runs separately from the API and calls it at `API_INTERNAL_URL`, bypassing public Caddy. `forwardCookies()` in `apps/web/src/lib/api-server.ts` forwards only the incoming `cookie` header — never `X-Forwarded-For` or `X-Real-IP` — so `fetchApiServer()` and `fetchAuthStateServer()` requests arrive without a client address. Because `fetchApiServer()` is also a public TanStack server-function boundary, it accepts only same-origin `/api/` paths without userinfo, schemes, backslashes or traversal segments, and refuses the tusd, streaming-callback and test-control subtrees before making any request:
  - `GET /api/invites/:token` from the invite route loader. These calls share the invite lookup limiter's single `"unknown"` bucket at 30/minute: an internal budget shared by all invite-page loads, not per-visitor protection.
  - `GET /api/join/:handleOrId` from the join route loader. These calls share the join-page limiter's single `"unknown"` bucket at 60/minute: an internal budget shared by all join-page loads, not per-visitor protection.
  - `GET /api/me` from `fetchAuthStateServer()`, which is unlimited.
  - SRS posts its HTTP callbacks to the origin directly as well, so they share the SRS callback limiter's `"unknown"` bucket.

  An `"unknown"` bucket is therefore not, by itself, evidence of a proxy error; treat it as one only for traffic that should have arrived through Caddy.

If a CDN or another proxy is put in front of Caddy, revisit both Caddy's `trusted_proxies` and the trusted-hop parsing rule together — do not simply revert to the first forwarded value.

## Key Decisions

- **MFA trust boundaries are explicit** — `REQUIRE_ADMIN_MFA` enforces local TOTP enrollment for admin-only authorization. Shared `requireRole("stakeholder", "admin")` routes still admit a caller through `stakeholder`, including a dual-role `stakeholder`+`admin` caller. Creator-team permission checks retain their existing platform-admin bypass; that path is outside `requireRole`. Social OAuth (`google`, `apple`, `twitch`, `mastodon`) deliberately relies on the upstream identity provider's own MFA and does not add a per-session S/NC TOTP challenge. Requiring a fresh S/NC TOTP proof for those identities would need a separate policy and flow.

  Enabling or disabling MFA does **not** revoke other devices' sessions or their trusted-device cookies. Use **Sign out of all other devices** in Settings to revoke other sessions. Disabling MFA expires only the current browser's trust cookie through Better Auth; operator recovery removes all of the target user's sessions and MFA/trust records.

- **Better Auth over custom auth** — provides session management, email verification, TOTP MFA, OIDC provider, and JWKS out of the box. The Drizzle adapter integrates directly with the existing ORM.

- **Session-based, not token-based** — the API uses cookie-based sessions. JWTs are only issued for OIDC clients (Seafile), not for first-party API calls.

- **Roles are separate from the user table** — the `user_roles` join table allows multiple roles per user and avoids schema changes when roles are added. Only two platform roles exist: `admin` and `stakeholder`.

- **Patron status is derived, not stored** — whether a user is a patron is computed at query time by checking for an active platform-type subscription in `user_subscriptions`. The `/api/me` endpoint returns `isPatron` as a convenience boolean.

- **S/NC as identity provider** — the platform acts as an OIDC provider so that Seafile (files.s-nc.org) can use S/NC accounts for login. The Seafile client is configured as a trusted client with `skipConsent: true` and a redirect URL of `https://files.s-nc.org/oauth/callback/`. The client record is upserted into the database on every API server startup.

- **PKCE optional, and verified whenever supplied** — the OIDC provider runs with `requirePKCE: false`. The only trusted client is Seafile: a confidential `web` client with a client secret and a fixed server-side callback. With the setting off, Better Auth still stores a supplied S256 `code_challenge` at authorization and checks it against `code_verifier` at token exchange, and the client secret remains mandatory — so a client that sends a challenge gets full PKCE protection, and the login continuation in `apps/web/src/lib/url.ts` preserves `code_challenge` and `code_challenge_method`. Revisit only on one of these triggers:
  1. A public, SPA, or mobile client is introduced: require PKCE and add authorization/token integration coverage before enabling that client.
  2. Seafile's S256 support is verified in staging: prefer enabling mandatory PKCE as defense in depth.
  3. Another confidential client is added: record its PKCE capability explicitly rather than assuming Seafile's behaviour generalizes.

- **Email verification sent, globally optional, required only where it is load-bearing** — `sendOnSignUp: true` emails a verification link, while `emailAndPassword.requireEmailVerification: false` lets credential users sign in before clicking it. That property lives under `emailAndPassword` because it is the one the installed credential sign-in route reads; a `requireEmailVerification` key under `emailVerification` has no effect. The rules per flow are:

  | Flow | Verified email |
  |------|----------------|
  | Credential sign-up and sign-in | Not required; the separate verification link stays available. |
  | Sign-in OTP (`email-otp`) | Proves control of the mailbox: verifying the code marks the account `emailVerified` and signs it in. |
  | Completing a creator join (`completeJoin()` in `apps/api/src/services/join.ts`) | **Required** — the service refuses unverified users before following or recording consent. |
  | Accepting an invite (`acceptInvite()` in `apps/api/src/services/invites.ts`) | Not required beyond the 256-bit invite token; the signed-in user's email must match the invited address. |
  | Self-service export and deletion of email-keyed foreign records | **Required.** Unverified accounts operate only on user-id-keyed rows, receive `emailKeyedDataOmitted: true` on export, and leave matching mailing-list, Studio, invite, OTP, and email-matched queue rows untouched. |
  | Mastodon sign-in | Creates a separate account with a random reserved-domain placeholder recorded as **not** verified; it never links by matching that placeholder to an existing user's email. Returning sign-ins require an existing `mastodon` account link. |

  Verification stays optional because the sign-in OTP paths already prove mailbox control, the join gate covers the one place that needs it, the invite and registration UI has no mandatory-verification step (the registration form goes straight into the app), and SMTP is optional with send failures logged rather than fatal — a global mandate without a delivery and recovery flow could lock credential users out. Revisit only with a product decision that verified credential identities are required before ordinary sign-in, or before adding further privileged actions; such a change needs verification/resend UX and targeted invite tests, not a one-line global flip.

- **Password reset and capture-flow sign-in via OTP** — the `emailOTP` plugin handles the `forget-password` flow by sending a one-time reset code via email, avoiding magic-link infrastructure. Codes expire after ten minutes and only their hashes are stored in `verifications`. The same plugin also sends `sign-in` codes; with `disableSignUp: false`, verifying a sign-in OTP signs in an existing account or creates a new account. That behavior is used by anonymous email-capture surfaces such as creator join pages and the live-page "notify me" flow before they record follow/notification consent. Once an account enables MFA, those passwordless sign-in paths are refused and the UI directs the person to password plus authenticator sign-in instead.

## Gotchas

- **`requireRole` must always follow `requireAuth`** — it reads `user` and `roles` from the Hono context, which are only set by `requireAuth`. Using `requireRole` alone will throw `UnauthorizedError` instead of `ForbiddenError`.

- **`usePlural: true` adapter option is load-bearing** — Better Auth expects singular table names by default. The Drizzle schema uses plural names (`users`, `sessions`, `accounts`, `verifications`), so the adapter must be told to match. Removing this flag silently breaks all auth queries.

- **`hydrateAuthContext` converts Dates to ISO strings** — the raw Better Auth session has `Date` objects, but the shared `User` and `Session` types use ISO datetime strings. The hydration step in `auth-helpers.ts` performs this conversion. Client code that bypasses hydration will encounter type mismatches.

- **OIDC client seeding runs on every startup** — `seedOidcClients()` uses `INSERT ... ON CONFLICT DO UPDATE` so it is safe to call repeatedly. Config changes to the client secret or redirect URL are automatically picked up on the next deploy.

- **`returnTo` sanitization rejects non-relative and ambiguous paths** — `getValidReturnTo()` only accepts paths starting with a single `/`. Paths starting with `//`, containing `://`, containing a backslash (browsers treat `/` and `\` alike in some positions, so `/\evil.com` is a protocol-relative URL in disguise), or carrying an ASCII control character (URL parsers strip a leading tab or newline before reading the host, so `/\t/evil.com` becomes `//evil.com`) are treated as open-redirect attempts and fall back to `/feed`. The `returnTo` value itself is never rendered as a link; it is only ever parsed with `parseReturnToTarget` into a same-origin router navigation.

- **Guest pages never hide themselves on the client** — `/login`, `/register` and `/forgot-password` redirect signed-in visitors in `beforeLoad`, on the server, and otherwise render the form unconditionally. Nothing keys on `session.isPending`, so a session refetch (window focus) cannot unmount a half-filled form, and the server markup is never blank.

- **The root route resolves auth once per navigation** — `GET /api/me` runs in the root `beforeLoad` and reaches every child guard and loader as `context.authState`; a guard reads it with `resolveRouteAuthState(context)` rather than calling `fetchAuthStateServer()` again. `router.invalidate()` re-runs that chain, which is how a client-side sign-in refreshes the shell's auth state.

- **Creator is not a role** — there is no `"creator"` entry in the `ROLES` array. Users interact with creator functionality through creator team membership. See [creators.md](creators.md) for details.

- **A second process is a different OAuth state store** — running two API instances behind a load balancer or restarting the API invalidates any connect or Mastodon sign-in that is mid-flight, because state lives only in the process that issued it. The same applies to every rate-limit bucket: counts are per process.
