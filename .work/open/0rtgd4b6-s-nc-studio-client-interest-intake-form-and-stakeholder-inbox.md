---
id: "0rtgd4b6-s-nc-studio-client-interest-intake-form-and-stakeholder-inbox"
title: "S/NC Studio client interest intake form and stakeholder inbox"
created: "2026-12-17T14:34:50Z"
updated: "2026-12-17T14:52:23Z"
workflow: "dev"
tags: ["design-review","security"]
surfaces: ["code","schema","api","ui","docs"]
stage: "implementing"
kind: "feature"
domain: ["studio"]
---
## Intent

Replace the external Google Form draft ("S/NC Client Interest Form") with a platform-hosted S/NC Studio client interest intake form at a standalone shareable public route (`/studio/inquire`), decoupled from the `booking` feature flag so it can go live ahead of the human-authored `/studio` marketing page and Phase 2 authenticated booking. Persist submissions in PostgreSQL, send studio notification and submitter confirmation emails, and provide a stakeholder inbox so co-op members can review and triage leads.

## Boundaries

- Owns the updated studio inquiry schema and service taxonomy in `@snc/shared`, the `studio_inquiries` Drizzle schema + migration and public/stakeholder API routes in `@snc/api`, the public `/studio/inquire` route + reusable form component and stakeholder inbox UI in `@snc/web`, inquiry email templates, and standing doc updates (`docs/feature-flags.md`).
- Decouples the studio intake form and stakeholder inquiry inbox from the `booking` feature flag so they can ship independently of unfinished Phase 2 `/settings/bookings` and the placeholder `/studio` marketing page.
- Does **not** replace the `/studio` marketing page copy, rates, equipment list, or photography (human-authored/approved work tracked separately in *Studio Landing Page Polish and Content Details*) and does **not** build authenticated session booking, shared availability, or retainers (*Studio booking beyond inquiries*).
- Keeps customer-facing form copy (intro, question labels/helpers, free-demo promo prompt, confirmation email) cleanly centralized so the operator can complete a thorough human copy pass before production deploy without touching schema or logic; keeps the free-demo promotional question toggleable via configuration.
- Records newsletter opt-in and its `CONSENT_TEXT_REGISTRY` version directly on `studio_inquiries` without forcing account creation or relaxing `consent_log.userId` non-null constraints.

## MVP Form Outline (Baseline Draft)

Human draft from the Google Form, fleshed out with structured contact & project fields (subject to pre-prod operator copy pass):

1. **About You:** Name (required), Band / Artist / Project Name (optional), Email (required), Phone (optional; required if preferred contact is Phone call or Text/SMS), Preferred contact method (`email` default, `phone`, `sms`), Music / project links (optional multi-line), Musical background / previous studio experience (optional textarea).
2. **Your Project:** Services interested in (checkboxes, at least 1 required: `recording`, `mixing`, `mastering`, `audio-podcast-production`, `live-field-recording` [audio & video], `not-sure-yet`), Project format / goal (optional quick select: `single`, `ep`, `album`, `live-field`, `podcast`, `demo`, `other` + open details textarea), Timeline & availability (optional), Rough budget / community-access needs (optional select: Under $500, $500–$1,500, $1,500–$3,000, $3,000+, Not sure yet / discuss sliding scale).
3. **Free Demo & Staying in Touch:** Free demo offer (`yes`, `maybe`, `no`, optional, config-toggleable), How did you hear about S/NC Studio? (optional select), Newsletter opt-in (unchecked checkbox reusing entered email, linked to privacy policy and `CONSENT_TEXT_REGISTRY`).

## Acceptance

