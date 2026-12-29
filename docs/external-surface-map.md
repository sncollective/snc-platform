# External Routing and Attack-Surface Map

## Purpose and pre-release pairing

This document is the standing inventory of S/NC's configured Internet-facing routes, caller trust
boundaries, authorization guards, application rate limits, launch/feature gates, and private control
planes. Pair it with [System Architecture and Privacy Data Flows](architecture.md) before every
release: the architecture document explains service and data-flow trust boundaries, while this map
provides the exhaustive edge and API-route inspection surface.

The source of truth for this map is the repository configuration: `deploy/Caddyfile.prod.example`,
`apps/api/src/app.ts`, `apps/api/src/middleware/rate-limit.ts`, and every router mounted from
`apps/api/src/routes/`. It describes configured routing and authorization contracts, **not proof of
the live production firewall or Caddy state**. Verify deployed DNS, listeners, proxy configuration,
and VLAN/firewall rules separately with
[Host Hardening and Log Shipping](ops/host-hardening-and-log-shipping.md).

## External edge routing

```mermaid
flowchart LR
    Internet["Internet callers"]
    Org["s-nc.org<br/>Caddy HTTPS"]
    TV["s-nc.tv<br/>Caddy HTTPS"]
    StorageEdge["storage.s-nc.org<br/>Caddy HTTPS"]
    ImageEdge["Configured IMGPROXY_URL<br/>public derivative site"]
    RTMP["SRS RTMP ingest<br/>TCP 1935"]

    Web["@snc/web SSR<br/>APP_IP:3001"]
    API["@snc/api<br/>APP_IP:3000"]
    TUSD["tusd<br/>TUSD_IP:8070"]
    Garage["Garage S3<br/>GARAGE_IP:3900"]
    HLS["SRS HTTP / HLS<br/>SRS_IP:8080"]
    Imgproxy["imgproxy private origin<br/>bucket-allowlisted derivatives"]
    SRS["SRS<br/>RTMP ingest + stream callbacks"]

    HookBlock["404 at both app sites<br/>/api/tusd/*"]
    MinimalBlock["Optional 404 at both app sites<br/>/api/uploads/* and /api/chat/*<br/>plus /uploads and /uploads/*"]
    StorageBlock["405<br/>methods other than GET, HEAD, OPTIONS"]

    Internet -->|"HTTPS"| Org
    Internet -->|"HTTPS"| TV
    Internet -->|"HTTPS / signed object GET"| StorageEdge
    Internet -->|"HTTPS / signed derivative GET"| ImageEdge
    Internet -->|"RTMP publish"| RTMP

    Org -->|"fallback HTML and assets"| Web
    TV -->|"fallback HTML and assets"| Web
    Org -->|"/api/*"| API
    TV -->|"/api/*"| API
    Org -->|"/health and /health/ready"| API
    TV -->|"/health and /health/ready"| API
    Org -->|"/uploads/*"| TUSD
    TV -->|"/uploads/*"| TUSD
    TV -->|"/live/*.m3u8 and /live/*.ts"| HLS
    Org --> HookBlock
    TV --> HookBlock
    Org -. "minimal launch only" .-> MinimalBlock
    TV -. "minimal launch only" .-> MinimalBlock

    StorageEdge -->|"GET and HEAD only"| Garage
    StorageEdge --> StorageBlock
    ImageEdge --> Imgproxy
    Imgproxy -->|"s3://configured-bucket/ only"| Garage
    RTMP --> SRS

    TUSD -. "private /api/tusd/hooks callback" .-> API
    SRS -. "private secret-authenticated callbacks" .-> API

    subgraph Private["Private VLAN-only planes — no direct Internet route"]
        PG["PostgreSQL :5432"]
        GarageAdmin["Garage Admin :3903"]
        SRSAPI["SRS Raw API :1985"]
        Harbor["Liquidsoap Harbor :8888"]
        Clam["clamd :3310"]
        Photo["Photo Worker LAN bridge"]
        Logs["Grafana and Loki log plane"]
    end
```

The three Caddy site blocks are the only HTTP site blocks in
`deploy/Caddyfile.prod.example`. The imgproxy public hostname and its TLS termination are configured
outside that file through `IMGPROXY_URL` and the deployment's imgproxy edge; production requires
signed imgproxy URLs and `IMGPROXY_ALLOWED_SOURCES=s3://<bucket>/`. SRS RTMP is a separate TCP edge,
not a Caddy route. HLS, Garage, tusd, API, web SSR, and the imgproxy upstream remain private origins
behind their respective public edges.

## Public edge routing table

Verified against `deploy/Caddyfile.prod.example`.

