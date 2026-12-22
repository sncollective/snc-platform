# Platform User Stories

Standing catalog of user-visible promises and journeys across the S/NC platform, organized by persona.
Use this document as a product map and as a `stories` pin for exploratory QA sweeps and probes.

Each story notes its **Availability** under the current feature-flag and external-service posture (see
[Direction](direction.md) and [Feature Flags](feature-flags.md)):

- **Active** — unconditionally mounted and expected to work end-to-end in staging and production.
- **Active + external prereq** — UI/API flow works hermetically, while final live delivery needs external
  credentials or infrastructure (live SMTP relay, Bandsintown key, RTMP encoder, Twitch/YouTube, Seafile,
  or private photo-treatment worker).
- **Flagged** — gated behind a feature flag; when the flag is off, the promise is graceful gating with zero
  broken nav or 5xx/unhandled errors.

---

## 1. Public Visitor & Fan

| ID | Story | Primary routes | Availability | User-visible promise |
| --- | --- | --- | --- | --- |
| **US-01** | Orient on the public site | `/`, `/privacy`, `/emissions` | Active | First-time visitors understand what S/NC is, navigate cleanly on desktop and mobile in light and dark themes, see no broken links/images or footer overlap, and see clean `404` pages (never `500`) on unknown paths. |
| **US-02** | Browse creators & open a creator profile | `/creators`, `/creators/:handle` | Active | Visitors toggle Grid/List views without hydration flicker, open a creator's profile via handle or ID, see bio, published content, upcoming shows, social links, a `"Press Kit"` link when enabled, and a `"Live Now"` banner linking to `/live?channel=<id>` when streaming — with zero 401/503 API errors. |
| **US-03** | Browse the content feed & view a post | `/feed`, `/content/:creatorSlug/:contentSlug`, `/content/:contentId` | Active | Visitors filter the public feed by type (video, audio, written), paginate with `"Load more"`, open public posts to read or play media, see a clear locked view for subscriber-only content, and get a clean `404` for unknown slugs. |
| **US-04** | Read a creator's Press Kit (EPK) & download PDFs | `/creators/:handle/press`, `/creators/:handle/press/releases/:releaseSlug` | Active | Journalists, bookers, and fans view an enabled Press Kit with readable hero/photo credits in light and dark themes, bio, members, highlights, gallery, listening links, Live Dates, release one-sheets, and working PDF exports (`application/pdf`). Disabled or unknown handles return a clean `404`. |
| **US-05** | Follow an artist from a live show (`/join`) | `/join/:handle` | Active + external prereq (SMTP) | Concertgoers scan a QR code and join via email + OTP with explicit consent wording linked to `/privacy`. Signed-in verified fans see one-tap follow; signed-in unverified fans get an actionable resend-verification notice; returning followers see an already-following state with notification-preference and profile links. |
| **US-06** | Watch S/NC TV & creator live streams | `/live`, `/live?channel=<id>` | Active + external prereq (live RTMP) | Viewers see honest 3-state airing status (`live` creator takeover, `scheduled` 24/7 playout, or `offline`), switch between channels, watch continuous playout without reload flashes, and see live chat / viewer presence on live streams (and scheduled chat state during scheduled playout). |
| **US-07** | Opt out of marketing email in one click | `/unsubscribe`, `POST /api/email/unsubscribe` | Active + external prereq (SMTP) | Marketing emails carry RFC 8058 `List-Unsubscribe` headers and a plain footer link; `/unsubscribe` confirms opt-out without sign-in for valid tokens and shows clear accessible error states for missing, malformed, or expired tokens. |
| **US-08** | Learn about S/NC Studio & submit an inquiry | `/studio`, `/studio/inquire` | Active + external prereq (SMTP) | Prospective recording, audio/podcast, and live field-recording clients reach `/studio` from the main nav, navigate to `/studio/inquire`, get clear field validation, submit an inquiry, see confirmation UI, and receive confirmation email when SMTP is configured. |
| **US-09** | Calendar & projects access (stakeholder-only; public calendar planned) | `/governance/calendar`, `/governance/projects` (`/calendar`, `/projects`, `/projects/:projectSlug` redirect) | Active | `/calendar`, `/projects`, and `/projects/:projectSlug` redirect (`301`) to the stakeholder-only `/governance/calendar` and `/governance/projects` surfaces (guests redirect to sign in; non-stakeholders receive `403` Access Denied). Public visitors currently see upcoming shows and public events in Landing *Coming Up* (`GET /api/events/upcoming`); a unified public + role-scoped calendar is planned. |

---

## 2. Signed-in Fan / Member Account

