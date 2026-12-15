---
id: "2av2g2h5-sign-in-and-oauth-flows-verification-pkce-rate-limits-and-state-stores"
title: "Sign-in and OAuth flows: verification, PKCE, rate limits and state stores"
created: "2026-12-01T07:41:33Z"
updated: "2026-12-15T22:23:57Z"
workflow: "dev"
tags: ["security", "design-review"]
stage: "implementing"
parent: "s9vwnmf1-security-hardening-work-the-scan-findings-that-were-filed-and-never-worked"
kind: "feature"
domain: ["identity"]
surfaces: ["api", "code", "docs"]
---
## Intent

Settings on the sign-in and OAuth-connect flows that are looser than they need to be. Some are deliberate trade-offs recorded in `docs/auth.md` (PKCE is off because the only OIDC client is confidential), so each needs a decision, not just a patch.

Source: the April 2026 security-scan findings batch (`y32wdna7`) and the 0.4.0 known-debt list (`1jdshgnf`). Each finding below was re-checked against the code on 2026-11-30 by reading it (not by running the app); file and line references are from that check. The batch item is withdrawn with this item named as a successor and keeps its full text under `.work/closed/`.

## Findings

- `apps/api/src/auth/auth.ts:132`: `requireEmailVerification: false`; only the join flow checks verification (`apps/api/src/services/join.ts:115`).
- `apps/api/src/auth/auth.ts:156`: `requirePKCE: false`.
- Twitch and YouTube OAuth start endpoints have no rate limit; Mastodon start falls only under the general 60/min auth limiter (`apps/api/src/app.ts:101-119`).
- `apps/api/src/services/streaming-connect.ts:33`, `apps/api/src/services/mastodon-auth.ts:49`: both OAuth state stores are unbounded in size.
- `apps/api/src/lib/request-helpers.ts:4-7`, `apps/api/src/middleware/rate-limit.ts:74`: the limiter keys on the first `X-Forwarded-For` value, then `X-Real-IP`, then the literal `"unknown"`. A client that reaches the API port directly chooses its own bucket, and requests with neither header share one. There is no global limiter: uploads, chat REST and invites are unlimited.
- Related, filed separately and now a sibling: the in-memory auth rate limiter is per process.

## Acceptance

- A1. Every finding listed is re-checked against live code and explicitly resolved in `## Design`:
  - Both OAuth state stores (`apps/api/src/services/streaming-connect.ts` and `apps/api/src/services/mastodon-auth.ts`) are bounded in size (max entries + expiry pruning, rejecting/evicting safely without unbounded memory growth).
  - Twitch and YouTube OAuth start endpoints have explicit rate limits (matching Mastodon/auth protection), and any remaining unthrottled auth/abuse endpoints evaluated in `## Design` are either rate-limited or explicitly justified.
  - `requireEmailVerification`, `requirePKCE`, and `getClientIp` / `X-Forwarded-For` proxy-trust keying are each explicitly decided against live deployment topology (`docs/auth.md` / Caddy) — either hardened with tests or explicitly retained/documented with exact rationale and revisit triggers.
- A2. Every repaired finding carries unit tests that fail against the unrepaired code (state-store bounds + expiry, OAuth start rate limiting, and any `getClientIp`/auth changes), and `docs/auth.md` matches the settled decisions with zero doc-link drift.

Caller: operator, 2026-12-01 (approved unpacking the findings batches into real items).


## Design

### Outcome and constraints

Re-checking the findings against the live tree confirms the reported weaknesses, with these refinements:

1. Both OAuth state stores are genuinely unbounded; their exported cleanup functions are not scheduled or called on insertion.
2. Twitch and YouTube **streaming-connect** starts have no limiter. Mastodon start currently receives only the general 60 requests/minute `/api/auth/*` limiter.
3. Email verification should remain optional globally. The current `requireEmailVerification` property is also under the wrong Better Auth configuration section for the installed version; retaining the behavior should include making the explicit setting effective and correctly placed.
4. PKCE should remain optional for the current confidential Seafile client. The current configuration does not disable PKCE verification when a client supplies a challenge.
5. First-value `X-Forwarded-For` keying is spoofable through the current Caddy topology. Repair it with rightmost-value keying and explicit Caddy header canonicalization, while documenting that a publicly reachable API origin would still bypass header-based protection.
6. Better Auth 1.6.23 exposes two additional active outbound-email/password-reset paths that are not covered by the current strict-prefix list: `POST /api/auth/send-verification-email` and `POST /api/auth/request-password-reset`. Both currently fall through to the general 60/minute limiter and must join the strict 10/minute auth limiter.
7. Add scoped, generous limits to uploads, chat REST, and invite mutations. Do not add a global API limiter. Do not add a per-IP limiter to public invite-token lookup: its SSR caller deliberately bypasses Caddy without forwarding client IP headers, so such a limiter would aggregate visitors into one `"unknown"` bucket.
8. SSR internal calls are a normal production source of headerless requests. Documentation must distinguish them from browser requests that arrived through Caddy; an `"unknown"` bucket is not universally evidence of proxy misconfiguration.