| Site / scope | Matcher or directive | Action and upstream | Limits and policy |
|---|---|---|---|
| Global Caddy options | `default_sni s-nc.org` | Sets the default TLS SNI name. | Every site enables TLS 1.2 and 1.3. |
| `s-nc.org` and `s-nc.tv` | Site-level `request_body` | Applies before the path handlers below. | `max_size 10MB`; `/uploads/*` installs its own `20GB` cap for tus chunks. |
| `s-nc.org` and `s-nc.tv` | `handle /api/tusd/*` | Returns **404** without proxying. | Always on; tusd reaches `/api/tusd/hooks` directly over the private network. |
| `s-nc.org` and `s-nc.tv` | `handle /api/*` | `reverse_proxy APP_IP:3000`. | Overwrites `X-Forwarded-For` and `X-Real-IP` with Caddy's observed `{remote_host}`. |
| `s-nc.org` and `s-nc.tv` | `handle /health` | `reverse_proxy APP_IP:3000`. | Exact health matcher; it does not also forward `/health/pdf`, which falls through to web SSR in this example. |
| `s-nc.org` and `s-nc.tv` | `handle /health/ready` | `reverse_proxy APP_IP:3000`. | Exact database-readiness matcher; the API response is `no-store` and reports HTTP 200 or 503. |
| `s-nc.org` and `s-nc.tv` | `handle /uploads/*` | `reverse_proxy TUSD_IP:8070`; tusd serves base path `/uploads/`. | `request_body max_size 20GB`; no API forwarding-header rewrite in this handler. |
| `s-nc.org` | Terminal `handle` | `reverse_proxy APP_IP:3001`. | Web SSR fallback for every unmatched path, including non-API application routes. |
| `s-nc.tv` | `@hls { path /live/*.m3u8 /live/*.ts }`, then `handle @hls` | `reverse_proxy SRS_IP:8080`. | Only those HLS playlist and segment shapes are proxied to SRS. |
| `s-nc.tv` | Terminal `handle` | `reverse_proxy APP_IP:3001`. | Same web SSR application as `s-nc.org`. |
| `s-nc.org` and `s-nc.tv` | `handle_errors` | Responds with `{err.status_code}`. | Upstream-error fallback; no custom error body. |
| Optional `minimal_launch_api_gates` on both app sites | `@minimal_uploads path /api/uploads /api/uploads/*` | Returns **404** when the snippet is imported. | Exact prefix and descendants; disabled while the import remains commented. |
| Optional `minimal_launch_api_gates` on both app sites | `@minimal_chat path /api/chat /api/chat/*` | Returns **404** when the snippet is imported. | Exact prefix and descendants; disabled while the import remains commented. |
| Minimal-launch `/uploads` replacement on both app sites | `@minimal_tusd path /uploads /uploads/*` | Documented replacement for the normal tusd handler: return **404**. | Must be applied together with `LAUNCH_MODE=minimal` and `VITE_LAUNCH_MODE=minimal`; the API also fails closed. |
| `storage.s-nc.org` | `map {header.Origin} {cors_origin}` | Allows only `https://s-nc.org` and `https://s-nc.tv`; other origins map to empty. | `Vary: Origin`; anonymous cross-origin media embedding is intentional. |
| `storage.s-nc.org` | `@preflight method OPTIONS` | Returns **204**. | CORS response headers are added only when `@cors_origin` matches. |
| `storage.s-nc.org` | `@read_only method GET HEAD` | `reverse_proxy GARAGE_IP:3900`, with upstream `Host: storage.s-nc.org`. | Removes upstream `Access-Control-*` response headers before applying the edge policy. |
| `storage.s-nc.org` | Terminal `handle` | Returns **405**. | Covers every method not handled as OPTIONS, GET, or HEAD. Public raw storage is read-only. |

### Edge headers, CORS, identity, and logs

- **Application-site security headers.** Both `s-nc.org` and `s-nc.tv` import
  `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`,
  `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
  `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-site`,
  `Referrer-Policy: strict-origin-when-cross-origin`, and
  `Permissions-Policy: camera=(), microphone=(), geolocation=()`, and remove `Server`.
- **Storage-site security headers and CORS.** `storage.s-nc.org` emits the same HSTS and `nosniff`
  values, `Content-Security-Policy: default-src 'none'; sandbox`,
  `Cross-Origin-Resource-Policy: cross-origin`, `Vary: Origin`, and removes `Server`. For an allowed
  origin it emits that exact `Access-Control-Allow-Origin`,
  `Access-Control-Allow-Methods: GET, HEAD, OPTIONS`, and
  `Access-Control-Expose-Headers: Content-Length, Content-Range, Accept-Ranges`. Browser writes are
  not enabled; enabling direct presigned PUT would require deliberate Caddy and CORS changes.
- **Web HTML CSP is dynamic.** Caddy must not replace the SSR nonce policy with a static header.
  `apps/web/src/lib/csp.ts` builds production HTML with `default-src 'self'`, nonce-authorized
  first-party scripts plus `https://js.stripe.com`, first-party styles/fonts, configured imgproxy,
  media and storage origins, same-site WebSockets, Stripe connect/frame origins, conditional Shopify
  images, `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'`, and
  `form-action 'self'`. Development emits no CSP for Vite HMR. API responses independently use Hono
  `secureHeaders` with `default-src 'none'` and `frame-ancestors 'none'`.
