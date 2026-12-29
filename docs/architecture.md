# System Architecture and Privacy Data Flows

S/NC is a Bun workspace monorepo: `@snc/web` provides TanStack Start server-side rendering (SSR)
and the browser application, `@snc/api` provides the Hono API and pg-boss workers, and
`@snc/shared` holds their contracts. Caddy is the public entry point. PostgreSQL stores
application state and jobs; Garage provides S3-compatible object storage. Media, streaming, and
photo processing run as separate services with narrow API-to-service interfaces.

This document maps the current production trust boundaries and the principal flows of personal
data. It is an orientation map, not an exhaustive schema catalog or a claim that user-supplied
content is free of personal data. Before every release, pair it with the
[External Routing and Attack-Surface Map](external-surface-map.md) for the complete configured
edge-route, API-prefix, authorization, rate-limit, and private-control-plane inspection surface.
Deployed firewall and Caddy state is verified separately with
[Host Hardening and Log Shipping](ops/host-hardening-and-log-shipping.md).

## System architecture and trust boundaries

```mermaid
flowchart LR
    Browser["Visitors, members, creators, and admins<br/>Browser application"]
    OBS["Creator encoders<br/>OBS / RTMP"]

    subgraph Edge["Public edge — Internet-facing"]
        Caddy["Caddy<br/>TLS, routing, security headers<br/>client-IP canonicalization"]
    end

    subgraph App["Private application zone"]
        Web["@snc/web<br/>TanStack Start SSR"]
        API["@snc/api<br/>Hono routes + pg-boss workers"]
        TUSD["tusd<br/>resumable upload sidecar"]
        PG[("PostgreSQL<br/>application tables + pgboss.job")]
    end

    subgraph Media["Private storage and media zone"]
        Garage[("Garage S3<br/>media, images, and tus objects")]
        Imgproxy["imgproxy<br/>bucket-allowlisted derivatives"]
        SRS["SRS<br/>RTMP ingest, HLS, simulcast"]
        Liquidsoap["Liquidsoap<br/>scheduled playout and live fallback"]
        Photo["Photo Worker<br/>isolated LAN worker / LXC"]
    end

    subgraph External["External services — separate trust domains"]
        SMTP["SMTP relay<br/>transactional + marketing email"]
        Stripe["Stripe<br/>checkout, billing, webhooks"]
        Shopify["Shopify<br/>products and checkout"]
        Social["Google, Apple, Twitch, YouTube OAuth<br/>Mastodon OAuth only when<br/>FEATURE_SOCIAL_MASTODON=true"]
        Simulcast["Twitch and YouTube<br/>RTMP / RTMPS simulcast"]
        Other["Seafile OIDC, Bandsintown<br/>ActivityPub peers when enabled"]
    end

    Browser -->|"HTTPS"| Caddy
    Caddy -->|"HTML and assets"| Web
    Caddy -->|"/api/* and /health<br/>public /api/tusd/* stops at Caddy"| API
    Caddy -->|"/uploads/*"| TUSD
    Caddy -->|"viewer /live/*.m3u8 and *.ts (HLS)"| SRS

    Web -->|"API_INTERNAL_URL<br/>cookie-only SSR calls"| API
    API <-->|"Drizzle queries + pg-boss"| PG
    Browser -->|"presigned PUT / multipart parts"| Garage
    TUSD -->|"tus/ objects"| Garage
    TUSD -->|"secret-authenticated lifecycle hooks"| API
    API -->|"presign, validate, complete, proxy reads"| Garage
    Browser -->|"signed derivative requests"| Imgproxy
    Imgproxy -->|"s3://configured-bucket/ only"| Garage

    OBS -->|"RTMP publish + stream key"| SRS
    SRS -->|"authenticated publish, unpublish,<br/>and forward callbacks"| API
    API -->|"stream and publisher control"| SRS
    Liquidsoap -->|"continuous RTMP playout"| SRS
    SRS -->|"selected creator carry"| Liquidsoap
    Liquidsoap -->|"bearer-authenticated pool,<br/>metadata, and state callbacks"| API
    API -->|"bearer-authenticated Harbor control"| Liquidsoap
    Garage -->|"playout media"| Liquidsoap

    API -->|"HMAC-signed source images and masks"| Photo
    Photo -->|"signed, bounded image artifacts"| API
    API -->|"processed media and photo artifacts"| Garage

    API -->|"recipient + rendered message"| SMTP
    API <-->|"checkout API + signed webhooks"| Stripe
    Browser -->|"hosted checkout"| Stripe
    API -->|"Storefront API"| Shopify
    API <-->|"OAuth identity / account flows"| Social
    SRS -->|"RTMP / RTMPS simulcast"| Simulcast
    API <-->|"configured integrations"| Other
```