The implementation remains process-local, consistent with the existing limiter and multipart-ownership store. Distributed rate limiting and distributed OAuth state belong to the separate multi-process work, not this feature.

No edits are permitted to `apps/api/src/services/simulcast.ts`, `apps/api/src/db/schema/consent.schema.ts`, or any join/notify source, route, test, or web file. Existing join/notify tests are run as regression evidence only.

### Decision summary

| Finding | Live evidence | Decision |
|---|---|---|
| Streaming-connect state store | `apps/api/src/services/streaming-connect.ts` uses a module-level `Map`; `cleanExpiredStates()` only runs when explicitly called | **REPAIR** with a shared bounded store, ten-minute TTL, 10,000-entry cap, insertion pruning, oldest-first eviction, consumption on callback, clock injection, and `clear()` |
| Mastodon state store | `apps/api/src/services/mastodon-auth.ts` has the same unbounded pattern | **REPAIR** with the same helper and semantics |
| Twitch/YouTube start limits | `streaming-connect.routes.ts` has authentication, validation, and permission checks but no limiter; `app.ts` only limits `/api/auth/*` and SRS callbacks | **REPAIR** with a shared 10/minute streaming-connect start limiter; also add 60/minute callback protection |
| Mastodon start protection | It receives only the general 60/minute auth limiter | **REPAIR** with an additional 10/minute start limiter before validation or instance registration; the existing general limiter remains |
| Verification-resend and password-reset email paths | Installed Better Auth 1.6.23 activates `POST /api/auth/send-verification-email` and `POST /api/auth/request-password-reset`; neither matches the current strict-prefix list in `app.ts` | **REPAIR** by adding both paths to the existing strict 10/minute auth limiter, with top-level app tests proving that they do not fall through to the general 60/minute limiter |
| Email verification | `sendOnSignUp: true`; OTP sign-in creates accounts; join separately refuses unverified users; registration and invite UI have no mandatory verification interstitial | **EXPLICITLY RETAIN `false`**, but move it to Better Auth’s effective `emailAndPassword.requireEmailVerification` setting and document the targeted verification rules |
| OIDC PKCE | The only configured trusted client is Seafile, `type: "web"`, with a client secret and fixed server-side callback | **EXPLICITLY RETAIN `requirePKCE: false`**; supplied S256 challenges remain supported and verified |
| Client-IP derivation | `request-helpers.ts` selects the first XFF element, then X-Real-IP; the limiter falls back to `"unknown"` | **REPAIR** to the rightmost non-empty XFF element, trim X-Real-IP as fallback, and retain one fail-closed `"unknown"` bucket per limiter |
| SSR internal-call topology | `fetchApiServer` calls `API_INTERNAL_URL` directly and forwards only cookies; invite and join SSR loaders therefore make headerless internal API calls | **ACCOMMODATE EXPLICITLY**: no new invite-lookup limiter, accurate documentation of the existing join lookup bucket, and no claim that every production `"unknown"` request is misconfigured |
| Global/upload/chat/invite limits | No global limiter; these route groups have no limiter | **REPAIR WITH SCOPED LIMITS** for uploads, chat, and invite mutations; explicitly reject a global limiter and explicitly justify the invite-lookup exemption |

### 1. Shared bounded OAuth state store

Add `apps/api/src/lib/oauth-state-store.ts`.

```ts
export interface OAuthStateStoreOptions {
  readonly ttlMs?: number;
  readonly maxEntries?: number;
  readonly now?: () => number;
}

export type OAuthStateConsumeResult<T> =
  | { readonly status: "valid"; readonly value: T }
  | { readonly status: "invalid" }
  | { readonly status: "expired" };

export interface OAuthStateStore<T> {
  set(state: string, value: T): void;
  consume(state: string): OAuthStateConsumeResult<T>;
  prune(): void;
  clear(): void;
}

export const OAUTH_STATE_TTL_MS = 600_000;
export const OAUTH_STATE_MAX_ENTRIES = 10_000;

export const createOAuthStateStore = <T>(
  options?: OAuthStateStoreOptions,
): OAuthStateStore<T>;
```

The contract is:

- `set()` calculates `expiresAt = now() + ttlMs`; the default clock is `() => Date.now()`, read lazily so Vitest fake timers work.
- Before every insertion, delete the same key if present. Then prune the expired **insertion-oldest prefix**: iterate from the oldest entry, delete entries for which `now() >= expiresAt`, and stop at the first unexpired entry.
  - With the fixed TTL, deletion before reinsertion, and a monotonic clock, expiry order follows insertion order. Early termination is therefore exact and avoids a full-map scan on every insertion.
  - `prune()` retains a full scan so explicit cleanup also behaves sensibly with a non-monotonic injected test clock.
  - `consume()` always checks the selected entry’s own expiry, so an expired entry cannot become valid merely because insertion pruning stopped earlier.