- **API CORS is application middleware, not a Caddy header.** `apps/api/src/middleware/cors.ts`
  allows the configured `CORS_ORIGIN` list, credentials, methods `GET`, `POST`, `PATCH`, `DELETE`,
  `OPTIONS`, and request headers `Content-Type`, `Authorization`.
- **Client-IP canonicalization is specific to `/api/*`.** The two API handlers replace both forwarding
  headers with the observed peer. Other proxy handlers do not perform that rewrite. The API reads the
  rightmost `X-Forwarded-For` value, then `X-Real-IP`, then `unknown`; direct origin access would
  bypass the edge canonicalization and therefore must be firewalled.
- **All three site blocks import filtered JSON access logging.** Logs go to
  `/var/log/caddy/access.log`, rotate at 100 MiB, and retain five files. The filter deletes request
  `Cookie`, `Authorization`, and `X-Api-Key` headers and response `Set-Cookie` and `Location` headers.
  It replaces query parameters `token`, `secret`, `code`, `X-Amz-Signature`, `X-Amz-Credential`, and
  `X-Amz-Security-Token` with `REDACTED`. Other query parameters remain log data and need the access
  controls in the host-hardening runbook.
- **Do not add indiscriminate compression.** The example expressly warns that an `encode` directive
  without an `/api/sse` exemption can buffer and break Server-Sent Events.

## Mounted API route surface

`apps/api/src/app.ts` contains **58 `app.route()` router registrations at 43 distinct mount
prefixes**, plus **7 direct `app.get()` paths**. The tables below account for every registration;
the number is its mount order in `app.ts`. Co-mounted routers retain separate rows because their
guards and route precedence differ.

`requireAuth` validates a Better Auth session and hydrates user, session, and platform roles.
`optionalAuth` does not require a session; it only enriches a request when a valid session exists.
Creator permissions are checked after authentication and include the platform-admin bypass implemented
by the creator-team service. `requireRole("admin")` also enforces TOTP enrollment when
`REQUIRE_ADMIN_MFA=true`; a caller authorized through another allowed role in a multi-role guard is
not admin-only.

### Rate-limit reading rules

- Every HTTP limit below is a **fixed-window, per-client-IP, per-API-process** allowance over **60
  seconds**, implemented by `apps/api/src/middleware/rate-limit.ts`. It is not a deployment-global
  budget: restart clears buckets and each replica has its own allowance. “None” means no
  route-specific application limiter, not a statement about external WAF controls.
- `AUTH_RATE_LIMIT_PROFILE=e2e` changes the shared auth limits and limits marked **scoped** to
  **1,000 per 60 seconds**. Production configuration rejects that profile. Fixed route limits remain
  unchanged. SRS's separate invalid-callback limit becomes 1,000 under
  `TEST_CONTROL_PROFILE=e2e`, also forbidden in production.
- Route-specific values come from each named router under `apps/api/src/routes/`; shared values are
  `STRICT_AUTH_RATE_LIMIT_MAX=10`, `GENERAL_AUTH_RATE_LIMIT_MAX=60`, OAuth start/callback `10`/`60`,
  upload `300`, chat REST `120`, invite lookup/mutation `30`/`10`, unsubscribe `30`, and invalid SRS
  callback `30` in `apps/api/src/middleware/rate-limit.ts`.

### Health and public unauthenticated / standing legal and read surfaces

Mixed routers remain here when their public reads share a prefix with creator or triage operations;
the endpoint split is explicit.