| ID | Story | Primary routes | Availability | User-visible promise |
| --- | --- | --- | --- | --- |
| **US-10** | Register, sign in, reset password & stay signed in | `/register`, `/login`, `/forgot-password` | Active + external prereq (SMTP) | Visitors create an account, sign in/out, request a password reset, and retain session state cleanly across full page reloads without console errors. |
| **US-11** | Accept an invitation | `/invite/:token` | Active + external prereq (SMTP) | Invited members open an invite link to join S/NC or a creator team; expired, already-used, or malformed tokens fail gracefully with clear guidance. |
| **US-12** | Manage account & notification preferences | `/settings`, `/settings/notifications` | Active | Signed-in users update profile/account settings, follow or unfollow creators from profile pages, and toggle email notification preferences with human-readable event labels that persist across reloads. |
| **US-13** | Enforce role & team access boundaries | `/studio/inquiries`, `/creators/:id/manage/*`, `/admin/*`, `/governance/*` | Active | Unauthenticated visitors are redirected/challenged to sign in, and signed-in users without the required role or creator membership see a clean `403` Access Denied page (never a `500` crash) while underlying API endpoints return `401`/`403`/`404`. |

---

## 3. Creator / Band Team Member (`owner` / `editor` / `viewer`)

| ID | Story | Primary routes | Availability | User-visible promise |
| --- | --- | --- | --- | --- |
| **US-14** | Navigate the Creator Manage console | `/creators/:id/manage` | Active | Authorized team members and admins see a `"Manage"` link on their creator profile (hidden from non-member stakeholders) and navigate Overview, Content, Library, Photo studio, Calendar, Projects, Streaming, Join page, Press page, Settings, and Members across desktop sidebar and mobile chip bar (with unused `Programming` hidden from nav). |
| **US-15** | Edit creator profile & manage team members | `/creators/:id/manage/settings`, `/creators/:id/manage/members` | Active | Owners/editors update display name, bio, handle, avatar, banner, brand color, and social links; owners manage team member roles while the last owner cannot be demoted or removed. |
| **US-16** | Upload media & publish content | `/creators/:id/manage/library`, `/creators/:id/manage/content`, `/creators/:id/manage/content/:contentId` | Active | Creators upload media to their library (resumable tusd upload to Garage S3), create draft/published video, audio, or written posts, edit existing items, filter by type, and see transcode/processing state clearly. |
| **US-17** | Treat photos in Creator Photo Studio | `/creators/:id/manage/photos` | Active + external prereq (photo worker) | Creators select library photos, apply deterministic printmaking/dithering recipes and palettes, refine cutouts in the subject picker, export composable raster/SVG assets, and attach treated images directly into their Press Kit without clobbering unsaved press drafts. |
| **US-18** | Author & publish a Press Kit (EPK) | `/creators/:id/manage/press` | Active | Creators edit press drafts (bio, members, highlights, gallery, listening links, contact info, release one-sheets), discard drafts or publish/unpublish cleanly, immediately controlling public `/creators/:handle/press` availability and the `"Press Kit"` profile link. |
| **US-19** | Sync upcoming shows from Bandsintown | `/creators/:id/manage/calendar` | Active + external prereq (Bandsintown key) | Creators connect their Bandsintown artist (URL, ID, or name + optional encrypted per-artist API key), trigger manual sync (respecting cooldown), or disconnect; synced shows appear with venue-local dates on Press Live Dates, the creator profile, and Landing *Coming Up*. |
| **US-20** | Configure the live-show Join page | `/creators/:id/manage/join` | Active | Creators customize `/join/:handle` incentive text and explainer/subscribe toggles, and copy/share their join URL for show QR codes. |
| **US-21** | Go live & manage creator simulcasts | `/creators/:id/manage/streaming` | Active + external prereq (OBS / Twitch / YouTube) | Creators generate/rotate a stream key with separated RTMP Server URL and masked per-creator OBS Stream Key (`creator-<id>?key=...`), and add/edit/toggle Twitch, YouTube, or public RTMP simulcast destinations (internal/SSRF URLs rejected). Going live activates the creator's channel without hijacking `S/NC TV` unless opted in. |
| **US-22** | Organize creator projects | `/creators/:id/manage/projects`, `/creators/:id/manage/projects/:projectSlug` | Active | Creator team members create, view, and update creator-scoped projects and tasks. |

---

## 4. Co-op Stakeholder & Governance Member

| ID | Story | Primary routes | Availability | User-visible promise |
| --- | --- | --- | --- | --- |
| **US-23** | Triage S/NC Studio inquiries | `/studio/inquiries` | Active | Stakeholders and admins browse incoming `/studio/inquire` submissions, filter/paginate cleanly, open inquiry details, and track triage status. |
| **US-24** | Use member dashboard & governance workspace | `/dashboard`, `/governance`, `/governance/calendar`, `/governance/projects`, `/governance/projects/:projectSlug` | Active | Co-op members land on their dashboard, manage shared governance calendar events and task checklists (including Timeline view updates), and collaborate on governance projects. |
| **US-25** | Sign into shared files via S/NC SSO | OAuth / OIDC provider endpoints | Active + external prereq (Seafile) | Co-op members authenticate to Seafile using their S/NC account through the Better Auth OAuth provider (see [Auth](auth.md)). |