- **A1 — Standalone public intake route & real service taxonomy:** `/studio/inquire` is publicly accessible without login and independent of the `booking` feature flag, rendering the three-section MVP intake form (About You, Your Project, Free Demo & Staying in Touch) with the updated music/audio/field-recording service lineup (`recording`, `mixing`, `mastering`, `audio-podcast-production`, `live-field-recording`, `not-sure-yet`), conditional phone validation when `phone` or `sms` is chosen as preferred contact, optional structured project/budget/referral fields, config-toggleable free-demo offer, and unchecked newsletter opt-in using `CONSENT_TEXT_REGISTRY`.
- **A2 — Resilient persistence & anti-spam guard:** `POST /api/studio/inquiries` validates input with Zod, enforces IP rate limiting and a silent honeypot anti-spam trap (no CAPTCHA), persists submissions to `studio_inquiries` in PostgreSQL with initial status `new` and recorded consent text version when newsletter opt-in is checked, and succeeds cleanly even if SMTP is unconfigured or delivery fails (logging email errors rather than dropping the lead).
- **A3 — Studio notification & submitter confirmation emails:** When SMTP is configured, a valid submission sends both a structured notification email to the studio inquiry inbox (including all submitted fields and a link to the stakeholder inbox entry) and a confirmation email to the submitter; unit tests cover both templates and SMTP-failure resilience.
- **A4 — Stakeholder triage inbox & RBAC:** Authenticated `stakeholder` and `admin` users can list inquiries, filter by status (`new`, `contacted`, `demo_scheduled`, `booked`, `archived`), inspect full submission details (with safe external-link rendering for music URLs that rejects non-`http(s)` schemes, contact info, and newsletter opt-in status), update triage status, and save internal follow-up notes via API and web UI. Unauthenticated and unauthorized users receive `401`/`403` on all stakeholder endpoints and are gated in the UI.
- **A5 — Isolated copy & toggleable demo promo:** Customer-facing form and confirmation-email copy live in a clean, centralized location for the pre-prod human copy pass, and disabling the free-demo offer hides the prompt without breaking validation or previously stored inquiries.
- **A6 — Machine verification & docs:** Unit tests (`@snc/shared`, `@snc/api`, `@snc/web`), real-Postgres API integration tests (`migrations` and `integration` checks), semantic CSS token tests (`color-leaks.test.ts`), `platform-lint`, and `doc-links` (including updating `docs/feature-flags.md` for the decoupled studio inquiry surface) all pass.

## Design

### 1. Outcome, constraints, and settled alternatives

Deliver a standalone, always-on S/NC Studio client interest intake form (`/studio/inquire`), durable PostgreSQL lead storage (`studio_inquiries`), dual email dispatch (studio team notification + abuse-guarded submitter confirmation), and a role-gated stakeholder triage inbox (`/studio/inquiries`) without disturbing the placeholder `/studio` marketing page or Phase 2 booking surface.

Key choices, operator ratifications, and rejected alternatives:

1. **Decouple intake routes from the `booking` feature flag (always-on Now surface).**
   - *Chosen:* Mount `studioRoutes` unconditionally at `/api/studio` in `apps/api/src/app.ts` (outside `if (features.booking)`), while `bookingRoutes` and `/settings/bookings` stay behind `features.booking`. On `@snc/web`, add non-nested TanStack Router breakout routes `apps/web/src/routes/studio_.inquire.tsx` (`/studio/inquire`) and `apps/web/src/routes/studio_.inquiries.tsx` (`/studio/inquiries`), matching the repo's existing `projects_.$projectSlug.tsx` convention. Leave `apps/web/src/routes/studio.tsx` and its unit tests untouched under `isFeatureEnabled("booking")` until human-authored marketing copy/assets replace it. The embedded `<StudioInquiryForm />` on the gated `/studio` placeholder has no loader and defaults `freeDemoEnabled = true`; this is harmless because the API normalizes `demoInterest` to `null` whenever `STUDIO_FREE_DEMO_ENABLED=false`.
   - *Rejected:* Adding a new `FEATURE_STUDIO_INQUIRY` flag (unnecessary ceremony for a Now-horizon always-on form); nesting under `studio.tsx` (which is a non-layout route gated by `booking`).

2. **Separate intake service vocabulary from placeholder marketing cards, and remove legacy 4-field inquiry contracts.**
   - *Chosen:* Define `STUDIO_INQUIRY_SERVICES` (`recording`, `mixing`, `mastering`, `audio-podcast-production`, `live-field-recording`, `not-sure-yet`) and its label map in `packages/shared/src/studio.ts`, alongside the other intake vocabularies (`STUDIO_CONTACT_METHODS`, `STUDIO_PROJECT_TYPES`, `STUDIO_BUDGET_RANGES`, `STUDIO_DEMO_INTEREST_VALUES`, `STUDIO_REFERRAL_SOURCES`, `STUDIO_INQUIRY_STATUSES`). Keep legacy `STUDIO_SERVICES` / `STUDIO_SERVICE_LABELS` intact solely for the gated placeholder `StudioServiceSection` (tracked for replacement in `rzec0bke`). **Remove** the superseded 4-field symbols `StudioInquirySchema`, `StudioInquiry`, `StudioInquiryResponseSchema`, `POST /api/studio/inquiry`, and `formatInquiryEmail` cleanly in favor of the new schemas, plural `/api/studio/inquiries` routes, and two dedicated email formatters.
   - *Rejected:* Mutating `STUDIO_SERVICES` in place (forces marketing copy edits for `not-sure-yet` and out-of-scope `/studio` sections); keeping dead singular `POST /api/studio/inquiry`.