| # | Mounted prefix / router | Caller and endpoint contract | Limit | Mount condition |
|---|---|---|---|---|
| Direct | `/health`, `/api/health`, `/health/ready`, `/api/health/ready`, `/health/pdf` | Public GET; no session. The first two return API process health. `/health/ready` and `/api/health/ready` perform a bounded `SELECT 1` PostgreSQL readiness probe with `Cache-Control: no-store` and return **200** or **503**. `/health/pdf` reports Chromium PDF readiness. The health and readiness paths have matching production Caddy API routes as configured above; `/health/pdf` does not. | None | Always registered; `/health/pdf` is not forwarded by the example `/health` or `/health/ready` matchers. |
| 9 | `/api/legal` — `legalRoutes` | Public `GET /dmca`; standing agent/policy configuration, cached for 300 seconds. | None | Always, including minimal launch. |
| 13 | `/api/content` — `contentFeedRoutes` | `GET /` is public with `optionalAuth` and content-visibility filtering; `GET /drafts` requires auth plus creator `manageContent`. | None | Always. Must precede router 14. |
| 14 | `/api/content` — `contentRoutes` | Public-with-context GET `/:id` and `/by-creator/:creatorIdentifier/:contentIdentifier`, subject to draft/subscription gates. POST create, PATCH/DELETE `/:id`, and POST `/:id/publish` or `/unpublish` require auth and the implemented creator ownership/permission checks. | None | Always. |
| 15 | `/api/content` — `contentMediaRoutes` | POST `/:id/upload` requires auth and content ownership. GET captions uses `optionalAuth` plus draft and subscriber gates; GET media uses `optionalAuth` plus the subscriber gate; GET thumbnail uses `optionalAuth` and streams the content thumbnail. | None | Always. |
| 16 | `/api/creators` — `creatorRoutes` | GET list and `/:creatorId` are public with `optionalAuth`; PATCH profile requires `editProfile`; GET `/:creatorId/channel` requires auth and `viewPrivate`. | None | Always. |
| 17 | `/api/creators` — `creatorMediaRoutes` | GET avatar/banner is public; POST avatar/banner requires auth and `editProfile`. | None | Always. |
| 18 | `/api/creators` — `pressRoutes` | Public-with-context press page, releases, photos, and four PDF GET forms; enabled press content only. Press config, publish/unpublish/discard, image source, and image preview require auth and `editProfile`. | **6** on all public PDF forms; other routes none | Always. |
| 21 | `/api/library` — `libraryRawRoutes` | Public `GET /raw/*` for a validated content-addressed library key; immutable public cache response. | None | Always. |
| 23 | `/api/creators` — `bandsintownRoutes` | GET `/:creatorId/shows` is public cached data with `optionalAuth`. Connection GET/PUT/DELETE and POST sync require auth and `manageScheduling`. | PUT save **10**; POST sync **5**; others none | Always. Must precede router 24. |
| 25 | `/api/creators` — `followRoutes` | POST and DELETE `/:creatorId/follow` require auth. The follow file puts `optionalAuth` on GET, but mount 24's router-wide `requireAuth` also runs for this later co-mount, so **effective mounted GET requires a session too**. | None | Always. Mounted after `creatorEventRoutes`; see mount-order note below. |
| 40 | `/api/events/upcoming` — `upcomingEventsRoutes` | GET `/` is public with `optionalAuth`; POST `/:eventId/remind` requires auth. | None | Always. |
| 28 | `/api/join` — `joinRoutes` | GET `/:handleOrId` is public; POST `/:creatorId/complete` requires auth and validated consent. | Public GET **60** fixed; complete none | Always. |
| 51 | `/api/studio` — `studioRoutes` | Public GET `/config` and POST `/inquiries`. GET list/detail and PATCH inquiry require `stakeholder` or `admin`; DELETE requires `admin`. | Public inquiry POST **5** fixed; others none | Always; not booking-gated. |
| 52 | `/api/subscriptions` — `founderConfigRoutes` | Public GET `/founder/config`, including when subscriptions are disabled; reports the combined feature/runtime-switch state. | None | Always mounted before the feature-gated subscription router. |
| 44 | `/api/sse` — `sseRoutes` | GET `/` allows anonymous public topics; authenticated and admin topics require the corresponding identity. `optionalAuth` plus per-topic grants; connection capacity is bounded separately. | **30** fixed | Always. Do not buffer/compress the stream. |

### Public intake, signed-token, and machine-callback / webhook edges