### Boundary responsibilities

- **Caddy is the public HTTP entry point for the web and API.** It routes web, API, tus, and HLS traffic;
  rewrites `X-Forwarded-For` and `X-Real-IP` for API requests to the peer it observed; and never
  exposes Garage Admin, the SRS API, or other internal control planes. The API origin and service
  admin ports must remain unreachable from the Internet.
- **The web SSR server is a separate caller, not a trusted public proxy.** Its server-function
  requests cross into the API over `API_INTERNAL_URL`; only the incoming cookie is forwarded.
  Browser clients otherwise use the same public API routes and session cookies.
- **Storage writes and reads are different paths.** Small files and multipart parts can go
  directly to Garage with short-lived presigned URLs; tusd handles large resumable uploads. The
  API authorizes and validates completion, with optional ClamAV scanning before storage or media
  processing. Content media reads pass through access-checked API routes that either stream directly
  or issue short-lived presigned redirects to the isolated raw-media origin, while imgproxy reads only
  the configured bucket for image derivatives. Browser-facing Garage S3 (`storage.s-nc.org`) and
  imgproxy derivative endpoints terminate TLS at their own public
  edge sites, separate from private Garage Admin (`:3903`) and the internal service control planes.
- **Streaming splits editorial control from media transport.** Liquidsoap chooses and encodes the
  program, SRS ingests and distributes it, and the API validates publishers, persists channel
  state, and supplies authenticated control and forwarding decisions. The API does not transcode
  the live stream.
- **Photo processing crosses a host boundary.** The API sends source images and masks to the
  Photo Worker over an authenticated LAN bridge and validates signed, size-bounded results before
  storing them. The worker is not Internet-facing.
- **External providers are independent data recipients.** SMTP, Stripe, Shopify, OAuth providers,
  simulcast destinations, Seafile, Bandsintown, and optional ActivityPub peers receive only the
  integration-specific data their flow requires; their own retention and access controls apply.

## Security boundary invariants

These are current deployment and application invariants, not optional hardening recommendations.

1. **SSR origin and path confinement.** `fetchApiServer` accepts only same-origin `/api/` paths on
   the configured API base URL. It rejects absolute or userinfo forms, backslashes, control
   characters, encoded traversal, and the tusd-hook, streaming-callback, and test-control
   subtrees. SSR forwards cookies only — never client-supplied forwarding headers. See
   [Authentication & Authorization](auth.md).
2. **tusd machine authentication plus edge isolation.** Production startup requires a
   `TUSD_HOOK_SECRET` of at least 32 characters; hook verification compares it in constant time
   before session, resource, MIME, size, bucket, and storage-key checks. Production Caddy returns
   404 for public `/api/tusd/*`, so only tusd's private callback path reaches the hooks. See
   [Content Management](content.md).
3. **Launch surface fails closed.** `LAUNCH_MODE` and build-time `VITE_LAUNCH_MODE` accept only
   `full` or `minimal`. Minimal mode does not mount `/api/uploads/*`, `/api/chat/*`, or
   `/api/tusd/*`; matching Caddy gates can add proxy-layer 404s. The API remains closed even if a
   proxy gate is missed. See [Feature Flags](feature-flags.md).
4. **Production HTML uses a nonce-based CSP.** The web SSR server emits a per-request
   `Content-Security-Policy` and applies the nonce to streamed hydration and appearance scripts.
   The policy defaults to first-party resources and adds only configured imgproxy, HLS, storage,
   Stripe, and conditional Shopify origins; development leaves CSP off for Vite HMR. Vidstack loads
   `hls.js` through the bundled first-party import in `apps/web/src/lib/vidstack-hls.ts`, not an
   external CDN script. Caddy does not replace the nonce-based policy with a static one.