3. **Stakeholder inbox route, navigation entry, and triage layout *(operator-ratified 2026-12-17)*.**
   - *Evaluated options:*
     - **Option A (Chosen & operator-ratified):** Standalone `/studio/inquiries` (`apps/web/src/routes/studio_.inquiries.tsx`) gated to `stakeholder` or `admin`, surfaced as `"Studio Inquiries"` in `getAuthMenuItems()` (`apps/web/src/config/auth-menu-items.ts`) inside the existing `stakeholder || admin` block alongside `"Files"`, using a split list + detail triage layout on desktop (stacking vertically on mobile) with status filter pills and inline status/notes save form. Supports `?selected=<uuid>` (and optional `?status=<status>`) so notification emails deep-link straight to `${getFrontendBaseUrl()}/studio/inquiries?selected=<id>`.
     - **Option B (Rejected):** Standalone `/studio/inquiries` with a flat table navigating to a separate `/studio/inquiries/$id` page.
     - **Option C (Rejected):** Mounting under `/governance/inquiries` inside the Co-op `ContextShell` sidebar (strictly `stakeholder`-only per `project-authz.test.ts`, which explicitly refuses admin-only callers; either excludes admin-only users or weakens `/governance` role isolation).

4. **Newsletter consent provenance & privacy-page boundary *(operator-ratified 2026-12-17)*.**
   - *Chosen:* Add `CURRENT_STUDIO_NEWSLETTER_CONSENT_TEXT_VERSION = "studio-newsletter-v1"` (segmented with `/privacy` link) to `packages/shared/src/consent.ts`. Persist `newsletter_opt_in`, `newsletter_consent_text_version`, and `newsletter_policy_version` on `studio_inquiries` with matching Zod, service, and PostgreSQL `CHECK` invariants. When `newsletterOptIn` is `true`, require the client to submit the active registry version and stamp `PRIVACY_POLICY_VERSION` server-side. Per operator ratification (2026-12-17), `/privacy` stays unchanged in this feature and studio inquiry PII retention/deletion copy is folded into pre-prod operator task `x10hvbyq`.
   - *Rejected:* Making `consent_log.user_id` nullable (widens blast radius on an existing user-scoped GDPR audit table and erasure cascades).

5. **Single server-side config toggle for the free-demo promotional offer.**
   - *Chosen:* Add `STUDIO_FREE_DEMO_ENABLED` (boolean string, default `"true"`) to `ENV_SCHEMA` in `apps/api/src/config.ts`, `.env.example`, `.forgejo/workflows/deploy-demo.yml`, and `.forgejo/workflows/deploy-prod.yml` (alongside `STUDIO_INQUIRY_EMAIL`), and expose public `GET /api/studio/config` returning `{ freeDemoEnabled: boolean }`. `/studio/inquire`'s TanStack Router `loader` fetches it via `fetchApiServer` (with safe fallback `{ freeDemoEnabled: true }` if SSR fetch fails). When disabled, the UI hides the radio group and the API normalizes any stale client-submitted `demoInterest` to `null` rather than failing a submission in flight; historical rows retain their recorded value.
   - *Rejected:* Separate Vite build-time `VITE_*` env var (requires a web rebuild to retire the promo and risks API/web drift).

6. **Centralized copy modules for the pre-prod human copy pass.**
   - *Chosen:* Isolate all visitor-facing form text (intro, section titles, labels, hints, placeholders, free-demo prompt, confirmation view) in `apps/web/src/components/studio/studio-inquiry-copy.ts`, and confirmation/notification email copy constants in `apps/api/src/email/templates.ts`.

---

### 2. Contracts and artifact homes

#### Shared (`packages/shared/`)
- **`packages/shared/src/consent.ts`**
  - Add `CURRENT_STUDIO_NEWSLETTER_CONSENT_TEXT_VERSION = "studio-newsletter-v1"` and its segmented entry in `CONSENT_TEXT_REGISTRY` (`beforePrivacyPolicyLink`, `privacyPolicyLinkText`, `afterPrivacyPolicyLink`).
