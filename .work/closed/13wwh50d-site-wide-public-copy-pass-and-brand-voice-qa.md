---
id: "13wwh50d-site-wide-public-copy-pass-and-brand-voice-qa"
title: "Site-wide public copy pass and brand-voice QA"
created: "2026-12-17T17:21:25Z"
updated: "2026-12-20T21:38:23Z"
workflow: "operator"
stage: "done"
kind: "task"
---
## What

Walk through all public-facing surfaces, standing copy, fan-capture flows, and outbound emails with stakeholders to replace agent-drafted / placeholder copy with human-authored S/NC voice and resolve minor brand inconsistencies.

### 1. Mission & editorial surfaces (highest stakeholder opinion)

- **Landing page hero (`/`)** — `apps/web/src/components/landing/hero-section.tsx`
  - Normal state: *"We boost the signal — and cut through the noise."* + *"A cooperatively-owned media organization. A federation of services and platforms for creators, owned and governed by the people who run them."*
  - Under-construction state (`FEATURE_SUBSCRIPTION=false`): *"We're building something different: A cooperatively-owned media platform for creators. Stay tuned."* + `"Coming Soon"` badge.
  - **Round 1 decisions (2026-12-20):** Drop/rewrite *"We boost the signal — and cut through the noise."* (too agentic). Lose em dashes. Use *"creator cooperative"* phrasing (don't repeat "collective" next to "Signal to Noise Collective") grounded in actual services (recording, mixing, mastering, videography/editing, photography, press, booking, vinyl production, soon merch). Soft-launch hero needs a dedicated platform-updates CTA (collective's editorial/zine surface underneath creators, capturing email + contact preferences).