- If the store is still at capacity, evict insertion-oldest entries until the new entry fits. JavaScript `Map` iteration supplies the required order.
- Eviction is preferred over rejecting new starts: rejecting protects existing flows but lets an attacker who fills the store deny every new sign-in. Oldest-first eviction matches `multipart-upload-ownership.ts` and keeps the newest user action usable.
- `consume()` returns `invalid` for an unknown or evicted token, deletes and returns `expired` for an expired token, and deletes before returning `valid`. A valid token therefore cannot be replayed, regardless of whether the subsequent provider exchange succeeds.
- `prune()` removes all currently expired entries. No interval or timer is introduced.
- `clear()` removes all entries and supports deterministic module-singleton test isolation.
- A repeated token receives a new insertion position and expiry. Random 256-bit token collisions remain negligible.
- Eviction, restart, or another process receiving the callback produces the same non-leaking invalid-state result as an unknown token.

Update both services to use separate `OAuthStateStore` instances:

- `streaming-connect.ts` stores the existing `{ userId, creatorId, platform }` value.
  - `invalid` maps to `TWITCH_INVALID_STATE` or `YOUTUBE_INVALID_STATE`.
  - `expired` maps to the corresponding `*_STATE_EXPIRED`.
  - A valid entry whose platform differs is already consumed and returns the existing `*_WRONG_PLATFORM`.
  - Preserve state consumption before all provider token/profile/key requests and existing callback redirect behavior.
  - Export `clearStreamingConnectStates(): void`; retain `cleanExpiredStates()` as a `prune()` delegate.
- `mastodon-auth.ts` stores `{ instanceDomain }`.
  - Map `invalid` and `expired` to the existing `MASTODON_INVALID_STATE` and `MASTODON_STATE_EXPIRED`.
  - Preserve consumption before app lookup, token exchange, profile access, user creation, or session creation.
  - Export `clearMastodonAuthStates(): void`; retain `cleanExpiredStates()` as a `prune()` delegate.

Both exported `clear*States()` service functions carry the behavioral JSDoc required by `platform-lint`. The documentation states that clearing is test/process isolation, not a scheduled production cleanup mechanism.

The cap applies separately to each process and each store. `docs/auth.md` must state that an evicted flow must be restarted and that process restart or multi-instance routing can invalidate an in-flight flow.

### 2. Scoped rate limits and e2e behavior

Keep the new streaming-connect, upload, chat, and invite limiter construction in the owning route modules rather than adding another global middleware chain in `app.ts`. The existing Better Auth strict/general selector remains in `app.ts`.

In `apps/api/src/middleware/rate-limit.ts`, add:

```ts
export const OAUTH_START_RATE_LIMIT_MAX = 10;
export const OAUTH_CALLBACK_RATE_LIMIT_MAX = 60;
export const UPLOAD_RATE_LIMIT_MAX = 300;
export const CHAT_REST_RATE_LIMIT_MAX = 120;
export const INVITE_MUTATION_RATE_LIMIT_MAX = 10;

export const getScopedRateLimitMax = (
  cfg: Pick<Config, "AUTH_RATE_LIMIT_PROFILE">,
  max: number,
): number;
```

`getScopedRateLimitMax()` returns the supplied cap under `strict` and the existing `E2E_AUTH_RATE_LIMIT_MAX` (`1_000`) under `e2e`. Reusing the existing profile avoids another environment variable and preserves both supported execution modes:

- PM2 development/e2e explicitly sets `AUTH_RATE_LIMIT_PROFILE=e2e`.
- CI Playwright sets it on the API web server.
- Default development and production remain strict.
- `TEST_CONTROL_PROFILE` and SRS callback limit selection remain unchanged.
- The existing general Better Auth and join-page limiters are not implicitly relaxed by this new helper.

Add a production guard in `apps/api/src/config.ts`: `NODE_ENV=production` together with `AUTH_RATE_LIMIT_PROFILE=e2e` is a configuration error. Non-production e2e remains valid. This makes “production remains strict” enforced behavior rather than only a deployment convention.

#### Strict Better Auth email and password-reset paths

In the existing `/api/auth/*` selector in `apps/api/src/app.ts`, add both of these prefixes to `authStrictLimiter`:

```ts
path.startsWith("/api/auth/send-verification-email") ||
path.startsWith("/api/auth/request-password-reset") ||
```

They must take the strict branch before `authGeneralLimiter` can handle them. This is not merely a documentation change:

- `send-verification-email` is active because `auth.ts` configures `sendVerificationEmail`; it can trigger outbound SMTP work.
- `request-password-reset` is an active Better Auth 1.6.23 password-reset route and belongs to the same abuse class as the already-strict `forget-password` and `reset-password` paths.
- Both therefore receive the existing profile-aware strict cap: 10/minute normally and 1,000/minute only under the explicitly permitted non-production e2e profile.
- They share the existing strict-auth bucket with the other strict endpoints; no new independent per-endpoint bucket is introduced.

Apply these fixed-window, per-client-IP limits:

| Surface | Default limit | Placement and rationale |
|---|---:|---|
| `POST /api/streaming/connect/twitch/start` and `/youtube/start` | 10/minute, shared bucket | In `streaming-connect.routes.ts`, before `requireAuth`, validation, permission queries, or state allocation |
| `GET /api/streaming/connect/twitch/callback` and `/youtube/callback` | 60/minute, shared bucket | Before query validation or service calls; invalid-state callbacks must not provide unlimited work |
| `POST /api/auth/mastodon/start` | 10/minute | In `mastodon-auth.routes.ts`, before hostname validation, database lookup, app registration, outbound fetch, or state allocation; the existing general auth limiter still applies |
| `POST /api/auth/send-verification-email` and `POST /api/auth/request-password-reset` | Existing strict auth 10/minute bucket | Add both prefixes to the strict branch in `app.ts`; these are active email/password-reset paths, not general 60/minute traffic |
| `/api/uploads/*` | 300/minute | Router-wide, before authentication; generous enough for multipart signing while bounding authenticated S3/storage operations |
| `/api/chat/*` | 120/minute | Router-wide; this limits REST reads/moderation calls and WebSocket upgrade attempts, not individual WebSocket messages |
| `POST /api/invites` and `POST /api/invites/:token/accept` | 10/minute, shared mutation bucket | Before authentication and invite creation, email sending, or role/membership changes |
| `GET /api/invites/:token` | **No new application limiter** | Avoid aggregating all headerless SSR invite-page loads into one `"unknown"` bucket; the 256-bit token remains the capability, and the route retains its existing token hashing, lookup, and non-enumerating response behavior |

Every refusal retains the existing `429` envelope with `error.code = "RATE_LIMIT_EXCEEDED"` and a `Retry-After` header. Add a shared `ERROR_429` in `apps/api/src/lib/openapi-errors.ts` and declare it on operations receiving new limiters. Do not add `ERROR_429` to public invite-token lookup, because that operation receives no new limiter.

The invite-lookup exemption is deliberate rather than an unexamined hole:

- Browser invite mutations remain strictly limited.
- The public lookup performs capability validation, not an email send or membership mutation.
- Guessing a 256-bit token is not made practical by removing a per-IP counter.
- A 60/minute limiter keyed by `getClientIp(c) ?? "unknown"` would not provide meaningful per-visitor protection for SSR anyway: all direct SSR calls would share one bucket and could deny unrelated invite pages.
- Connection-level volumetric defense remains with Caddy/firewall infrastructure. If lookup-specific abuse later justifies an application limiter, that change must first define an SSR-aware client identity or a separate internal-call policy rather than reintroducing the shared `"unknown"` bottleneck.

#### Remaining auth and abuse surfaces

- After the two additions above, Better Auth’s strict prefixes include password sign-in, social sign-in, sign-up, email OTP, password reset and reset-request, verification and verification-resend, account changes, deletion, and two-factor paths at 10/minute. Other Better Auth endpoints, including social callbacks and OIDC authorization/token/JWKS routes, retain the general 60/minute limiter.
- Mastodon callback remains under the general 60/minute auth limiter; its state is single-use.
- Existing join-page GET, SSE, studio inquiry, press PDF, and SRS callback limiters are unchanged.
- The existing `GET /api/join/:handleOrId` limiter remains 60/minute. Headerless SSR calls to it share that limiter’s `"unknown"` bucket; this is an existing internal-topology characteristic, not a per-visitor limit. This feature does not edit the join route. Documentation must not describe that bucket as per-client enforcement or as inherently erroneous.
- Join completion and notify subscription/unsubscription remain untouched as required. They are authenticated product writes rather than OAuth initiation, outbound email, or S3-signing surfaces; this design does not claim that they are ideal candidates for permanent exemption. Any future limit for them belongs in a separately scoped change.
- WebSocket message-rate limiting is not represented as solved by the chat HTTP limiter.

Do **not** add a global `/api/*` limiter. A single global budget would mix unrelated browser, upload, SSE, WebSocket-upgrade, SSR-internal, and machine-callback traffic, create avoidable NAT/e2e coupling, and still not provide volumetric DDoS protection. The reverse proxy/firewall owns connection-level DDoS defense; these route limits own application-side abuse. The separate per-process-limiter item owns distributed enforcement.

### 3. Email verification: retain optional global verification

Keep the product behavior `requireEmailVerification: false`, but correct its home in `apps/api/src/auth/auth.ts`:

```ts
emailAndPassword: {
  enabled: true,
  requireEmailVerification: false,
},
```

Remove the ineffective `requireEmailVerification` property from `emailVerification`; leave `sendOnSignUp: true`, `autoSignInAfterVerification: true`, and verification-email sending unchanged.

This decision is based on the complete flows, not merely on optional SMTP:

- The installed Better Auth 1.6.23 credential sign-in route reads `emailAndPassword.requireEmailVerification`; it does not read the currently misplaced `emailVerification.requireEmailVerification`.
- The installed email-OTP sign-in route verifies the OTP before creating a session and writes `emailVerified: true` for new or previously unverified users. Thus join and notify OTP sign-in already prove control of the mailbox and must not be blocked by a second global credential-sign-in rule.
- `completeJoin()` independently refuses `!user.emailVerified` before following or recording consent. That targeted gate remains unchanged.
- `acceptInvite()` requires an authenticated user whose email exactly matches the invited email, in addition to possession of the 256-bit invite token. The current invite/login UI has no mandatory verify-email interstitial; enabling the global gate would change that journey without designing its recovery UX.
- `register-form.tsx` navigates directly into the application after sign-up. Optional verification is therefore also the current general onboarding contract.
- SMTP remains optional and verification-send failures are logged rather than made fatal. Making verification globally mandatory without a delivery/verification recovery flow could lock out credential users.
- The e2e demo users are seeded with `emailVerified: true`, so e2e compatibility is **not** the reason for retention. OTP semantics and the absence of a mandatory-verification UX are the deciding evidence.

`docs/auth.md` must distinguish these cases explicitly: credential users may sign in before clicking the separate verification link; successful sign-in OTP verifies mailbox control; join has a targeted verified-email requirement; Mastodon’s placeholder/external identity is not represented as verified email.

Revisit only with a product decision requiring verified credential identities before ordinary sign-in, or before adding further privileged actions. Such a change needs verification/resend UX and targeted invite tests, not a one-line global flip.

### 4. PKCE: retain optional PKCE for the confidential Seafile client

Retain `requirePKCE: false` in `apps/api/src/auth/auth.ts`.

Live evidence:

- `trustedClients` contains only Seafile when configured.
- Seafile is declared as `type: "web"`, has a configured client secret, uses `https://files.s-nc.org/oauth/callback/`, and is seeded with the same type/secret/redirect by `seed-oidc-clients.ts`.
- No public, SPA, mobile, Seafile-independent, or Nextcloud client is configured.
- `apps/web/src/lib/url.ts` already preserves `code_challenge` and `code_challenge_method` through login and has unit coverage for that behavior.
- In the installed Better Auth provider, `requirePKCE: true` rejects authorization requests without a challenge. With `false`, a supplied S256 challenge is still stored and checked at token exchange; confidential-client secret verification remains mandatory. Therefore the retained setting does not disable PKCE for clients that choose to use it.

Do not enable global mandatory PKCE without first demonstrating that the deployed Seafile version sends a supported S256 challenge. That compatibility check is external OAuth behavior, not something the repository’s unit suite can prove.

Document the retained choice and these revisit triggers in `docs/auth.md`:

1. A public/SPA/mobile client is introduced: require PKCE and add authorization/token integration coverage before enabling that client.
2. Seafile’s S256 support is verified in staging: prefer enabling mandatory PKCE as defense in depth.
3. Another confidential client is added: record its PKCE capability explicitly rather than assuming Seafile’s behavior generalizes.

### 5. Proxy-aware client keying and the SSR boundary

Rewrite `getClientIp` in `apps/api/src/lib/request-helpers.ts` without changing its return type:

1. Split `X-Forwarded-For` on commas, trim each element, discard empty elements, and select the **last** remaining element.
2. If no non-empty forwarded value exists, use trimmed non-empty `X-Real-IP`.
3. Otherwise return `null`.

Do not select the first value and do not prefer X-Real-IP when XFF is present. The current one-hop Caddy proxy appends the address of the peer it observed; rightmost selection prevents an internet client from choosing its limiter bucket by prepending arbitrary XFF values.

Canonicalize both headers in every API `reverse_proxy` block in `deploy/Caddyfile.prod.example` and both API blocks in `Caddyfile.dev`:

```caddy
reverse_proxy APP_IP:3000 {
    header_up X-Forwarded-For {remote_host}
    header_up X-Real-IP {remote_host}
}
```

Development uses `localhost:3000`. Overwriting both headers makes the direct Caddy-observed peer authoritative even if the client supplied either header. Rightmost parsing remains necessary for deployments still using Caddy’s normal append behavior.

All existing `getClientIp` consumers—rate limiting, auth/role failure logs, admin/creator audit events, and callback-refusal logs—inherit the same interpretation.

The limiter’s `getClientIp(c) ?? "unknown"` behavior is deliberately retained:

- Requests with neither header share one bucket **per limiter instance**, failing closed rather than receiving a fresh per-request bucket that would disable limiting.
- Direct `app.request()` unit tests and local calls remain deterministic.
- Browser traffic arriving through production Caddy should always supply XFF. A headerless request on that path indicates proxy/header misconfiguration.
- Headerless requests are also expected on the direct internal SSR path and are not, by themselves, evidence of misconfiguration.

The exact SSR boundary is:

- In production, TanStack Start SSR runs separately from the API and uses `API_INTERNAL_URL` to call the API origin directly, bypassing public Caddy.
- `forwardCookies()` in `apps/web/src/lib/api-server.ts` forwards only the incoming `cookie` header. It does not forward `X-Forwarded-For` or `X-Real-IP`.
- Consequently, `GET /api/invites/:token` from the invite route loader and `GET /api/join/:handleOrId` from the join route loader arrive without client-IP headers. `fetchAuthStateServer()` has the same direct-internal/cookie-only behavior for `/api/me`.
- This delivery does not add forwarded client-IP headers or edit those web routes. It avoids creating a new invite-lookup `"unknown"` bucket by limiting invite mutations only.
- The existing join-page limiter continues to aggregate headerless SSR calls into its `"unknown"` bucket at 60/minute. That behavior must be documented accurately. Revisit it only with observed capacity/availability needs or an explicitly designed internal client-IP forwarding policy; do not represent the existing limiter as per-visitor SSR protection.

No `TRUST_PROXY` boolean is added. It would not authenticate a proxy or protect a directly reachable origin and would introduce another deployment setting without solving those problems. The deployment documentation must instead state that `APP_IP:3000` must not be publicly reachable: only Caddy and explicitly authorized internal machine callers, including SSR, may reach it. A client that can connect directly to the API can still supply arbitrary forwarding headers; header parsing alone cannot close that path.

If a CDN or additional proxy is introduced, revisit both Caddy `trusted_proxies` and the trusted-hop parsing rule. Do not simply revert to the first XFF value.

### 6. Documentation and file boundaries

Update current-state documentation in the same delivery:

- `docs/auth.md`
  - Correct email-verification semantics and the targeted join/invite behavior.
  - Explain optional-but-verified S256 PKCE and its revisit triggers.
  - Add the state TTL, cap, prefix pruning, full explicit pruning, eviction, single-use, restart, and process-local rules.
  - Add the complete limiter table, including the two newly strict Better Auth paths, the shared buckets, the invite-lookup exemption, e2e profile behavior, production rejection of the e2e profile, and the no-global-limiter rationale.
  - Document rightmost XFF, X-Real-IP fallback, shared `"unknown"` behavior, Caddy canonicalization, and the private-origin requirement.
  - Describe the SSR internal-call boundary exactly: browser traffic via Caddy carries forwarding headers; direct `fetchApiServer`/`fetchAuthStateServer` calls forward cookies but not client-IP headers.
  - State that headerless SSR invite lookups receive no new limiter, while headerless SSR join lookups share the existing join limiter’s `"unknown"` bucket. Do not claim that every production `"unknown"` request indicates a proxy error.
- `apps/e2e/README.md`: state that `AUTH_RATE_LIMIT_PROFILE=e2e` relaxes the scoped API abuse limiters as well as strict auth endpoints, including the two newly strict email/password-reset paths.
- `deploy/Caddyfile.prod.example` and `Caddyfile.dev`: add the header directives and an origin-exposure warning that still permits explicitly authorized internal SSR/machine access.
- `docs/logging.md`: add a short clarification that `getClientIp` uses the Caddy-observed/rightmost address when headers exist and returns `null` for headerless internal calls, so its audit examples do not imply first-XFF semantics or a guaranteed client identity for SSR.

No new environment variable or `.env` change is needed. No standing document may cite a work-item identifier or path.

### 7. Unit test plan

Tests marked **red before repair** have an assertion that fails against the current implementation, rather than merely adding coverage to existing behavior. All tests required for A2’s unit gate live under paths executed by `bun run --filter @snc/api test:unit`; integration-only tests are supplementary and are never the sole proof of a repair.

#### OAuth state helper and service wiring

Add `apps/api/tests/lib/oauth-state-store.test.ts`:

- **Red before repair:** with `maxEntries: 2`, inserting a third entry makes the oldest invalid while the second and third remain consumable.
- **Red before repair:** expired entries are pruned on insertion before any live entry is evicted.
- **Red before repair:** an entry is expired at exactly `now === expiresAt`; consuming it deletes it, and moving the injected clock backward cannot resurrect it.
- **Red before repair:** `clear()` invalidates every outstanding token.
- Insertion pruning stops at the first live entry under a monotonic injected clock, while explicit `prune()` removes expired entries throughout the map.
- A fixed TTL is not extended by failed lookups or other activity; valid tokens remain single-use.