- **`packages/shared/src/studio.ts`**
  - Remove legacy `StudioInquirySchema`, `StudioInquiry`, and `StudioInquiryResponseSchema`. Keep `STUDIO_SERVICES` / `STUDIO_SERVICE_LABELS` solely for the gated placeholder `StudioServiceSection`.
  - Export typed `as const` registries + `Readonly<Record<T, string>>` labels:
    - `STUDIO_INQUIRY_SERVICES`: `["recording", "mixing", "mastering", "audio-podcast-production", "live-field-recording", "not-sure-yet"]`
    - `STUDIO_CONTACT_METHODS`: `["email", "phone", "sms"]`
    - `STUDIO_PROJECT_TYPES`: `["single", "ep", "album", "live-field", "podcast", "demo", "other"]`
    - `STUDIO_BUDGET_RANGES`: `["under-500", "500-1500", "1500-3000", "3000-plus", "discuss-sliding-scale"]`
    - `STUDIO_DEMO_INTEREST_VALUES`: `["yes", "maybe", "no"]`
    - `STUDIO_REFERRAL_SOURCES`: `["word-of-mouth", "live-show", "social-media", "streaming-bandcamp", "local-flyer-venue", "web-search", "other"]`
    - `STUDIO_INQUIRY_STATUSES`: `["new", "contacted", "demo_scheduled", "booked", "archived"]`
  - Export Zod schemas & inferred types:
    - `CreateStudioInquirySchema`: `name` (trimmed `1..100`), optional `bandOrProjectName` (`max(120)`), `email` (trimmed valid email `max(254)`), optional `phone` (`max(40)`), `preferredContactMethod` (default `"email"`), optional `musicLinks` (`max(2000)`), optional `background` (`max(2000)`), `services` (non-empty array of `STUDIO_INQUIRY_SERVICES`, deduplicated), optional `projectType`, optional `projectDetails` (`max(3000)`), optional `availability` (`max(500)`), optional `budgetRange`, optional `demoInterest`, optional `referralSource`, `newsletterOptIn` (`boolean`, default `false`), optional `newsletterConsentTextVersion`, optional non-semantic honeypot `contactRef` (`max(200)` — avoids browser autofill false positives on names like `website`).
      - `.superRefine` invariants:
        1. `preferredContactMethod === "phone" || preferredContactMethod === "sms"` requires non-empty `phone` (at least 7 characters after trimming).
        2. `newsletterOptIn === true` requires `newsletterConsentTextVersion === CURRENT_STUDIO_NEWSLETTER_CONSENT_TEXT_VERSION`.
        3. `newsletterOptIn === false` forbids/clears `newsletterConsentTextVersion`.
    - `StudioConfigResponseSchema`: `{ freeDemoEnabled: boolean }`.
    - `CreateStudioInquiryResponseSchema`: `{ success: true }` (identical for saved inquiries and honeypot-dropped requests so bots receive no oracle).
    - `StudioInquiryRecordSchema` (includes nullable `notifiedAt: string | null`) + `StudioInquiryResponseEnvelopeSchema` (`{ inquiry }`), `ListStudioInquiriesQuerySchema` (`status?`, `limit` `1..100` default `25`, `cursor?`), `ListStudioInquiriesResponseSchema` (`{ items, nextCursor }`), `UpdateStudioInquirySchema` (`status?`, `internalNotes?` `max(5000)`, refined to require at least one field).
  - Export pure helper `parseMusicLinks(raw: string): readonly MusicLinkSegment[]` that splits lines/whitespace tokens and classifies each token as either a validated `http:`/`https:` URL (via `new URL()`) or plain text — guaranteeing `javascript:`, `data:`, `vbscript:`, etc. are never rendered as clickable `href`s.

#### Database schema & migration (`apps/api/src/db/schema/studio.schema.ts`)
- New domain file `apps/api/src/db/schema/studio.schema.ts` defining `studioInquiries` (`studio_inquiries`):
  - `id` (`text` PK, UUID via `randomUUID()`), `name` (`text` NOT NULL), `bandOrProjectName` (`text`), `email` (`text` NOT NULL), `phone` (`text`), `preferredContactMethod` (`text` NOT NULL default `'email'`), `musicLinks` (`text`), `background` (`text`), `services` (`jsonb` NOT NULL typed `StudioInquiryService[]`), `projectType` (`text`), `projectDetails` (`text`), `availability` (`text`), `budgetRange` (`text`), `demoInterest` (`text`), `referralSource` (`text`), `newsletterOptIn` (`boolean` NOT NULL default `false`), `newsletterConsentTextVersion` (`text`), `newsletterPolicyVersion` (`text`), `status` (`text` NOT NULL default `'new'`), `internalNotes` (`text` NOT NULL default `''`), `notifiedAt` (`timestamptz` nullable — stamped when the studio team notification email succeeds so missed SMTP alerts are visible in the inbox), `updatedBy` (`text` FK → `users.id` `ON DELETE SET NULL`), `createdAt` (`timestamptz` NOT NULL defaultNow), `updatedAt` (`timestamptz` NOT NULL defaultNow).
  - Indexes:
    - `studio_inquiries_status_created_idx (status, created_at, id)`
    - `studio_inquiries_created_idx (created_at, id)`
    - `studio_inquiries_lower_email_created_idx` functional index on `(lower(email), created_at)` (backs the 24h per-recipient confirmation email cap).
  - DB `CHECK` constraints mirroring Zod/service invariants:
    - `studio_inquiries_contact_phone_check`: `preferred_contact_method = 'email' OR (phone IS NOT NULL AND length(trim(phone)) > 0)`
    - `studio_inquiries_newsletter_consent_check`: `(newsletter_opt_in = false AND newsletter_consent_text_version IS NULL AND newsletter_policy_version IS NULL) OR (newsletter_opt_in = true AND newsletter_consent_text_version IS NOT NULL AND newsletter_policy_version IS NOT NULL)`
    - `studio_inquiries_services_nonempty_check`: `jsonb_typeof(services) = 'array' AND jsonb_array_length(services) >= 1`
    - `studio_inquiries_status_check`: `status IN ('new', 'contacted', 'demo_scheduled', 'booked', 'archived')`