5. **Private-network exposure is part of authentication.** Only Caddy and explicitly authorized
   internal callers — web SSR, tusd, SRS, and Liquidsoap — may reach the API origin. Private VLAN/host
   firewalls must enforce this and isolate Garage Admin, SRS API, Liquidsoap Harbor, imgproxy,
   and Photo Worker control planes. Header parsing and shared secrets cannot compensate for an
   origin or control plane exposed to untrusted networks.
6. **Structured logs minimize rather than collect secrets.** API and web SSR loggers redact
   credential headers and named secret/token fields; request logs omit query strings, and audit
   events prefer resource IDs over email addresses or display names. Field redaction cannot find
   secrets interpolated into strings, so credentials, recipient addresses, signed tokens, and
   upstream error bodies must not be logged. See [Logging](logging.md).
7. **Service-specific credentials stay on their own hops.** SRS and Liquidsoap callbacks use
   dedicated secrets; simulcast stream keys are encrypted at rest and never returned in full;
   production imgproxy URLs are signed and its sources are bucket-allowlisted; Photo Worker
   requests and responses are HMAC-authenticated and bounded. These credentials do not replace
   the private-network boundary.

## PII and privacy data-flow map

The map groups related tables for readability. Names, email addresses, phone numbers, IP
addresses, user agents, OAuth credentials, free-form inquiries, chat text, images, and other
user-supplied material can be personal data. Pseudonymous IDs and payment references remain
linkable personal data while they can be associated with an account.

```mermaid
flowchart TB
    subgraph Entry["Entry points"]
        Account["Accounts and sessions<br/>sign-up, OTP/OAuth, profiles, roles"]
        Forms["Public and authenticated forms<br/>mailing list, Studio, invites, joins,<br/>bookings, chat, consent"]
        Creator["Creator and admin activity<br/>content, photos, search, exports"]
        Billing["Stripe checkout and signed webhooks"]
    end

    API["@snc/api<br/>validation, authorization, services, workers"]
    Web["@snc/web SSR<br/>session-cookie forwarding"]

    subgraph DB["PostgreSQL — principal personal-data stores"]
        Identity["users, sessions, accounts, verifications<br/>user_roles, invite_tokens<br/>identity, IP/UA, hashes, OAuth tokens"]
        Relations["creator_members, creator_follows<br/>channel_notify_subscriptions<br/>notification_preferences, consent_log<br/>booking_requests, chat + moderation"]
        Contacts["studio_inquiries<br/>mailing_list_subscribers + consent events<br/>notification_jobs and pgboss.job<br/>contact details, preferences, queued recipients"]
        Payments["user_subscriptions, founder_supporters<br/>founder_contributions, payment_events<br/>account links, preferences, Stripe references"]
        Content["content, projects, library tables<br/>photo treatment and processing tables<br/>authorship, text, media keys, job state"]
    end

    subgraph Objects["Object and processing stores"]
        Garage[("Garage S3<br/>uploads, media, photos, derivatives<br/>may contain personal data")]
        Photo["Photo Worker<br/>transient source images, masks, artifacts"]
        Imgproxy["imgproxy<br/>on-demand image derivatives"]
    end

    subgraph Maintenance["Retention and erasure"]
        PrivacyJob["Daily 04:00 privacy cleanup<br/>expired sessions + verifications<br/>mailing-list pending >48h; unsubscribed >90d<br/>archived Studio inquiries >365d; invites >30d past expiry"]
        StorageJob["Daily 03:00 storage cleanup<br/>abort incomplete multipart uploads ≥24h<br/>tus source + sidecar removed after success/validated refusal"]
        Erasure["Admin privacy runbook<br/>export, drain queued PII, delete inquiries,<br/>subscribers, and accounts; verify cascades"]
    end

    subgraph Egress["Disclosure and egress"]
        SMTP["SMTP recipients<br/>address, name/content, signed opt-out links"]
        StripeOut["Stripe<br/>customer/checkout data and payment records"]
        AdminOut["Admin browser / encrypted export channel<br/>user lists and mailing-list CSV<br/>names, emails, live unsubscribe links"]
        OIDC["Configured identity and social providers<br/>Seafile claims; Google, Apple, Twitch, YouTube OAuth<br/>Mastodon OAuth when FEATURE_SOCIAL_MASTODON=true"]
        Logs["Operational logs<br/>structured IDs/IP; redaction, no deliberate<br/>email, token, password, or free-form PII sink"]
    end

    Account --> Web
    Forms --> Web
    Creator --> Web
    Web --> API
    Account -->|"direct API auth calls"| API
    Forms -->|"public API submissions"| API
    Billing -->|"signed payment events"| API

    API --> Identity
    API --> Relations
    API --> Contacts
    API --> Payments
    API --> Content
    API <-->|"media keys + object bytes"| Garage
    Garage -->|"bucket-allowlisted source"| Imgproxy
    API -->|"HMAC-authenticated image jobs"| Photo
    Photo -->|"validated artifacts"| API

    PrivacyJob -->|"deletes expired sessions/verifications;<br/>invites >30d past expiry"| Identity
    PrivacyJob -->|"deletes pending >48h, unsubscribed >90d,<br/>and archived Studio inquiries >365d;<br/>consent events cascade; active rows remain"| Contacts
    StorageJob --> Garage
    Erasure -->|"reviewed deletion + cascades"| DB
    Erasure -->|"find and drain email/name/userId payloads"| Contacts
    Erasure -->|"user_id becomes NULL;<br/>financial ledger remains"| Payments

    Contacts -->|"notification/send recipient payload"| SMTP
    API -->|"auth, invitations, confirmations,<br/>and Studio messages"| SMTP
    API <-->|"billing reconciliation"| StripeOut
    API -->|"authorized reads / CSV"| AdminOut
    API <-->|"configured account integrations"| OIDC
    API --> Logs
    Web --> Logs
```