Extend `apps/api/tests/services/streaming-connect.test.ts`:

- **Red before repair:** start one Twitch flow, then fill the shared default store to `OAUTH_STATE_MAX_ENTRIES` with newer starts and add one more. The oldest Twitch callback returns `TWITCH_INVALID_STATE` without calling `fetch`; the current unrepaired store instead reaches token exchange. A newest YouTube state still reaches its provider exchange, proving that capacity handling did not reject all flows.
- **Red before repair:** `clearStreamingConnectStates()` makes previously valid Twitch and YouTube states invalid without provider calls.
- Retain existing expiry, wrong-platform, replay, cleanup, and callback-success coverage.

Extend `apps/api/tests/services/mastodon-auth.test.ts`:

- **Red before repair:** fill the default store beyond its cap with cached-app starts; the oldest state returns `MASTODON_INVALID_STATE` before app lookup/token exchange rather than the unrepaired code’s provider-error path.
- **Red before repair:** `clearMastodonAuthStates()` invalidates a live token without another database or network call.
- Replace the currently mislabeled “expired state” test, which actually supplies an unknown token, with a fake-timer test that creates a real token, advances beyond ten minutes, and expects `MASTODON_STATE_EXPIRED`.

#### Rate limiting and client-IP parsing

Extend `apps/api/tests/middleware/rate-limit.test.ts`:

- Replace the existing “uses first IP from x-forwarded-for chain” test rather than leaving it alongside contradictory behavior.
- **Red before repair:** with `max: 1`, requests for `"attacker-a, 203.0.113.10"` and `"attacker-b, 203.0.113.10"` share a bucket and the second receives 429. The current first-value implementation incorrectly permits it.
- Distinct rightmost addresses retain independent buckets.
- Empty XFF elements are ignored; X-Real-IP is used only when no usable XFF value exists.
- Two headerless requests under `max: 1` share the fail-closed `"unknown"` bucket.
- **Red before repair:** each scoped cap resolves to its documented strict value and to `1_000` under the e2e profile. This includes the invite mutation cap; there is no invite-lookup cap to resolve.

Add focused `apps/api/tests/lib/request-helpers.test.ts` coverage for direct `getClientIp()` callers, including audit logging:

- **Red before repair:** a chain with attacker-controlled earlier values returns the trimmed rightmost non-empty value.
- **Red before repair:** whitespace-only XFF falls back to trimmed non-empty X-Real-IP.
- **Red before repair:** whitespace-only values in both headers return `null`.
- A usable XFF value takes precedence over X-Real-IP.

Add `apps/api/tests/app-auth-rate-limit.test.ts` against the real top-level `/api/auth/*` middleware selector, with the Better Auth handler mocked to return a benign response without database, SMTP, or provider side effects:

- **Red before repair:** for `POST /api/auth/send-verification-email`, ten same-client requests reach the mocked handler and the eleventh returns 429 with `Retry-After`; the handler has exactly ten calls.
- **Red before repair:** repeat the same behavioral assertion for `POST /api/auth/request-password-reset`.
- A general-limit control endpoint still allows an eleventh same-client request without a strict-limit 429, proving that the preceding assertions specifically detect fall-through to the 60/minute general branch rather than a broken test harness.
- Use distinct client IPs per case so the app-level singleton buckets cannot contaminate one another.

Route-level behavioral tests must exercise the real limiter and error handler:

- `streaming-connect.routes.test.ts`:
  - **Red before repair:** mix Twitch and YouTube starts in one window—five of each are allowed, and the eleventh start on either route returns 429 with `Retry-After`; the mocked start service has only ten calls. This fails if separate per-platform limiters are accidentally introduced.
  - **Red before repair:** mix both callbacks within one 60-request bucket and make the sixty-first callback return 429.
  - **Red before repair:** after exhausting the start bucket, an unauthenticated request receives 429 rather than 401, proving limiter placement before `requireAuth`.
- `mastodon-auth.routes.test.ts`: **red before repair**, the eleventh start returns 429 and `startMastodonAuth` has ten calls.
- `upload.routes.test.ts`:
  - **Red before repair:** request 301 to a valid presign operation returns 429 and storage is not called for the refused request.
  - **Red before repair:** after bucket exhaustion, an unauthenticated request returns 429 rather than 401.
- `chat.routes.test.ts`: **red before repair**, request 121 to a public REST read returns 429 and the service is not called for the refused request.
- `invite.routes.test.ts`:
  - **Red before repair:** mix create and accept within one window—five of each are allowed, and the eleventh mutation on either route returns 429 without its service call. This proves the shared mutation bucket.
  - **Red before repair:** after exhausting the mutation bucket, an unauthenticated create or accept request returns 429 rather than 401.
  - SSR regression guard: more than 60 headerless public token lookups are not rejected by a new `"unknown"`-bucket limiter and continue to invoke the mocked validation service. This protects the deliberate lookup exemption; it need not be red before repair.