---

## 5. Platform Admin & Broadcast Editor

| ID | Story | Primary routes | Availability | User-visible promise |
| --- | --- | --- | --- | --- |
| **US-26** | Manage platform users & creators | `/admin`, `/admin/creators` | Active | Admins view platform overview, paginate and search users, assign/revoke roles, and create or archive creator profiles (archiving a carried creator clears carry cleanly). |
| **US-27** | Curate S/NC TV playout & opt-in live carry | `/admin/playout` | Active | Broadcast editors see `S/NC TV` status alongside its configured fallback playout channel, manage curated station content pools, playout queues, uploads, and skip/reorder controls, create/delete non-core playout channels (while core fallback channels are locked from deletion in both UI and API), and select which creator (or `"None"`) is opted in to be carried on `S/NC TV` — with live-carry lock protection and fail-closed force-clear confirmation when a carried creator is live. |
| **US-28** | Configure platform simulcast destinations | `/admin/simulcast` | Active + external prereq (Twitch / YouTube) | Admins manage platform-level simulcast destinations scoped exclusively to the broadcast output stream (never leaking onto uncarried creator streams). |

---

## 6. Feature-Flagged Domains (Gated Off in Soft Launch)

| ID | Story | Primary routes | Flag | User-visible promise |
| --- | --- | --- | --- | --- |
| **US-29** | Platform & creator subscriptions | `/pricing`, `/checkout/success`, `/checkout/cancel`, `/settings/subscriptions` | `subscription` | When OFF: `/pricing` renders Coming Soon with the mailing-list signup beneath it, checkout/settings routes redirect cleanly to `/` (except for Founder Supporters, who keep `/settings/subscriptions` and a Founder checkout's confirmation page), and nav/landing/account hide subscription CTAs. When ON: fans subscribe via Stripe Checkout and unlock subscriber-only content; while the Founder runtime switch is on, `/pricing` and Home offer the pay-what-you-want Founder subscription instead of the fixed plans. |
| **US-30** | Cooperative & creator merch storefront | `/merch`, `/merch/:handle` | `merch` | When OFF: `/merch` renders Coming Soon, nav reflects gated state, and creator profiles make zero `/api/merch` calls. When ON: visitors browse and open creator merch products. |
| **US-31** | Authenticated Studio booking (Phase 2) | `/settings/bookings` (and `/studio` booking flow) | `booking` | When OFF: `/settings/bookings` redirects to `/` while `/studio` and `/studio/inquire` remain reachable for client inquiries. When ON: authenticated users book studio services directly. |
| **US-32** | ActivityPub federation discovery | `/.well-known/*`, `/ap/*`, creator Fediverse UI | `federation` | When OFF: federation endpoints return `404` and Fediverse follow UI stays hidden on creator profiles. When ON: creators expose Fediverse handles and follow dialogs. |

---

## Coverage Snapshot (Automated E2E vs. Exploratory QA)

| Area | Stories | Automated Playwright E2E | Cold Exploratory QA |
| --- | --- | --- | --- |
| Public soft-launch & discovery | US-01 – US-05, US-07, US-08, US-13 | Strong (`landing`, `navigation`, `creator-profile`, `creator-press-kit`, `join-follower`, `studio-inquiry`, `content-feed`, `content-detail`, `auth-guards`, `accessibility`, `brand-voice-typography`) | Audited pre-Tier-B; re-verification helpful for post-sweep fixes (`Press Kit` link, `/join` returning state, `"Live Now"` banner) |
| Live streaming & S/NC TV | US-06, US-21, US-27, US-28 | Partial (`live-streaming`, `creator-channel-*`, `creator-programming*`; no E2E yet for `/admin/playout` opt-in carry UI or `/admin/simulcast` UI) | **Not yet audited** under the `qa` workflow |
| Authenticated Creator Manage | US-14 – US-20, US-22 | Partial (`creator-manage`, `content-manage`, `creator-manage-press-photos`; light coverage for Library, Settings, Members, Press editor mutations, Calendar/Bandsintown UI, Join config, Projects) | **Not yet audited** as an authenticated creator team member |
| Auth, Settings, Calendar, Governance & Admin | US-09 – US-12, US-23 – US-26 | Partial (`auth-flow`, `settings`, `calendar`, `admin-roles`, `studio-inquiry`, `invite`; no E2E yet for `/dashboard`, `/governance/*`, `/projects/*`, `/forgot-password`, `/admin/creators`) | **Not yet audited** under the `qa` workflow |
| Feature-flagged domains | US-29 – US-32 | Gated-off behavior covered (`feature-gates`, `creator-profile`) | Gated-off posture verified in soft-launch sweep |
