# PCI SAQ A Compliance

Standing runbook for S/NC's card-not-present Stripe integration, its PCI DSS v4.0.1 SAQ A
boundary, payment-page security review, quarterly Approved Scanning Vendor (ASV) scans, and annual
attestation evidence. Complete the onboarding and obtain a passing scan **before enabling live
Stripe monetization**. Stripe, the acquirer, and the applicable payment-brand programme determine
the required validation instrument; this runbook does not turn an integration choice into a
certification.

## Current payment boundary

S/NC uses **Stripe Checkout as a full-page, top-level redirect**, not merchant-hosted card fields:

1. An authenticated browser calls `POST /api/subscriptions/checkout` for a fixed plan or
   `POST /api/subscriptions/founder/checkout` for a Founder contribution. The route and service
   code in `apps/api/src/routes/subscription.routes.ts` and `apps/api/src/services/stripe.ts`
   creates a Checkout Session with Stripe's server-side API and returns only its hosted URL.
2. `navigateExternal()` in `apps/web/src/lib/url.ts` assigns that URL to `window.location.href`.
   The browser leaves S/NC for Stripe's hosted payment page. Stripe, not S/NC, collects the primary
   account number (PAN), CVV, and card expiry.
3. Stripe returns the browser to the S/NC success or cancel URL. A Checkout Session identifier on
   the Founder success URL correlates the return; it is not cardholder data and is not proof of
   payment by itself.
4. Stripe calls `POST /api/webhooks/stripe`. The handler in
   `apps/api/src/routes/webhook.routes.ts` verifies the signature over the raw request body,
   deduplicates by Stripe event id, and commits the dedupe row and business writes atomically.
   Operational logs use event type and event id, not the raw payload.

No PAN or CVV may touch an S/NC browser form, API, log, PostgreSQL database, Garage object, support
channel, or developer workstation. In particular, `founder_contributions` in
`apps/api/src/db/schema/subscription.schema.ts` stores only a local row id, optional user id,
Stripe Checkout Session / invoice / PaymentIntent / subscription identifiers, cadence, amount in
cents, currency, status, and timestamps. `user_subscriptions`, `founder_supporters`, and
`payment_events` likewise carry account links, Stripe identifiers, and payment state—not PAN or
CVV. Pseudonymous payment identifiers remain personal data and follow the ordinary access and
retention controls.

This boundary also requires the following operating rules:

- Never accept card details by email, chat, Studio inquiry, telephone transcription, or paper. If
  received, do not forward or copy them; contain the exposure through
  [incident-response.md](incident-response.md), engage Stripe/a QSA as needed, and document secure
  deletion and any required reporting.
- Keep `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` server-side in the existing secret homes in
  [access-and-vendor-register.md](access-and-vendor-register.md). Neither is a browser public key,
  and neither may appear in a URL, client bundle, or log.
- Reconcile settled state from signed Stripe events and Stripe reads, never from a browser's return
  URL alone. The existing `payment_events` dedupe does not authorize an unsigned event.
- Include Shopify-hosted merchandise checkout and any new payment provider in the annual merchant
  scope review. Their hosted checkout does not expand the Stripe data flow, but it is not evidence
  that every S/NC payment flow is covered by Stripe's documents.

### Eligibility and change gate

At the initial attestation and at least annually, confirm that every eligibility statement in the
current SAQ A instrument is true: card-not-present only; all electronic account-data functions are
outsourced to compliant third parties; S/NC systems do not electronically store, process, or
transmit account data; and any permitted paper retention is separately inventoried (S/NC's policy
is not to create such records). Record the instrument version, revision, signer, date, and the
acquirer/Stripe programme confirmation.

| Proposed change | Required response before release |
|---|---|
| Keep full-page hosted Checkout redirect | Current SAQ A architecture; update the page/script inventory and ASV target list when routes or hostnames change |
| Embed Stripe Checkout or Stripe Elements hosted fields/iframes | Re-confirm SAQ A eligibility and the embedded-page script-attack criterion; complete the 6.4.3/11.6.1 applicability review below before enabling it |
| Collect card data in an S/NC-hosted form and pass it through Stripe.js | Stop: this is outside the current architecture and can require SAQ A-EP; obtain assessor/acquirer agreement |
| Send raw card data from an S/NC server to Stripe's API | Stop: this crosses the SAQ A boundary and can require SAQ D; redesign rather than deploying |
| Add payment links, an intermediate redirect service, a new payment hostname, or another processor | Add every merchant-controlled page/hop to scope, the script inventory, and ASV scans; refresh provider responsibility evidence |

## Payment-page scripts, CSP, and tamper review