- Existing authentication, authorization, validation, and success tests remain unchanged and prove that limiter placement does not alter responses below the cap.

In `apps/api/tests/config.test.ts`:

- **Red before repair:** production plus `AUTH_RATE_LIMIT_PROFILE=e2e` throws a configuration error naming that variable.
- Existing non-production e2e acceptance remains green; the PM2 and CI configurations therefore need no relaxation or bypass.

#### Proxy/Caddy configuration

Add `scripts/tests/caddy-proxy-headers.test.ts` under the repository’s Bun script-test suite:

- **Red before repair:** every production `/api/*` reverse-proxy block and both development API blocks must set XFF and X-Real-IP from `{remote_host}`.
- **Red before repair:** the production example carries the requirement that the API origin is not publicly exposed, while allowing the explicit internal SSR/machine boundary.
- If a Caddy binary is available in development, additionally format/validate the edited files; the static test remains the deterministic CI gate.
- Validation uses Caddy’s exit status and does not treat the known Caddy 2.6.2 stderr warning `Unnecessary header_up X-Forwarded-For` as an error. The explicit XFF directive remains for canonicalization, and X-Real-IP remains necessary because Caddy does not otherwise overwrite it.

#### Auth decisions

Add mandatory hermetic unit coverage under `apps/api/tests/auth/`, following the mocked Better Auth options-capture pattern already used by `signup-audit-log.test.ts`.

Add `apps/api/tests/auth/auth-config.test.ts`:

- **Red before repair:** captured Better Auth options contain `emailAndPassword.requireEmailVerification === false`.
- **Red before repair:** `emailVerification` has no own `requireEmailVerification` property.
- `sendOnSignUp: true`, `autoSignInAfterVerification: true`, and verification-email sending remain configured.
- These assertions run in `test:unit`; they must not exist only in `tests/integration/auth-email-otp.test.ts`, which `apps/api/vitest.config.ts` excludes from that command.

Add `apps/api/tests/auth/oidc-provider-config.test.ts`:

- `requirePKCE` remains `false`.
- Configured Seafile remains a `web` client with its secret, exact callback, and `skipConsent`.
- No Seafile configuration produces no trusted client.
- These are regression guards for retained behavior and need not be red before repair.

Also update `apps/api/tests/integration/auth-email-otp.test.ts` so the integration suite remains accurate after the property move:

- Assert `emailAndPassword.requireEmailVerification === false` and the absence of `emailVerification.requireEmailVerification`.
- Retain the assertions that OTP sign-up is enabled and sign-in OTP copy is sent.
- This integration assertion supplements, but does not replace, the unconditional unit coverage above.

Existing `apps/web/tests/unit/lib/url.test.ts` continues to prove that optional PKCE parameters survive login. Existing join tests continue to prove that unverified users cannot complete join and that no follow/consent write occurs. These are regression guards for retained decisions and need not be red before repair.

### 8. Verification and acceptance mapping

Implementation can remain one cohesive feature with no child items. The safe order is: shared state store and service tests; limiter/profile and route tests, including the two top-level Better Auth paths; IP/Caddy changes; auth-configuration correction; documentation; then full verification.

For **A1**, review the decision summary and the final code against every original finding. No finding may be left as an undocumented “deferred” decision. In particular:

- Retained email/PKCE settings must have the rationale and revisit triggers above.
- Both active Better Auth 1.6.23 verification-resend/password-reset paths must be in the strict branch, not merely described as covered.
- Scoped/no-global limiter decisions must be explicit.
- Public invite lookup must carry its SSR-aware exemption rationale rather than silently remaining unlimited.
- Proxy documentation must distinguish Caddy browser traffic from direct internal SSR calls and must accurately describe the existing join `"unknown"` bucket.

For **A2**, run:

- `bun run --filter @snc/api test:unit`
  - This command must execute and pass the new `apps/api/tests/auth/auth-config.test.ts` and `oidc-provider-config.test.ts`.
  - As a red-before-repair check, moving `requireEmailVerification` back under `emailVerification` must make the unit command fail even when integration tests are unavailable.
  - The app-level strict-auth tests must fail against the current selector for both newly added paths.
- `bun run test:scripts`
- `bun run test:unit`
- `bun run typecheck`
- `bash scripts/check-api-integration.sh` when its real services are available; preserve its exit-125 unavailable semantics otherwise
- `bun run --filter @snc/e2e test` against the explicit e2e-profile stack to prove normal browser/setup traffic is not throttled
- `python3 scripts/check-doc-links.py`
- the repository `platform-lint` command

External Twitch, YouTube, Mastodon, and Seafile exchanges are not required for the machine-verifiable close: no provider protocol is changed. Mandatory PKCE or mandatory email verification would require separate external/product qualification before adoption.