- Generate migration exclusively via `bun run --filter @snc/api db:generate` (never hand-written SQL/journal).

#### API service, email, config, and routes (`apps/api/`)
- **`apps/api/src/config.ts`**: Add `STUDIO_FREE_DEMO_ENABLED: booleanFlag` (defaults to `true`). Thread `STUDIO_FREE_DEMO_ENABLED` through `.env.example`, `.forgejo/workflows/deploy-demo.yml`, and `.forgejo/workflows/deploy-prod.yml`.
- **`apps/api/src/email/send.ts`**:
  - Add optional `replyTo?: string` to `SendEmailOptions` and pass it to `transporter.sendMail`.
  - **Sanitize all logging to prevent PII leakage:**
    - In the `.test`-domain skip branch, log `{ event: "email_skipped_reserved_domain" }` at `info` (never log `opts.to`).
    - In the transport `catch` block, log only non-PII error metadata (`errorCode`, `responseCode`, `command` when present on the error object) — **never** `error.message` (which nodemailer routinely populates with the rejected recipient address) and never `opts.to`.
- **`apps/api/src/email/templates.ts`**: Remove `formatInquiryEmail`. Add centralized copy constants and two pure formatters:
  - `formatStudioInquiryNotificationEmail(inquiry, inboxUrl)` — HTML-escaped via `escapeHtml` + plain text, listing all submitted fields, newsletter opt-in flag, and direct link to `inboxUrl` (sent only to the trusted internal studio inbox).
  - `formatStudioInquiryConfirmationEmail(services)` — **abuse-hardened fixed static template + enumerated `STUDIO_INQUIRY_SERVICE_LABELS` only** (zero echoed user-supplied free text — no `name`, `bandOrProjectName`, `projectDetails`, or `musicLinks` — preventing third-party phishing/spam relay via unauthenticated submissions).
- **`apps/api/src/services/studio-inquiries.ts`** (no Hono imports; `Result<T, AppError>`; behavioral-contract JSDoc on every export):
  - Constant `STUDIO_CONFIRMATION_CAP_24H = 2` (max submitter confirmation emails per `lower(email)` in a rolling 24-hour window).
  - `submitStudioInquiry(input, logger)`:
    1. If `input.contactRef?.trim()` is non-empty (honeypot tripped), log `{ event: "studio_inquiry_honeypot_dropped" }` at `info` (zero PII) and return `ok({ persisted: false })`.
    2. Normalize optional blank strings → `null`, deduplicate `services`, force `demoInterest = null` when `!config.STUDIO_FREE_DEMO_ENABLED`, and stamp `newsletterConsentTextVersion` + `newsletterPolicyVersion = PRIVACY_POLICY_VERSION` iff `newsletterOptIn === true`.
    3. Insert into `studio_inquiries` (`notifiedAt: null`) and map row → `StudioInquiryRecord`.
    4. Email dispatch after insert (never fails the submission):
       - If `!isEmailConfigured()`, log `warn` `{ event: "studio_inquiry_email_skipped", inquiryId }` (no PII) and return `ok({ persisted: true, inquiry: record })`.
       - Check per-recipient 24h count (`SELECT count(*) FROM studio_inquiries WHERE lower(email) = lower($1) AND created_at >= now() - interval '24 hours'`). If count `> STUDIO_CONFIRMATION_CAP_24H`, suppress the submitter confirmation email and log `{ event: "studio_inquiry_confirmation_suppressed", inquiryId, reason: "recipient_daily_cap" }` at `warn` (inquiry ID only, no email address).
       - Dispatch studio notification (`to: config.STUDIO_INQUIRY_EMAIL ?? config.EMAIL_FROM`, `replyTo: record.email`, `inboxUrl: ${getFrontendBaseUrl()}/studio/inquiries?selected=${record.id}`) and (when under cap) submitter confirmation (`to: record.email`, built strictly from `record.services`) concurrently via `Promise.allSettled`.
       - If the studio notification succeeds, update `studio_inquiries.notifiedAt = new Date()` for `record.id` (best-effort; log warning on update failure without failing the request).
       - For any rejected send in `Promise.allSettled`, log structured `error` `{ event: "studio_inquiry_email_failed", inquiryId, emailKind }` (never logging email addresses, bodies, or raw error messages) and still return `ok({ persisted: true, inquiry: record })`.
  - `listStudioInquiries(query)`: Keyset pagination via `apps/api/src/lib/cursor.ts` (`decodeCursor`, `buildCursorCondition`, `buildPaginatedResponse`) ordered `(createdAt DESC, id DESC)`, optional `status` filter, explicit column selection, `limit + 1`.
  - `getStudioInquiryById(id)`: Returns `ok(record)` or `err(new NotFoundError("Studio inquiry not found"))`.
  - `updateStudioInquiry(id, patch, actorUserId)`: Updates `status` and/or `internalNotes` (last-write-wins explicitly accepted for MVP given small co-op stakeholder concurrency), stamps `updatedBy` and `updatedAt`, returns `ok(record)` or `err(new NotFoundError(...))`.