PCI SSC FAQ 1588 distinguishes redirect merchants from merchants embedding third-party payment
pages/forms: the SAQ A embedded-page script-attack eligibility criterion excludes a fully outsourced
redirect. SAQ A v4.0.1 Revision 1 also removed Requirements 6.4.3, 11.6.1, and 12.3.1 from that
questionnaire. **That is not a general exemption from PCI DSS or from secure payment-page design.**
Requirements 6.4.3 and 11.6.1 remain in the full standard, and FAQ 1604 independently retains ASV
scanning for redirect pages.

S/NC therefore maintains this inventory and CSP discipline on every page that starts or receives a
Checkout redirect:

| Component | Current state and review rule |
|---|---|
| Merchant pages | `/`, `/pricing`, `/creators/$creatorId`, `/join/$handle`, and gated `/content/$contentId` and `/content/$creatorSlug/$contentSlug` initiate Stripe Checkout; `/checkout/success` and `/checkout/cancel` receive returns. Review both `s-nc.org` and `s-nc.tv` when both serve the application. A newly linked checkout entry point joins this inventory. |
| First-party JavaScript | Production bundles are same-origin. TanStack Start streamed hydration and the appearance bootstrap carry the SSR request's nonce; no static shared nonce is allowed. |
| Stripe JavaScript | `https://js.stripe.com` is an allowed `script-src` origin in `apps/web/src/lib/csp.ts`, but the current full-page redirect flow does not import or execute Stripe.js. Record an allowed origin separately from a script actually loaded. |
| Stripe frames/connections | The CSP lists Stripe frame and connect origins for integration compatibility. Their presence does not mean the redirect flow embeds an iframe. Any actual embedded payment frame triggers the change gate above. |
| Other third-party scripts | No new analytics, tag manager, session-replay, advertising, support-widget, or CDN script may be added to these pages without privacy review and an updated authorization/integrity/tamper assessment. |

Production HTML CSP comes from the TanStack Start SSR server. `apps/web/src/router.tsx` creates a
fresh nonce per SSR request, and `apps/web/src/routes/__root.tsx` emits the policy and applies the
same nonce to streamed/bootstrap scripts. The policy includes `default-src 'self'`, a nonce-based
`script-src`, `object-src 'none'`, `base-uri 'self'`, and `frame-ancestors 'none'`.
`deploy/Caddyfile.prod.example` deliberately does **not** replace that header with a static CSP; its
COOP/header settings preserve full-page Stripe and OAuth navigations.

For every payment-page or CSP change:

1. Enumerate each script actually fetched in a clean browser run, its owner, source, purpose,
   authorization, version/integrity mechanism where the supplier supports one, and the pages on
   which it loads. Reconcile this list with bundled code and CSP origins; remove unused origins.
2. Test that the nonce differs between responses, the bootstrap and hydration scripts work, no
   inline script bypasses the nonce, and Stripe redirect/return succeeds. Do not add
   `unsafe-inline`, broad wildcard hosts, or a static Caddy CSP to make a failing script work.
3. Review rendered DOM/header changes and security logs for unauthorized payment-page changes.
   Preserve evidence and use the incident runbook for an unexpected script or redirect target.
4. If Stripe Elements, embedded Checkout, or another payment iframe is ever introduced, document
   the applicable Req. 6.4.3 script authorization/integrity controls and Req. 11.6.1
   payment-page/header change-detection mechanism, their tested frequency, alert owner, and
   response evidence. Obtain the processor/assessor confirmation needed for the embedded SAQ A
   criterion before launch; the redirect-era inventory alone is insufficient.

## Quarterly external ASV scanning