### Retention and egress qualifications

- **The scheduled privacy job runs daily at 04:00 and is deliberately narrow.** It removes expired
  `sessions` and `verifications`; `pending` mailing-list subscribers whose latest confirmation send
  (or legacy creation time) is more than 48 hours old; `unsubscribed` mailing-list subscribers more
  than 90 days after `unsubscribedAt` (cascading to their consent events); `archived` Studio
  inquiries more than 365 days after `updatedAt`; and `invite_tokens` more than 30 days after
  `expiresAt`. It preserves active mailing-list subscribers, non-archived Studio inquiries,
  accounts, content, queued notification history, and unexpired or recently expired invites.
- **Erasure is a coordinated operation.** Account deletion cascades through account-owned rows;
  mailing-list deletion cascades to that subscriber's consent events; Studio inquiries require
  their admin delete operation. Queued `pgboss.job` recipients must be drained or deleted before
  account erasure. `founder_contributions.user_id` is nulled while the financial amount,
  timestamps, status, and Stripe references are retained. Provider-side deletion, especially at
  Stripe, is separate. Follow the [privacy deletion and export runbook](admin.md#privacy-deletion-and-export-runbook).
- **Object cleanup complements database erasure.** Incomplete multipart uploads are aborted after
  24 hours; tus source objects and `.info` sidecars are removed after successful completion or a
  validated refusal. Content deletion removes associated media immediately on a best-effort basis,
  so storage failures require operational follow-up.
- **Exports are sensitive egress.** The mailing-list CSV contains names, email addresses, and
  live unsubscribe links. Privacy exports can also include account, inquiry, consent, and queued
  job data. Use the approved encrypted delivery channel and remove local copies after confirmed
  receipt.
- **Email and logs need separate treatment.** SMTP necessarily receives recipient addresses and
  rendered content. Structured logs are not a PII archive: redaction and fixed audit fields limit
  incidental disclosure, but operational log retention and access still need protection.

## Detailed domain references

| Domain | Current-state reference |
|---|---|
| Identity, sessions, OIDC, SSR and proxy boundaries | [Authentication & Authorization](auth.md) |
| External hostnames, Caddy matchers, API trust tiers and release inspection | [External Routing and Attack-Surface Map](external-surface-map.md) |
| SRS, Liquidsoap, stream credentials and simulcast | [Streaming](streaming.md) |
| Uploads, Garage, tusd, imgproxy and content access | [Content Management](content.md) |
| SMTP classification, consent, unsubscribe and mailing-list records | [Email](email.md) |
| Structured logging, redaction and audit events | [Logging](logging.md) |
| Roles, administration, privacy export and erasure | [Platform Administration](admin.md) |
| Feature gates and full/minimal launch surfaces | [Feature Flags](feature-flags.md) |
| pg-boss queues, media workers and scheduled cleanup | [Job Queues](job-queues.md) |