| # | Mounted prefix / router | Caller and endpoint contract | Limit | Mount condition |
|---|---|---|---|---|
| 7 | `/api/email` — `emailUnsubscribeRoutes` | Public GET and POST `/unsubscribe`; the signed token is the credential. GET only redirects to confirmation; POST performs the opt-out. Both are `no-store`. | **30**, scoped | Always. |
| 8 | `/api/mailing-list` — `mailingListRoutes` | Public anonymous POST `/subscribe`; public POST `/confirm` uses its signed token. No mutating GET. | Subscribe **5**, confirm **20**, both scoped | Always. |
| 29 | `/api/invites` — `inviteRoutes` | Public GET `/:token` validates an invite and is `no-store`. POST `/` requires auth plus admin (creator-owner invite) or `manageMembers` (team invite); POST `/:token/accept` requires auth and matching invite identity. | Lookup **30**, mutations **10**, scoped | Always. |
| 38 | `/api/calendar` — `calendarFeedRoutes` | GET/POST `/feed-token` require `stakeholder`; public GET `/feed.ics?token=...` uses the token as its credential. | None | Always. |
| 11 | `/api/tusd` — `tusdHookRoutes` | POST `/hooks` requires the tusd shared secret, then authenticates the forwarded uploader session and resource permission inside pre-create/post-finish processing. No browser session middleware substitutes for machine authentication. | None | Only when `LAUNCH_MODE` is not `minimal`; public `/api/tusd/*` is always Caddy 404. |
| 54 | `/api/webhooks` — `webhookRoutes` | Public machine POST `/stripe`; raw-body Stripe signature verification, transactional dedupe, and handler processing. No Better Auth session. | None | `FEATURE_SUBSCRIPTION=true`. |
| 42 | `/api/streaming` — `streamingRoutes` | GET `/status` is public with `optionalAuth`. POST `/callbacks/on-publish`, `/on-unpublish`, and `/on-forward` require the SRS query secret; valid SRS callers bypass the invalid-attempt limiter. Stream-key and creator-simulcast routes require auth and owner/admin creator permission. | Invalid/missing SRS secret **30**; other routes none | Always. Development alone may run without the SRS secret. |
| 43 | `/api/streaming/connect` — `streamingConnectRoutes` | POST Twitch/YouTube `/start` requires auth and `manageStreaming`; public GET callbacks validate OAuth `code` and single-use `state`, not a session cookie. | Starts share **10**, callbacks share **60**, scoped | Always. |
| 48 | `/api/playout` — `playoutChannelRoutes` | Liquidsoap POST channel track-event, POST broadcast input-switch, and GET pool/next require the `PLAYOUT_CALLBACK_SECRET` bearer token. Channel CRUD, queues, skip, and content-pool routes require `admin`. | None | Always. Mounted after router 47. |
| 1 | `/api/auth/mastodon` — `mastodonAuthRoutes` | Public POST `/start` and GET `/callback`; validates instance domain and OAuth state/code. No session is required to begin or complete login. | Start **10** scoped plus auth-general **60**; callback auth-general **60** | `FEATURE_SOCIAL_MASTODON=true`; must precede the Better Auth catch-all. |

### Authenticated user and account security/privacy surfaces

| # | Mounted prefix / router | Caller and endpoint contract | Limit | Mount condition |
|---|---|---|---|---|
| 2 | `/api/auth` — `authRoutes` | Better Auth terminal catch-all. Credential sign-up/sign-in, email OTP, verification/recovery, configured Google/Apple/Twitch OAuth callbacks, TOTP, JWT/JWKS, and OIDC-provider endpoints have public steps; session, account-linking, sign-out, password/email change, deletion, and MFA operations apply Better Auth's own endpoint-specific session/credential checks. There is no blanket `requireAuth` around the catch-all. `/token` is disabled. | Strict path prefixes **10**; all other auth paths **60**; both 1,000 in e2e | Always. Strict prefixes are `sign-in`, `sign-up`, `email-otp`, `forget-password`, `reset-password`, `send-verification-email`, `request-password-reset`, `verify-email`, `change-password`, `change-email`, `delete-user`, and `two-factor` under `/api/auth/`. |
| 3 | `/api/me` — `meRoutes` | GET `/` returns `{ user: null }` anonymously or enriched session/roles when signed in. GET `/providers`, GET `/export`, and POST `/delete` require auth; export/delete also validate their specific privacy/re-authentication flow. | Export **3**, delete **5**, both scoped; others none | Always. |
| 4 | `/api/me/creators` — `meCreatorsRoutes` | Router-wide `requireAuth`; lists the caller's creator memberships. | None | Always. |
| 5 | `/api/me/founder` — `meFounderRoutes` | GET `/` and PATCH `/preference` require auth; preference changes additionally require Founder status. | None | Always, independent of subscription feature and checkout runtime switch. |
| 6 | `/api/me/notifications` — `notificationPreferencesRoutes` | GET and PUT `/` require auth and operate only on the caller's preferences. | None | Always. |
| 27 | `/api/notify-when-live` — `notifyRoutes` | POST `/` and DELETE `/:channelId` require auth; subscribe validates consent. | None | Always. |
| 46 | `/api/notifications` — `notificationInboxRoutes` | Inbox list, unread count, mark-one-read, and mark-all-read all require auth and are scoped to the caller. | None | Always. |
| 10 | `/api/uploads` — `uploadRoutes` | Every presign, multipart, completion, list-parts, and abort route requires auth plus resource/session ownership. Router-wide limiter runs before the session guard. | **300**, scoped | Only when `LAUNCH_MODE` is not `minimal`. |