- **`apps/api/src/routes/studio.routes.ts`** (mounted unconditionally at `/api/studio` in `apps/api/src/app.ts`; replaces `POST /api/studio/inquiry`):
  - `GET /api/studio/config` — public, `200 { freeDemoEnabled }`.
  - `POST /api/studio/inquiries` — public, `inquiryLimiter` (5 req / 60s per IP), `validator("json", CreateStudioInquirySchema)`, delegates to `submitStudioInquiry`, responds `201 { success: true }` (OpenAPI docs with `ERROR_400`, `ERROR_429`).
  - `GET /api/studio/inquiries` — `requireAuth`, `requireRole("stakeholder", "admin")`, `validator("query", ListStudioInquiriesQuerySchema)`, `200 { items, nextCursor }` (`ERROR_400`, `ERROR_401`, `ERROR_403`).
  - `GET /api/studio/inquiries/:id` — `requireAuth`, `requireRole("stakeholder", "admin")`, `validator("param", IdParam)`, `200 { inquiry }` (`ERROR_400`, `ERROR_401`, `ERROR_403`, `ERROR_404`).
  - `PATCH /api/studio/inquiries/:id` — `requireAuth`, `requireRole("stakeholder", "admin")`, `validator("param", IdParam)`, `validator("json", UpdateStudioInquirySchema)`, `200 { inquiry }` (`ERROR_400`, `ERROR_401`, `ERROR_403`, `ERROR_404`).

#### Web routes, components, and styling (`apps/web/`)
- **`apps/web/src/lib/route-voice/route-voice.tsx`**: Match `normalizedPathname === "/studio" || normalizedPathname.startsWith("/studio/")` → `"studio"` so `/studio/inquire` and `/studio/inquiries` receive Studio voice tokens.
- **`apps/web/src/components/studio/studio-inquiry-copy.ts`**: Centralized visitor-facing copy constants.
- **`apps/web/src/routes/studio_.inquire.tsx`** + `studio-inquire.module.css`:
  - Public breakout route (always on, independent of `booking`).
  - `loader` fetches `/api/studio/config` via `fetchApiServer` (fallback `{ freeDemoEnabled: true }`).
  - `head()` defines title, description, OG metadata, and absolute canonical `${siteUrl}/studio/inquire`.
  - Renders single `<h1>`, intro copy from `studio-inquiry-copy.ts`, and `<StudioInquiryForm freeDemoEnabled={loaderData.freeDemoEnabled} headingLevel="h2" />`.
- **`apps/web/src/components/studio/studio-inquiry-form.tsx`** + `.module.css`:
  - Upgraded three-section form (`About You`, `Your Project`, `Free Demo & Staying in Touch`) posting to `POST /api/studio/inquiries`; remains compatible when embedded in `/studio` (`freeDemoEnabled = true` default).
  - Client validation via `zod/mini` only (enforced by `web-zod-mini`); native `<fieldset>`/`<legend>`, `<label htmlFor>`, `<input>`, `<select>`, `<textarea>`, `aria-describedby`, `role="alert"`, `role="status"`.
  - Hidden non-semantic honeypot input (`name="contactRef"`, `aria-hidden="true"`, `tabIndex={-1}`, `autoComplete="off"`, visually hidden off-screen via CSS module).
  - Conditional phone requirement when `preferredContactMethod` is `"phone"` or `"sms"`.
  - Newsletter checkbox renders `CONSENT_TEXT_REGISTRY[CURRENT_STUDIO_NEWSLETTER_CONSENT_TEXT_VERSION]` with underlined `<Link to="/privacy">` and sends `newsletterConsentTextVersion` when checked.
  - Strict semantic `var(--token-name)` styling (`color-leaks.test.ts` clean): **STATE** tokens for focus/error/success/selected controls, **IDENTITY** tokens (`--color-accent`, `--color-on-accent`, `--color-link`) for primary submit button and prose privacy link.