[PCI SSC FAQ 1604](https://www.pcisecuritystandards.org/faqs/1604) expressly includes SAQ A
merchants whose pages redirect to a third-party payment service, including an intermediate redirect.
Requirements 11.3.2 and 11.3.2.1 therefore apply to S/NC's merchant redirect pages even though
Stripe hosts card collection. The external scan must be performed with the scan solution of a vendor
currently listed by PCI SSC as an Approved Scanning Vendor; an internal vulnerability scanner or an
unlisted consultant is not a substitute.

### Onboarding checklist

- [ ] Select an ASV from the current [PCI SSC ASV list](https://www.pcisecuritystandards.org/assessors-and-solutions/approved-scanning-vendors/); capture the listing, legal entity, solution name, contract, support contact, and date checked.
- [ ] Add the ASV to the [vendor register](access-and-vendor-register.md) before sharing scan or account data. Use an individual named account with MFA; do not share the Stripe dashboard login.
- [ ] Register `https://s-nc.org/` and every merchant-controlled public hostname/page that initiates or returns from payment, including `https://s-nc.tv/` where enabled. Give the ASV the redirect model and any authenticated scan path it needs; do not ask it to attest Stripe's own infrastructure as S/NC's scan target.
- [ ] Arrange a non-destructive external scan window and monitoring contact. Time-bounded ASV source allowlisting is acceptable at the edge; never disable authentication, CSP, or application authorization to obtain a pass.
- [ ] Run the initial scan before live monetization. Resolve failures and obtain a passing report from the ASV, then record the date and next due date.
- [ ] Put the four annual scan windows and the annual SAQ/AOC refresh on the compliance calendar. Delegate scheduling to a provider only with a written responsibility allocation; S/NC still retains the reports.

### Each quarter and after a material payment-edge change

1. Confirm the ASV is still PCI SSC-listed and that its scope covers the current redirect model and
   all public payment hostnames. Run the scan **at least once every three months**; also rescan after
   a significant network, Caddy, payment-route, or externally facing component change as required by
   the scan programme.
2. Preserve the complete report, executive/pass status, target list, ASV identity, start/finish time,
   and scan policy. A clean screenshot without the report is not sufficient evidence.
3. Triage findings within two business days. Apply the
   [vulnerability remediation SLA](data-and-log-inventory.md#vulnerability-remediation-sla):
   critical findings are mitigated within 24 hours and fixed within 7 days, high within 30 days,
   medium within 90 days, and low no later than 180 days. An actively exploited or payment-flow
   integrity finding is contained immediately under the incident runbook rather than waiting for
   that outer window.
4. Remediate every finding that prevents a passing result and have the ASV rescan the affected
   scope. Record the fix, evidence, rescan date, and passing report together. Only the ASV's
   documented false-positive process can disposition a disputed result.
5. If a failing or overdue scan affects the redirect path before launch, keep live checkout off. In
   production, use `FEATURE_SUBSCRIPTION=false` and/or `FOUNDER_SUBSCRIPTION_ENABLED=false` as a
   containment switch while preserving evidence and existing-account support as appropriate; a flag
   is not a substitute for fixing the vulnerability.
6. Update the review dates in the register and carry any overdue item into the risk register with an
   owner, compensating control, and expiry.

## Annual Stripe SAQ A and AOC procedure

There are two distinct evidence objects: **S/NC's merchant SAQ A/AOC**, produced for S/NC's
attestation, and **Stripe's own service-provider PCI DSS AOC**, relied on as third-party evidence.
Do not file one as though it proved the other.

1. **Revalidate scope.** Repeat the eligibility, data-flow, payment-page, script/CSP, provider, and
   ASV reviews above. Resolve open findings before signing.
2. **Complete Stripe's PCI Dashboard wizard** for the live merchant account. Describe the hosted
   full-page Checkout integration truthfully; answer every questionnaire item rather than assuming
   that outsourcing selects or completes SAQ A automatically. Submit the resulting documentation to
   Stripe/the acquirer as instructed and retain the signed SAQ A, merchant AOC/attestation, and
   submission receipt. Repeat at least annually and when the integration or programme level changes.
3. **Obtain Stripe's current service-provider AOC** through Stripe's official compliance/trust
   document channel. Confirm the covered services, assessment date, standard version, and assessor
   signature, and that the assessment is within the last 12 months. Obtain a replacement before the
   relied-on assessment becomes older than 12 months; Stripe's SOC 2/ISO reports are complementary,
   not PCI AOC substitutes.
4. **Archive offline and access-restricted.** Save the original PDFs and receipt in the encrypted
   compliance evidence vault and an encrypted offline export, never in Git or a shared chat. Use
   `snc-merchant-saq-a-<signed-date>.pdf`, `snc-merchant-aoc-<signed-date>.pdf`, and
   `stripe-service-provider-aoc-<assessment-date>.pdf`; record SHA-256, source, signer/assessor,
   coverage, acquisition date, and next refresh date. Restrict read access to named compliance
   operators and record any disclosure to an acquirer or assessor.
5. **Update the register.** Record the S/NC attestation and Stripe AOC acquisition dates and offline
   evidence references in [access-and-vendor-register.md](access-and-vendor-register.md). A register
   date without the corresponding archived document is an open finding.

S/NC retains signed merchant attestations, ASV reports, remediation/rescan evidence, and superseded
provider AOCs for three years as its internal evidence-retention policy, or longer where a contract,
legal hold, or incident requires it. Destruction after that window is logged.

## Control evidence

| Control | Evidence produced by this runbook |
|---|---|
| CTL-PLT-01/02/03/04 | Annual eligibility and integration review; redirect/embedded record; script inventory, CSP tests, and change-gate evidence |
| CTL-PLT-05/06 | Current ASV listing, quarterly target scope, passing reports, and remediation/rescan trail |
| CTL-PLT-07/08 | Annual instrument/revision worksheet, signed merchant SAQ A/AOC, review calendar, and retained evidence |
| CTL-CFG-02/07 | Per-request nonce/CSP verification, actual-script authorization inventory, and payment-page change tests |
| CTL-VND-08 | Stripe responsibility/allocation review, current Stripe service-provider AOC, acquisition dates, and annual refresh |