### Creator member / owner and studio-management surfaces

“Studio” here means creator operating surfaces; the separate `/api/studio` client-intake/triage prefix
is mapped with public intake above.

| # | Mounted prefix / router | Caller and endpoint contract | Limit | Mount condition |
|---|---|---|---|---|
| 19 | `/api/creators` — `photoTreatmentRoutes` | All routes require auth. Reads use creator `viewPrivate`; mutations use `editProfile`. Dispatch covers segmentation, candidates, prompts, and treatment jobs; masks, palettes, jobs, and artifacts remain creator-scoped. | Dispatches share **12** fixed; reads/other mutations none | Always. |
| 20 | `/api/creators` — `libraryRoutes` | Asset upload/list/get/delete and grant create/revoke all require auth and `editProfile`, with additional asset ownership/sharing checks. | None | Always. |
| 22 | `/api/creators` — `creatorMemberRoutes` | All require auth. Member list admits a creator member or admin; candidates and add/update/remove member require `manageMembers`. | None | Always. |
| 24 | `/api/creators` — `creatorEventRoutes` | Router-wide `requireAuth`; every event list/create/update/delete/complete operation requires creator `manageScheduling`. | None | Always. Its router-wide guard is why router 23 must mount first. |
| 26 | `/api/creators` — `joinConfigRoutes` | GET/PATCH `/:creatorId/join-config` require auth and `editProfile`. | None | Always. |
| 41 | `/api/projects` — `projectRoutes` | Router-wide `requireAuth`. Governance projects require `stakeholder`; creator projects require `manageScheduling`. Covers list/detail/create/update/delete and project event timeline. | None | Always. |
| 49 | `/api/creator/playout` — `creatorPlayoutRoutes` | Every queue, skip, content-search, and content-pool operation requires auth plus `requireCreatorChannelPermission("manageStreaming")` on a creator-owned channel. | None | Always. |

The mixed content, creator profile/media, press, Bandsintown, follow, streaming-key, and creator
simulcast operations are specified in their public/mixed router rows above; their mutations are not
public merely because the same mount prefix exposes reads.

### Platform admin, cooperative stakeholder, and `REQUIRE_ADMIN_MFA` surfaces

Unless an endpoint explicitly names `stakeholder` as an alternative, every admin row uses
`requireAuth` + `requireRole("admin")`; therefore `REQUIRE_ADMIN_MFA=true` requires TOTP enrollment
for admin-only authorization. No route-specific HTTP limiter is configured on these routes.

| # | Mounted prefix / router | Caller and endpoint contract | Mount condition |
|---|---|---|---|
| 30 | `/api/admin/creators` — `adminCreatorRoutes` | Admin creator list/create and status changes. | Always. |
| 31 | `/api/admin/mailing-list` — `mailingListAdminRoutes` | Admin subscriber list/counts, CSV export, unsubscribe, and erasure. | Always. |
| 32 | `/api/admin/privacy-requests` — `adminPrivacyRequestRoutes` | Admin pseudonymous privacy-request list/create/lifecycle updates. | Always. |
| 33 | `/api/admin/dmca` — `adminDmcaRoutes` | Admin DMCA notice, takedown, counter-notice, litigation, restore/close, strike, and retraction workflows. | Always. |
| 34 | `/api/admin/founders` — `adminFounderRoutes` | Admin Founder list, preferences, and contribution aggregates. | Always; must precede `/api/admin`. |
| 35 | `/api/admin` — `adminRoutes` | Admin user list and role assignment/revocation. | Always. |
| 36 | `/api/dashboard` — `dashboardRoutes` | Revenue, subscriber, and booking KPIs require `stakeholder`. | Always. |
| 37 | `/api/calendar` — `calendarRoutes` | Cooperative event list/detail/create/update/delete/complete require `stakeholder`. | Always. |
| 39 | `/api/calendar` — `calendarEventTypeRoutes` | Event-type list/create requires `stakeholder`. | Always. |
| 47 | `/api/playout` — `playoutRoutes` | Playout items, featured-live-creator selection, and channel/tier editorial controls require `admin`. Its admin middleware does not cover the separate machine callbacks in router 48. | Always. |
| 50 | `/api/simulcast` — `simulcastRoutes` | Router-wide auth + admin for platform simulcast destination list/create/update/delete. | Always. |

`/api/studio` GET/PATCH triage permits `stakeholder` or `admin`, while its DELETE is admin-only;
`/api/playout` channel administration is admin-only except for the three named Liquidsoap callbacks.
Those complete splits appear in their router rows above.