- **`apps/web/src/routes/studio_.inquiries.tsx`** + `apps/web/src/components/studio/studio-inquiries-inbox.tsx` + `.module.css`:
  - `beforeLoad` checks `fetchAuthStateServer()`; guests redirect to login via `buildLoginRedirect`, non-`stakeholder`/non-`admin` users throw `AccessDeniedError`.
  - `validateSearch` parses optional `selected` (UUID string) and `status` (`StudioInquiryStatus`).
  - Split list + detail layout (stacks vertically on mobile) with status filter pills (`All`, `New`, `Contacted`, `Demo Scheduled`, `Booked`, `Archived`), newest-first cursor-paginated list, and detail view (fetches `GET /api/studio/inquiries/:id` when `?selected=<id>` is not on the first page).
  - Renders music links via `parseMusicLinks`: validated `http(s)` URLs as `<a target="_blank" rel="noopener noreferrer">`, all other text as plain text. Displays a subtle status indicator when `notifiedAt === null` so stakeholders can tell if SMTP notification failed/was skipped.
  - Triage form (`status` select + `internalNotes` textarea + Save calling `PATCH /api/studio/inquiries/:id`) with accessible confirmation/error state.
- **`apps/web/src/config/auth-menu-items.ts`**: Add `{ key: "studio-inquiries", to: "/studio/inquiries", label: "Studio Inquiries", icon: Inbox }` inside the `stakeholder || admin` block alongside `"Files"`.

#### Standing docs (`docs/`)
- **`docs/feature-flags.md`**: Remove `if (features.booking) app.route("/api/studio", studioRoutes);` from the line 17 snippet and remove `/api/studio/inquiry` from the line 30 `booking` flag row; document that `/api/studio/*`, `/studio/inquire`, and `/studio/inquiries` are always mounted while `/studio` marketing placeholder and `/settings/bookings` + `/api/bookings/*` stay behind `booking`.
- **`docs/auth.md`**: Update line 85 rate-limit table entry from `POST /api/studio/inquiry` to `POST /api/studio/inquiries`.

---

### 3. Ownership, trust boundaries, and failure modes

- **Public write surface (`POST /api/studio/inquiries`):** Untrusted input; strict Zod schema allowlist (no raw payload storage), IP rate limiter (5 req / 60s), non-semantic honeypot (`contactRef`) silent drop before DB write or email send. No account creation; no SSRF (music links are never fetched server-side).
- **Email abuse & spam-relay prevention:** Submitter confirmation email contains zero user-supplied free text (fixed static template + enumerated service labels only) and is capped at 2 sends per `lower(email)` per 24h (backed by functional index). Over-cap leads are still persisted and still notify the studio team, while the confirmation email is suppressed.
- **Stakeholder read/write surface (`/api/studio/inquiries*` and `/studio/inquiries`):** Org-role gated (`requireAuth` + `requireRole("stakeholder", "admin")` on API; `beforeLoad` on web). Regular authenticated members, creator-only users, and guests are denied (`401`/`403`).
- **XSS / HTML injection:** Every user field in studio notification HTML emails passes through `escapeHtml`; music links in the stakeholder inbox pass through `parseMusicLinks` rejecting any scheme outside `http:`/`https:`.
- **Zero PII in logs:** Both `studio-inquiries.ts` and `apps/api/src/email/send.ts` log only non-PII structured identifiers (`inquiryId`, `event`, `emailKind`, `errorCode`, `responseCode`, `command`); never log email addresses, phone numbers, messages, email bodies, or raw nodemailer `error.message`.
- **Failure modes & concurrency:**
  - *SMTP unconfigured or transient SMTP outage:* Lead is already committed in `studio_inquiries` (`notifiedAt: null`); failure is logged per email kind (`Promise.allSettled`) and the visitor still receives `201 { success: true }`. Stakeholders see `notifiedAt === null` in `/studio/inquiries`; async pg-boss retry is intentionally deferred out of MVP.
  - *Free-demo promo turned off while a visitor has the form open:* API silently clears `demoInterest` to `null` and persists the rest of the inquiry cleanly.
  - *Concurrent stakeholder triage edits:* Last-write-wins on `status` and `internalNotes` is accepted for MVP given small co-op team size.
  - *Deep-linked `?selected=<id>` missing or on a later page:* Inbox calls `GET /api/studio/inquiries/:id`; if `404`, displays a non-fatal "Inquiry not found" banner while keeping the list usable.
  - *Invalid cursor or malformed UUID:* Returns `400` via `decodeCursor` / `IdParam`.