- **Emissions stance page (`/emissions`)** — `apps/web/src/routes/emissions.tsx`
  - Always-on public page explicitly carrying draft notice (*"Draft copy — final wording pending the co-op's writing pass."*) across three stance sections (*Why we track*, *Why the ledger isn't published yet*, *What we commit to in the meantime*). Remove the draft marker once ratified.
  - **UAT & Round 1 decisions (2026-12-20):** Cut the middle *"We built a first ledger and took it down..."* section completely; keep the page with human-dictated copy from takeaway writing brief (`brief-emissions-copy.md`). Align `FEATURE_LABELS.emissions`.
- **Privacy policy (`/privacy`)** — `apps/web/src/routes/privacy.tsx`
  - Explicitly marked *"Placeholder — operator-supplied content pending."* Linked by live consent checkboxes on `/join/$handle` and `/studio/inquire`. Bump `PRIVACY_POLICY_VERSION` in `packages/shared/src/consent.ts` when replacing the placeholder text.
  - **Round 1 decisions (2026-12-20):** Add `/privacy` link to the global footer (`yes`). Human-dictated copy to follow takeaway writing brief (`brief-privacy-copy.md`) covering accounts, follows/updates, and studio inquiries.
- **Live-show fan capture & "What is S/NC?" explainer (`/join/$handle`)** — `apps/web/src/routes/join/$handle.tsx`
  - High-visibility QR flow scanned at shows. Review: *"You're in! 🎉"*, merch-desk callout, notification labels (*"Email me when the band goes live"* — assumes creator is a band), and the co-op explainer (*"This band publishes on S/NC, a cooperative platform. Subscribing lets S/NC pick up artists like this one as a label and help produce their work — you support the band through the co-op."*).
  - **Round 2 decisions (2026-12-20):** Drop the `🎉` emoji; use `"this creator"` instead of `"the band"`; `"What is S/NC?"` explainer moved to takeaway writing brief (`brief-join-and-subscriptions-copy.md`). **Follow-up feature scope surfaced:** dovetail `/join/:handle` into an optional general S/NC mailing-list checkbox, notification cadence/volume preference, email vs SMS contact preference, and social-follow links for visitors who don't want another platform account.
- **S/NC Studio surfaces (cross-referenced, tracked separately)**
  - Intake form (`/studio/inquire`, `apps/web/src/components/studio/studio-inquiry-copy.ts`) and inquiry emails (`apps/api/src/email/templates.ts`) — tracked in `x10hvbyq`.
  - Marketing page (`/studio`, `apps/web/src/components/studio/{studio-hero,studio-service-section,studio-equipment}.tsx`) — placeholder rates/services/gear, gated behind `booking`, tracked in backlog `rzec0bke`.

### 2. Product pages, empty states & Coming Soon interstitials (editorial glow-up)

- **Landing page sections (`/`)** — `apps/web/src/components/landing/{whats-on,coming-up,featured-creators,recent-content,landing-pricing}.tsx`
  - Section headings (*What's On*, *Coming Up*, *Fresh Drops*, *Creators*, *Get Access to Everything*) and empty states (*"No creators yet — be the first!"*, *"No content yet — check back soon!"*, *"No upcoming events — stay tuned!"*, *"Plans coming soon!"*).
  - **Round 2 decisions (2026-12-20):** Keep most section headings; rewrite *"Get Access to Everything"* to honest startup-phase patronage/support framing (`brief-join-and-subscriptions-copy.md`); calm/de-exclaim empty states across landing and discovery listings.
- **Feature-flag Coming Soon cards & labels** — `packages/shared/src/features.ts` (`FEATURE_LABELS`) and `apps/web/src/components/coming-soon/coming-soon.tsx`
  - Check contradictions/drift: `booking` still lists *"practice space, and venue hire"*; `emissions` still says *"tracked, reduced, and offset"* (contradicting `/emissions`'s anti-offset-arithmetic stance).
  - **Round 2 decisions (2026-12-20):** Remove all remaining practice space / venue hire / venue rental references across `FEATURE_LABELS.booking` and `/studio` components in favor of actual offered services. Update `federation` label to *"Discover S/NC creators on the Fediverse via ActivityPub."* Align `subscription` label with honest startup-phase support framing.
- **S/NC TV / Live (`/live`)** — `apps/web/src/routes/live.tsx`
  - Offline heading/copy (*"Nothing live right now"*) and notify-when-live messaging.
- **Discovery listings (`/feed`, `/creators`, `/merch`)** — `apps/web/src/routes/feed.tsx`, `apps/web/src/routes/creators/index.tsx`, `apps/web/src/routes/merch/index.tsx`
  - Generic headings (*"Content Feed"*) and bare empty states (*"No content found."*, *"No creators found."*, *"No products found."* / *"Merch coming soon."*).
- **Subscriptions, paywall CTAs & checkout (`/pricing`, `/checkout/success`, `/checkout/cancel`)** — `apps/web/src/routes/pricing.tsx`, `apps/web/src/components/content/subscribe-cta.tsx`, `apps/web/src/routes/checkout/{success,cancel}.tsx`
  - *"Platform Subscription — Get access to all content from every creator on S/NC."*, *"Subscribe to watch / listen / read"*, checkout status pages.
- **Auth, invite acceptance & error pages** — `apps/web/src/routes/{login,register,forgot-password}.tsx`, `apps/web/src/routes/invite/$token.tsx`, `apps/web/src/routes/__root.tsx`, `apps/web/src/components/error/route-error-boundary.tsx`.

### 3. Outbound visitor & artist emails + consent checkboxes

- **Consent checkbox registry** — `packages/shared/src/consent.ts` (`join-email-contact-v1`, `notify-email-contact-v1`, `studio-newsletter-v1`). Note: bump version keys rather than mutating existing entries so historical consent logs stay accurate.
- **Creator & team invite emails** — `apps/api/src/email/templates/invite.ts` (first touchpoint for newly invited artists and collaborators).
- **Follower notification emails** — `apps/api/src/email/templates/{go-live,channel-go-live,new-content}.ts`.
- **Auth emails (OTP, password reset, email verification)** — `apps/api/src/auth/auth.ts`.

### 4. Global chrome, SEO metadata & brand consistency catches

- **Co-op terminology consistency across one visit:**
  - Landing SEO meta (`apps/web/src/routes/index.tsx`): *"A multi-stakeholder platform cooperative for media production and distribution."*
  - Landing hero (`apps/web/src/components/landing/hero-section.tsx`): *"A cooperatively-owned media organization."*
  - Global footer (`apps/web/src/components/layout/footer.tsx`): *"S/NC — A worker-cooperative platform"* (also currently has no `/privacy` link).
- **Canonical domain consistency:** `apps/web/src/routes/__root.tsx` defaults to `https://s-nc.org`, whereas `index`, `live`, `pricing`, `emissions`, `studio`, `studio_.inquire`, `creators`, and `merch` hardcode `https://snc.coop/...`. Confirm canonical public domain during QA.

## Resolution

Completed 2026-12-20 across Rounds 1–3 and Kevin Cook's unified markup sheet (`snc-copy-pass-markup.md`):

- **Brand, footer, SEO & canonicals:** Aligned canonical domain to `https://s-nc.org` across all public routes, added `/privacy` to the global footer with tagline `"S/NC - Signal to Noise Collective"`, updated landing SEO meta, and removed *"We boost the signal — and cut through the noise."* + em dashes.
- **Emissions (`/emissions`):** Replaced draft copy and removed the draft notice with Kevin Cook's signed statement (cutting the retracted-ledger paragraph, linking to `https://www.audiodromevinyl.com/our-philosophy`, and updating `FEATURE_LABELS.emissions` to `"Our carbon footprint commitments and ledger."`).
- **Privacy Policy (`/privacy`):** Replaced placeholder copy with Kevin Cook's signed policy naming `admin@s-nc.org`, documenting strictly-necessary session cookies and stored surfaces (accounts, follows, studio inquiries, Stripe/Shopify, logs), and bumped `PRIVACY_POLICY_VERSION` to `2026-12-20`.
- **Fan capture (`/join/$handle`), Subscriptions & Empty States:** Dropped `🎉`, replaced `"the band"` with `"this creator"`, replaced `"What is S/NC?"` with Kevin's approved copy, reframed `"Get Access to Everything"` → `"Support the Collective"` with honest startup-phase patronage copy, removed all practice-space/venue references, updated Federation to `"on the Fediverse via ActivityPub"`, and applied calm empty states across landing and discovery listings.
- **Follow-ups parked in backlog:** `dh01frcm` (platform-updates zine signup, `/join` cadence/SMS/social-follow expansion, and Studio inquiry updates → follower account creation), `jhxdg2ap` (Studio inquiry CC/multi-recipient support), and a new privacy data-request form & retention policy spark.

## Done when

- Stakeholders have reviewed each relevant tier above and settled the approved wording (or explicitly deferred any gated/Later surfaces such as `/pricing`, `/merch`, and `/studio`).
- Contradictions (`FEATURE_LABELS.emissions` vs `/emissions`, co-op phrasing across hero/footer/meta, `s-nc.org` vs `snc.coop` canonicals, and `/join/$handle` "band" wording) are decided.
- Follow-up `dev` story/stories (or inline edits) are scoped for the approved copy updates, and `/emissions` draft banner + `/privacy` placeholder notice are scheduled for removal once real text is approved.