### Launch-mode, feature-flag, and non-production-only gated surfaces

| # | Mounted prefix / router | Caller and endpoint contract | Limit | Exact gate |
|---|---|---|---|---|
| 12 | `/api/test-control` — `testControlRoutes` | E2E status, setup, seed, token, and cleanup adapters. Every route requires constant-time `x-test-control-secret` validation; no user session is assumed. | None | `TEST_CONTROL_PROFILE=e2e` **and** `NODE_ENV !== "production"`; production config also rejects the profile. |
| 45 | `/api/chat` — `chatRoutes` | Public room/history/reaction reads and WebSocket upgrade with optional identity; anonymous join is allowed, but messages, reactions, and moderation require identity and moderation checks where applicable. | All REST/upgrades **120**, scoped; per WS connection **10 messages/10s** and **10 joins/60s** | Only when `LAUNCH_MODE` is not `minimal`; module loads only after WebSocket initialization. |
| 53 | `/api/subscriptions` — `subscriptionRoutes` | GET `/plans` is public with `optionalAuth`; checkout, Founder checkout, cancel, and GET `/mine` require auth and ownership/billing checks. | None | `FEATURE_SUBSCRIPTION=true`; router 52's Founder config remains mounted when false. `FOUNDER_SUBSCRIPTION_ENABLED` changes Founder checkout behavior, not mounting. |
| 55 | `/api/merch` — `merchRoutes` | GET list/detail is public with `optionalAuth`; POST `/checkout` requires auth. | None | `FEATURE_MERCH=true`. |
| 56 | `/api` — `bookingRoutes` | Effective paths are `/api/services*` and `/api/bookings*`, not an `/api/bookings` mount. Service GETs are public with `optionalAuth`; request/create, mine, and owner detail require auth; pending list requires `stakeholder`; review permits `stakeholder` or `admin`. | None | `FEATURE_BOOKING=true`. |
| 57 | `/api/emissions` — `emissionsRoutes` | Summary/breakdown require `stakeholder`; entry/offset creation requires `admin`. | None | `FEATURE_EMISSIONS=true`. |
| 58 | `/` — `federationRoutes` | Fedify public ActivityPub actors/inboxes and well-known discovery, including `/ap/*` and `/.well-known/*` (NodeInfo included); no Better Auth session gate. | None | `FEATURE_FEDERATION=true`; dynamically imported and mounted at root. |
| Direct | `/api/openapi.json`, `/api/docs` | Public OpenAPI JSON and Scalar UI in non-production. | None | `NODE_ENV !== "production"`; neither exists in a production app. |

`FEATURE_SUBSCRIPTION`, `FEATURE_MERCH`, `FEATURE_BOOKING`, and `FEATURE_EMISSIONS` default on;
`FEATURE_FEDERATION` and `FEATURE_SOCIAL_MASTODON` default off. A disabled feature removes its router,
so unknown routes return 404. `LAUNCH_MODE=minimal` does not mount `/api/uploads`, `/api/tusd`, or
`/api/chat`; all other rows remain subject to their own independent flags. The optional Caddy minimal
snippet adds matching upload/chat 404s, while the tusd hook block is always present.

### Mount-order invariants

1. `mastodonAuthRoutes` (mount 1) precedes `authRoutes` (2), whose terminal Better Auth catch-all would
   otherwise capture the Mastodon paths.
2. `contentFeedRoutes` (13) precedes `contentRoutes` (14), so static `/drafts` resolves before `/:id`
   across the co-mounted sub-app boundary.
3. `bandsintownRoutes` (23) precedes `creatorEventRoutes` (24); the latter's router-wide auth would
   otherwise apply to the public `/:creatorId/shows` route. That same merged middleware reaches the
   later follow co-mount (25), so even its locally `optionalAuth` GET is authenticated in the composed
   application. `joinConfigRoutes` (26) already requires auth on both handlers.
4. `adminFounderRoutes` (34) precedes `adminRoutes` (35), keeping static `/founders` ahead of admin
   parameter routes. The other specialized `/api/admin/*` mounts likewise precede `/api/admin`.
5. WebSocket initialization occurs before the conditional dynamic import and registration of chat.
   The two `/api/playout` routers deliberately separate admin/editorial guards from shared-secret
   machine callbacks.

## Private / non-routable control planes and firewall requirements

These are direct-origin/private-network requirements. A public reverse-proxy route to a narrowly
defined service path does not make the service's origin port Internet-routable.