---

### 4. Decomposition

No child items required. The shared schema, single new table (`studio_inquiries`), service/routes, and two web views share one tightly coupled contract and deliver cleanly as a single vertical feature in `implementing` (claiming **A1–A6** directly). The post-delivery human copy pass, `/privacy` retention/deletion copy update, and live SMTP check are tracked separately as operator task `x10hvbyq` (`depends_on: 0rtgd4b6@done`).

---

### 5. Verification strategy

- **Shared unit tests (`packages/shared/tests/studio.test.ts`):**
  - Validates A1/A2 schema rules: multi-select service dedup & empty rejection, conditional phone requirement for `phone`/`sms` vs optional for `email`, newsletter opt-in requiring matching `CURRENT_STUDIO_NEWSLETTER_CONSENT_TEXT_VERSION`, non-semantic honeypot `contactRef` acceptance, and `parseMusicLinks` accepting `http(s)` URLs while refusing `javascript:`/`data:` schemes.
- **Email transport & template unit tests (`apps/api/tests/email/send.test.ts` & `apps/api/tests/email/templates.test.ts`):**
  - `send.test.ts`: proves `sendEmail` forwards `replyTo`, never logs `to` on `.test`-domain skip, and never logs recipient email addresses when nodemailer rejects with an `error.message` containing an address (logging only `errorCode`/`responseCode`/`command`).
  - `templates.test.ts`: proves HTML escaping in `formatStudioInquiryNotificationEmail` and verifies `formatStudioInquiryConfirmationEmail` contains only fixed copy + enumerated service labels (zero echoed free text).
- **API route & service unit tests (`apps/api/tests/routes/studio.routes.test.ts` & `apps/api/tests/services/studio-inquiries.test.ts`):**
  - Covers A2/A3/A5: happy-path persistence + concurrent notification & confirmation dispatch (`Promise.allSettled`) + `notifiedAt` stamping, SMTP-unconfigured and SMTP-failure resilience (lead still persisted with `notifiedAt: null`, `201` returned, structured log without PII), per-recipient 24h confirmation cap suppressing confirmation while still persisting & notifying studio, `contactRef` honeypot silent drop (`201 { success: true }`, zero DB insert, zero emails), `STUDIO_FREE_DEMO_ENABLED=false` stripping `demoInterest`, and `GET /api/studio/config`.
- **API real-Postgres integration tests (`apps/api/tests/integration/studio-inquiries.test.ts`):**
  - Covers A2/A4/A6 against real PostgreSQL: migration + `CHECK` constraints (contact-phone, newsletter-consent pair, non-empty services, status enum) + `lower(email)` index behavior on 24h cap, `POST /api/studio/inquiries` mounted even when `features.booking === false`, keyset pagination & status filtering on `GET /api/studio/inquiries`, `GET`/`PATCH /api/studio/inquiries/:id` persisting `status`, `internalNotes`, and `updatedBy`, `404` on unknown UUID, and **explicit per-route authz refusal tests** asserting `401` (unauthenticated) and `403` (ordinary authenticated user without `stakeholder`/`admin`) on **each** of `GET /api/studio/inquiries`, `GET /api/studio/inquiries/:id`, and `PATCH /api/studio/inquiries/:id`, while both `stakeholder` and `admin` succeed.
- **Web unit tests (`apps/web/tests/unit/`):**
  - `components/studio/studio-inquiry-form.test.tsx`: covers A1/A5 — three-section rendering, multi-select services validation, conditional phone error when switching to `phone`/`sms`, newsletter consent checkbox wiring `CONSENT_TEXT_REGISTRY`, hiding free-demo when `freeDemoEnabled={false}`, posting to `/api/studio/inquiries`, and accessible error/success announcements.
  - `components/studio/studio-inquiries-inbox.test.tsx`: covers A4 — status filtering, split list/detail display, `notifiedAt === null` indicator, safe link rendering (no `javascript:` links), status + internal notes update via `PATCH`, and `?selected` deep-link fetch.
  - `lib/route-voice.test.tsx`: asserts `/studio/inquire` and `/studio/inquiries` resolve to `"studio"` voice.
  - `styles/color-leaks.test.ts`: confirms zero raw colors in new CSS modules/TSX.
- **Required NextUp checks entering `done`:** `tests`, `platform-lint`, `migrations`, `integration`, `doc-links`, `stage-isolation`, plus cross-family `review:design` and `review:closing`.