| Internal service | Required private exposure |
|---|---|
| API `APP_IP:3000` | Allow Caddy and only the authorized internal callers: web SSR, tusd hooks, SRS callbacks, and Liquidsoap callbacks. Never expose the origin directly to the Internet. |
| Web SSR `APP_IP:3001` | Allow the Caddy application sites; no direct public origin. SSR calls the API with cookies only, not client forwarding headers. |
| tusd `TUSD_IP:8070` | Allow Caddy `/uploads/*` proxying and private Garage/API flows. Its API hook callback bypasses the public 404 by using the private API origin. |
| Garage S3 `GARAGE_IP:3900` | Allow API, tusd, imgproxy, Liquidsoap, and Caddy's read-only `storage.s-nc.org` proxy. Do not expose the S3 origin directly. |
| Garage Admin `:3903` | API multipart cleanup and designated admin VLAN only; never proxy through public Caddy. |
| SRS HTTP/HLS `SRS_IP:8080` | Caddy HLS proxy only; keep the origin private even though playlists/segments are publicly proxied. |
| SRS Raw API `:1985` | API origin only. It exposes stream statistics and raw reload control and must never be public or Caddy-proxied. |
| Liquidsoap Harbor `:8888` | API origin only for bearer-authenticated control; no public listener. |
| Liquidsoap RTMP ingest `:1936` | Private playout/engine network only; distinct from SRS's public RTMP ingest on `:1935`. |
| PostgreSQL `:5432` | API plus designated backup/admin sources only; never Internet-facing. |
| Photo Worker LAN bridge (`PHOTO_WORKER_URL`) | API-to-worker private LAN flow only, with HMAC request/response authentication and bounded artifacts. No public route. |
| `clamd` `:3310` | API upload workers only on the internal VLAN; never expose its command socket. |
| imgproxy private HTTP origin (`:8080` in the service container) | Only its configured public derivative edge may reach it; it reads only the configured Garage bucket. Do not confuse that signed derivative site with direct origin exposure. |
| Grafana log sink `:3000` | Admin VLAN only; this is the log-sink address, unrelated to API port 3000. |
| Loki / log shipping | Loki query stays behind Grafana/approved readers. Allow only registered sources to the authenticated push gateway on 443 (or internal Loki 3100 behind it) and mutually authenticated rsyslog 6514; no public log query plane. |

## Pre-release inspection checklist

- [ ] **Diff the composition roots against this map.** Reconcile every changed `app.route()` /
  `app.get()` in `apps/api/src/app.ts` and every matcher, upstream, and hard block in
  `deploy/Caddyfile.prod.example`; preserve the mount-order invariants above.
- [ ] **Reconcile both edge and origin.** Validate the candidate Caddyfile, then externally test
  `s-nc.org`, `s-nc.tv`, `storage.s-nc.org`, the configured imgproxy origin, and RTMP 1935. Verify the
  live result separately from repository examples using the host-hardening runbook.
- [ ] **Check launch and feature configuration together.** Confirm `LAUNCH_MODE` with
  `VITE_LAUNCH_MODE`, every `FEATURE_*` with its web `VITE_FEATURE_*` counterpart,
  `FOUNDER_SUBSCRIPTION_ENABLED`, and the non-production-only OpenAPI/test-control gates.
- [ ] **Review every new public or mutating endpoint.** Prove its session/role/creator/machine guard,
  Zod input validation, object-level authorization, and intentional rate-limit choice. A new
  unauthenticated mutation without a suitable limiter is a release blocker unless a documented
  machine-signature control and bounded abuse budget justify it.
- [ ] **Exercise mixed-prefix authorization.** Test anonymous, ordinary user, creator member/owner,
  stakeholder, and admin callers against public reads and adjacent mutations, especially content,
  creators, Studio, subscriptions, calendar, streaming, playout, chat, and invites.
- [ ] **Prove hard blocks and callback isolation.** Confirm public `/api/tusd/*` returns 404, minimal
  upload/chat gates return 404 when enabled, and storage mutations return 405. Keep tusd on its
  private callback path and verify SRS/Liquidsoap shared-secret guards rather than assuming their
  callback paths are Caddy-blocked.
- [ ] **Scan for private-plane exposure.** From an untrusted network, confirm API/web origins,
  Garage S3/Admin, SRS HLS/Raw API, Liquidsoap Harbor/ingest, PostgreSQL, Photo Worker, clamd, and
  Grafana/Loki are unreachable; from authorized VLANs, confirm only the documented flows work.
- [ ] **Inspect response and log behavior.** Verify security headers and nonce CSP survive proxying,
  SSE remains unbuffered, API client IPs cannot be spoofed, and Caddy/API logs contain no cookies,
  credentials, signed callback/unsubscribe tokens, response `Location`, or `X-Amz-*` secrets.
