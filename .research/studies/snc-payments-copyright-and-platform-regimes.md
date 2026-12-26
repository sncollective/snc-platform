# Payment, Copyright, Child-Safety, and Accessibility Obligations for S/NC: PCI-DSS v4.0.1 SAQ A, DMCA § 512, COPPA, and ADA/WCAG

## Question and Bounds

**Question.** What concrete technical and procedural requirements apply to Signal to Noise
Collective (S/NC) — a Colorado Limited Cooperative Association / Public Benefit Corporation
running a self-hosted creator media platform and recording studio — under (1) PCI-DSS v4.0.1
Self-Assessment Questionnaire A (Stripe Checkout for subscriptions and "Founder Supporter"
contributions), (2) the DMCA § 512 safe harbor (creator audio/video uploads and RTMP/HLS
livestreams), (3) COPPA (16 CFR Part 312), and (4) ADA Title III / WCAG web accessibility; and
which low-friction steps close any launch-time exposure?

**Bounds and evidence provenance.** Every claim below is grounded in a primary text fetched
directly on 2026-12-26 UTC and quoted verbatim on a source card under
`.research/sources/compliance-regimes-*.md`: PCI SSC FAQ 1588 and a PCI Perspectives post (the
SAQ A v4.0.1 Revision 1 PDF and the PCI-DSS standard PDF are served from a login-gated host that
returned HTTP 403, so they were *not* read; see Limits); Stripe's PCI DSS compliance guide and
security integration guide; 17 U.S.C. § 512 as published by the Copyright Office; 37 CFR § 201.38
and the Copyright Office's DMCA Directory FAQ; 16 CFR Part 312 (eCFR current through 2026-12-22,
which already incorporates the 2025 amendments), the Federal Register final rule (90 FR 16918),
and the FTC's COPPA FAQ; WCAG 2.1 (Recommendation dated 06 May 2025), WCAG 2.2 (dated
12 December 2024) and the W3C "What's New in WCAG 2.2" page; DOJ's Title II web-rule fact sheet,
DOJ's "Guidance on Web Accessibility and the ADA," and the ADA statute (Title III).

**S/NC flow baseline (as observed in the checkout on 2026-12-26).** The claims are anchored to
the platform's actual implementation:

- **Payments.** Both the subscription checkout and the pay-what-you-want Founder Supporter
  checkout call `stripe.checkout.sessions.create` with `success_url` / `cancel_url` and hand the
  returned `session.url` to a full browser navigation (`apps/api/src/services/stripe.ts`,
  `apps/web/src/hooks/use-checkout.ts`). There is no Stripe.js, no `@stripe/stripe-js`, no
  embedded iframe and no Payment Element anywhere in the web app; the Founder flow restricts
  `payment_method_types` to `card`. Card data never touches S/NC servers. Webhook events are
  signature-verified with `stripe.webhooks.constructEvent` and fail closed (503 when the secret is
  unconfigured, 400 on a bad signature). The platform runs a single inline appearance-bootstrap
  script and no third-party analytics, advertising or chat scripts; it has no site-wide
  Content-Security-Policy yet (one is proposed in open work).
- **Media.** Creators upload audio/video through tusd into Garage S3; livestreams are ingested by
  SRS over RTMP (stream key validated in the `on_publish` callback) and delivered as HLS with a
  rolling 30-second window and no DVR, so live content is transient while uploads are durable.
  Public creator, studio, press and fan pages exist; a public chat exposes user names.
- **Accounts.** Registration collects an email/OTP or OAuth identity and a user name; there is no
  age screen, no date-of-birth field, no Terms of Service page, no copyright/DMCA page, no
  designated agent, and no takedown or account-level copyright-strike mechanism (chat
  moderation — timeout/ban — is the only moderation system).
- **Accessibility.** The root document sets `lang="en"` and a `#main-content` skip link (covered
  by an e2e test); login errors use `role="alert"` with `aria-invalid` (also e2e-tested); motion
  tokens honour `prefers-reduced-motion`; controls carry `:focus-visible` styles; semantic colour
  tokens cover both modes; Ark UI headless primitives and the Vidstack player are in use. The web
  players render no text tracks; the API extracts embedded subtitle streams to WebVTT for playout
  items only, and there is no captions path for creator uploads or livestreams. The e2e
  accessibility spec contains two targeted tests and no automated axe sweep.

**What this study is not.** It is technical and operational compliance research to inform
engineering controls and questions for counsel; it is not legal advice. It did not gather case
law, Colorado-specific disability law (the Colorado Anti-Discrimination Act), card-brand rules
beyond Stripe's summary, or the gated PCI PDFs.

---

## 1. PCI-DSS v4.0.1 SAQ A: what actually binds a redirect-based Stripe Checkout

### 1.1 Which SAQ, and why

Stripe maps its hosted Checkout to **SAQ A** because "Checkout and Stripe.js and Elements host all
card data collection inputs within an iframe served from Stripe's domain (not yours), so your
customers' card information never touches your servers" ([Stripe PCI guide](../sources/compliance-regimes-stripe-pci-dss-guide.md#s3)).
Self-hosted forms that pass card data through Stripe.js v2 move the merchant to **SAQ A-EP**, and
any server-side handling of raw card data to **SAQ D** ([Stripe PCI guide](../sources/compliance-regimes-stripe-pci-dss-guide.md#s4),
[s5](../sources/compliance-regimes-stripe-pci-dss-guide.md#s5)). S/NC's two flows are pure
redirects to a Stripe-hosted page, so SAQ A is the correct instrument, and the architectural
invariant that keeps it correct is: *no route, form, log or job on S/NC ever accepts, stores or
processes a primary account number.*

Stripe frames the responsibility as shared: Stripe is assessed annually as a Level 1 service
provider, while "As a business accepting payments, you must do so in a PCI-compliant manner, and
annually attest to this compliance" ([Stripe security guide](../sources/compliance-regimes-stripe-security-integration-guide.md#s1)).
PCI compliance "is not a one-time event. It's an annual process" ([Stripe PCI guide](../sources/compliance-regimes-stripe-pci-dss-guide.md#s8)).

### 1.2 The Revision 1 script criterion — and why it does not reach S/NC

PCI-DSS v4.0.1 SAQ A Revision 1 adds this eligibility criterion for e-commerce channels:

> The merchant has confirmed that their site is not susceptible to attacks from scripts that
> could affect the merchant's e-commerce system(s).
> ([FAQ 1588](../sources/compliance-regimes-pci-ssc-faq-1588-saq-a-scripts.md#s1); repeated verbatim in the [PCI Perspectives post](../sources/compliance-regimes-pci-ssc-blog-saq-a-r1-criterion.md#s1))

The Council's FAQ 1588 (February 2025) then scopes it: the criterion "only applies to
e-commerce merchants with a webpage that includes a TPSP's/payment processor's embedded payment
page/form (for example, one or more inline frame(s) (iframes))" and "does not apply to
e-commerce merchants with a webpage that redirects customers from the merchant's webpage to a
TPSP/payment processor (for example, including but not limited to, with an HTTP 30x redirect, a
meta redirect tag, or a JavaScript redirect)" ([FAQ 1588](../sources/compliance-regimes-pci-ssc-faq-1588-saq-a-scripts.md#s2),
[s3](../sources/compliance-regimes-pci-ssc-faq-1588-saq-a-scripts.md#s3)). S/NC redirects the
browser to `checkout.stripe.com`, so the script criterion does not apply to it, and the same
FAQ's two ways of *meeting* the criterion — deploying "techniques such as, but not limited to,
those detailed in PCI DSS Requirements 6.4.3 and 11.6.1," or obtaining the processor's
confirmation for an embedded form — are addressed to embedding merchants, not to S/NC
([FAQ 1588](../sources/compliance-regimes-pci-ssc-faq-1588-saq-a-scripts.md#s4)). The related
rule that a non-payment script vendor "is not considered a third-party service provider (TPSP)
for purposes of SAQ A" only when its scripts "cannot impact the security of cardholder data"
matters to merchants who embed forms; S/NC loads no third-party scripts at all
([FAQ 1588](../sources/compliance-regimes-pci-ssc-faq-1588-saq-a-scripts.md#s5)).

The one thing this study could *not* verify is the exact line-item table of SAQ A r1 (whether
6.4.3 and 11.6.1 appear as numbered requirements): the PDF is gated. What the primary texts do
establish is that the Council now frames those requirements as techniques behind an eligibility
criterion, and that the criterion is switched off for redirect flows. For S/NC the practical
consequence is the same under either reading — see Contradictions §1.

### 1.3 What still binds regardless of the script criterion

- **Eligibility must hold continuously.** SAQ A is for merchants who "fully outsource
  payment functions to a TPSP/payment processor" ([FAQ 1588](../sources/compliance-regimes-pci-ssc-faq-1588-saq-a-scripts.md#s3))
  through a "low risk payment integration" that keeps card data "without it passing through
  your servers" ([Stripe security guide](../sources/compliance-regimes-stripe-security-integration-guide.md#s2)).
  Embedding Stripe Checkout keeps S/NC in **SAQ A**, because Stripe still hosts the card-data
  inputs, but activates the SAQ A r1 script-attack eligibility criterion. S/NC would then need
  to meet that criterion through techniques such as those in Requirements 6.4.3 and 11.6.1 or
  through Stripe's confirmation for the embedded payment page/form ([Stripe PCI guide](../sources/compliance-regimes-stripe-pci-dss-guide.md#s3),
  [FAQ 1588](../sources/compliance-regimes-pci-ssc-faq-1588-saq-a-scripts.md#s2),
  [s4](../sources/compliance-regimes-pci-ssc-faq-1588-saq-a-scripts.md#s4)). If S/NC deploys a
  Content Security Policy for an embedded Checkout integration, Stripe lists
  `checkout.stripe.com` under `frame-src` and `script-src`; applying those directives here is an
  implementation inference from Stripe's Checkout table, not a separate PCI requirement
  ([Stripe security guide](../sources/compliance-regimes-stripe-security-integration-guide.md#s6)).
  By contrast, a self-hosted card form that passes data through Stripe.js v2 moves S/NC to
  **SAQ A-EP**, and passing raw card information directly to Stripe's API moves it to **SAQ D**
  ([Stripe PCI guide](../sources/compliance-regimes-stripe-pci-dss-guide.md#s4),
  [s5](../sources/compliance-regimes-stripe-pci-dss-guide.md#s5)).
- **Annual attestation and validation level.** Stripe places merchants under 20,000 online
  transactions a year in Level 4 ([Stripe PCI guide](../sources/compliance-regimes-stripe-pci-dss-guide.md#s1)),
  where — under the Mastercard guidance Stripe summarises — "Level 4 merchants are required to
  comply with the PCI DSS, although validation of compliance is not required, except as required
  by applicable law or regulation" ([Stripe PCI guide](../sources/compliance-regimes-stripe-pci-dss-guide.md#s2)).
  Whether S/NC must *submit* an SAQ, and which one, is decided by its acquirer or the payment
  brands, not by PCI SSC: "Merchants should continue to consult with their compliance-accepting
  entity … (typically, an acquirer (merchant bank) or the payment brands)"
  ([FAQ 1588](../sources/compliance-regimes-pci-ssc-faq-1588-saq-a-scripts.md#s6)). In practice
  Stripe's PCI Dashboard wizard "will ask a series of questions and generate required
  documentation" for Level 3–4 merchants ([Stripe PCI guide](../sources/compliance-regimes-stripe-pci-dss-guide.md#s6)).
- **Transport and webhooks.** "Payment pages must use a recent version (TLS 1.2 or above)"
  ([Stripe security guide](../sources/compliance-regimes-stripe-security-integration-guide.md#s3)).
  For webhooks Stripe says "You must also verify webhook signatures and allowlist Stripe's IP
  addresses" ([Stripe security guide](../sources/compliance-regimes-stripe-security-integration-guide.md#s5)).
  S/NC verifies signatures and fails closed; IP allowlisting was not verified here.
- **Third-party scripts.** Stripe's own rationale — "Including JavaScript from other sites makes
  your security dependent on theirs and poses a security risk … we recommend trying to minimize
  it" ([Stripe security guide](../sources/compliance-regimes-stripe-security-integration-guide.md#s4)) —
  supports S/NC's zero-third-party-script posture as defence-in-depth, not as an exemption from
  any SAQ criterion. Separately, S/NC's hosted-Checkout redirect is a "low risk payment
  integration" because card data goes directly to Stripe without "passing through your servers,
  reducing your PCI obligations" ([Stripe security guide](../sources/compliance-regimes-stripe-security-integration-guide.md#s2)).

### 1.4 Low-friction launch steps (payments)

1. Run Stripe's PCI Dashboard wizard, sign the generated SAQ A, submit it, and put a recurring
   annual reminder on the operator calendar ([annual process](../sources/compliance-regimes-stripe-pci-dss-guide.md#s8)).
2. Ask the acquirer once whether an SAQ must be filed with it, and record the answer
   ([compliance-accepting entity](../sources/compliance-regimes-pci-ssc-faq-1588-saq-a-scripts.md#s6)).
3. Guard the no-cardholder-data invariant mechanically: a platform-lint rule that no web or API
   module imports Stripe.js/Elements, and a log-redaction test that no `payment_method`,
   `payment_intent_data` or card field ever reaches logs (the open CSP/log-redaction work is the
   natural home).
4. Enforce HTTPS at the edge and add HSTS; add the Stripe IP allowlist Stripe recommends.
5. Treat an integration change as a compliance decision: embedding Checkout remains SAQ A but
   activates the r1 script criterion and requires the 6.4.3/11.6.1 techniques or Stripe's
   confirmation; a self-hosted Stripe.js v2 card form requires SAQ A-EP, and direct API handling
   of raw card data requires SAQ D ([Stripe PCI guide](../sources/compliance-regimes-stripe-pci-dss-guide.md#s3),
   [s4](../sources/compliance-regimes-stripe-pci-dss-guide.md#s4),
   [s5](../sources/compliance-regimes-stripe-pci-dss-guide.md#s5); [FAQ 1588](../sources/compliance-regimes-pci-ssc-faq-1588-saq-a-scripts.md#s2),
   [s4](../sources/compliance-regimes-pci-ssc-faq-1588-saq-a-scripts.md#s4)).

---

## 2. DMCA § 512: earning the safe harbor for uploads and livestreams

### 2.1 Which limitation S/NC needs

Creator uploads stored on S/NC's systems are "storage at the direction of a user," the § 512(c)
category. Its three cumulative conditions are: no "actual knowledge that the material or an
activity using the material … is infringing"; no awareness "of facts or circumstances from which
infringing activity is apparent" (or acting "expeditiously to remove, or disable access to" on
obtaining either); no "financial benefit directly attributable to the infringing activity, in a
case in which the service provider has the right and ability to control such activity"; and, on
notification, responding "expeditiously to remove, or disable access to, the material"
([17 U.S.C. § 512(c)(1)](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s1)). The
"apparent" clause is the statutory root of "red-flag" knowledge; this study did not gather the
case law that defines it, so the operative engineering rule is the statutory one: avoid editorial
features that put S/NC on notice of specific infringing material (e.g. "featuring" an obviously
unlicensed album) and act on notices fast.

Livestreams are different. With a 30-second rolling HLS window and no DVR, a live stream is
transient, closest to the § 512(a) "Transitory Digital Network Communications" limitation, whose
conditions include that transmission is "carried out through an automatic technical process
without selection of the material by the service provider" and "without modification of its
content" ([17 U.S.C. § 512(a)](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s7)). § 512(a)
has no notice-and-takedown mechanism and the statute does not say whether HLS repackaging is
"modification of content"; the practical lever for live content is therefore stream-key
revocation through the existing `on_publish` callback, not the notice process (Contradictions §4).

### 2.2 The designated agent — S/NC's largest current gap

The § 512(c) limitations "apply to a service provider only if the service provider has designated
an agent … by making available through its service, including on its website in a location
accessible to the public, and by providing to the Copyright Office" the agent's "name, address,
phone number, and electronic mail address" ([17 U.S.C. § 512(c)(2)](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s2)).
The implementing regulation requires the service provider's "full legal name and physical street
address" (no P.O. box absent a safety waiver), all "alternate names" the public would use
including URLs, and a single agent that may be "a specific position or title … a specific
department … or a third-party entity generally" ([37 CFR 201.38](../sources/compliance-regimes-cfr-37-201-38-dmca-agent.md#s2),
[s3](../sources/compliance-regimes-cfr-37-201-38-dmca-agent.md#s3)); registration is electronic only
([37 CFR 201.38](../sources/compliance-regimes-cfr-37-201-38-dmca-agent.md#s4)). The Office
charges "$6 per designation, amendment, or resubmission" and notes "There is no longer an
additional fee for alternate names" ([DMCA Directory FAQ](../sources/compliance-regimes-copyright-office-dmca-directory-faq.md#s2)).

**Renewal is the trap.** "A service provider's designation will expire and become invalid three
years after it is registered with the Office, unless the service provider renews such designation
by either amending it … or resubmitting it without amendment"
([37 CFR 201.38](../sources/compliance-regimes-cfr-37-201-38-dmca-agent.md#s5)). The Office's FAQ
adds two operational hazards: terminating the registration account "will also terminate all
service provider designations managed through the account," and closing the designation leaves
the provider "without an active designation in the Office's directory"
([DMCA Directory FAQ](../sources/compliance-regimes-copyright-office-dmca-directory-faq.md#s7)).
Because the statute makes designation a precondition ("only if"), a lapsed designation means no
§ 512(c) limitation for the lapse period.

S/NC today has no copyright page, no designated agent and no registration, so it does not
currently enjoy the § 512(c) limitation for its users' uploads.

### 2.3 Notice, takedown, counter-notice

A compliant notice is "a written communication provided to the designated agent" containing six
elements — signature; identification of the work; identification of the material "and
information reasonably sufficient to permit the service provider to locate the material";
contact information; a good-faith statement; and a statement of accuracy and authority "under
penalty of perjury" ([17 U.S.C. § 512(c)(3)(A)](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s3)).
A notice that "fails to comply substantially" does not count toward actual knowledge — but one
that "substantially complies with clauses (ii), (iii), and (iv)" regains that effect unless the
provider "promptly attempts to contact the person making the notification or takes other
reasonable steps to assist in the receipt of notification that substantially complies"
([17 U.S.C. § 512(c)(3)(B)](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s4)). An intake
form should therefore collect all six elements and, for partial notices, auto-request the missing
ones rather than ignore them.

Acting on a notice preserves the "no liability for taking down generally" shield only if, for
subscriber material, S/NC "takes reasonable steps promptly to notify the subscriber," forwards any
counter-notice to the complainant, and restores the material "not less than 10, nor more than 14,
business days following receipt of the counter notice" unless it receives notice of a court action
([17 U.S.C. § 512(g)](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s6)). Good-faith
takedowns S/NC initiates on its own knowledge are shielded by (g)(1) without the counter-notice
steps (ibid.).

### 2.4 Conditions for every limitation

Every § 512 limitation — including (c) — applies "only if the service provider … has adopted and
reasonably implemented, and informs subscribers and account holders of the service provider's
system or network of, a policy that provides for the termination in appropriate circumstances of
subscribers and account holders … who are repeat infringers," and "accommodates and does not
interfere with standard technical measures"
([17 U.S.C. § 512(i)](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s5)). S/NC has no
Terms of Service and no account-level copyright strike system; its chat moderation
(timeout/ban) is not a repeat-infringer policy because it is not informed by copyright
determinations and is not communicated as such.

### 2.5 Low-friction launch steps (copyright)

1. Publish a `/copyright` page carrying the agent's name or role, street-or-P.O.-box mailing
   address, phone and email — the same data that will be registered — and link it from the
   footer and the Terms ([website copy is a statutory requirement](../sources/compliance-regimes-copyright-office-dmca-directory-faq.md#s3)).
   The service provider's own address must be the LCA's street address
   ([37 CFR 201.38](../sources/compliance-regimes-cfr-37-201-38-dmca-agent.md#s2)).
2. Register at the Copyright Office's DMCA directory ($6), listing the alternate names "Signal
   to Noise Collective," "S/NC" and the top-level domain — subdomains need not be listed
   ([alternate names](../sources/compliance-regimes-copyright-office-dmca-directory-faq.md#s5)) —
   and add a calendar reminder to amend or resubmit before the three-year expiry
   ([renewal](../sources/compliance-regimes-cfr-37-201-38-dmca-agent.md#s5)). Keep the
   registration account under an organisational login, not a personal one
   ([account termination hazard](../sources/compliance-regimes-copyright-office-dmca-directory-faq.md#s7)).
3. Adopt a Terms of Service that states the repeat-infringer policy — a defined strike count,
   a termination consequence, and the counter-notice path — and surface it at registration
   ([§ 512(i)](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s5)).
4. Add a takedown intake (email alias or form) with the six statutory elements, an
   auto-response for deficient notices, a counter-notice template, and a 10–14-business-day
   restoration timer ([§ 512(c)(3)](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s3),
   [§ 512(g)](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s6)).
5. Add two admin actions: disable a content item (delisting its S3 objects from playback and
   search) and revoke a stream key; log each with its legal basis so the repeat-infringer count
   is auditable.
6. Keep livestreams transient (no DVR) so that live content does not become § 512(c) storage,
   and rely on key revocation for live takedowns.

---

## 3. COPPA (16 CFR Part 312): general audience vs. actual knowledge

### 3.1 The triggers

COPPA makes it unlawful "for any operator of a website or online service directed to children, or
any operator that has actual knowledge that it is collecting or maintaining personal information
from a child, to collect personal information from a child" in violation of the Rule
([§ 312.3](../sources/compliance-regimes-cfr-16-312-coppa-rule.md#s5)). A "child" is "an individual
under the age of 13," and "collection" includes "enabling a child to make personal information
publicly available in identifiable form" and "passive tracking"
([§ 312.2](../sources/compliance-regimes-cfr-16-312-coppa-rule.md#s1)). "Personal information"
expressly includes "a screen or user name where it functions in the same manner as online contact
information," "an Internet Protocol (IP) address," and "a photograph, video, or audio file where
such file contains a child's image or voice"
([§ 312.2](../sources/compliance-regimes-cfr-16-312-coppa-rule.md#s2)). For a media platform this
means: if an account holder is under 13, the account's user name, chat presence, uploads and
session identifiers are all in scope.

Whether a service is "directed to children" turns on the FTC's factors — "subject matter, visual
content, use of animated characters … music or other audio content, age of models … language" and
"competent and reliable empirical evidence regarding audience composition" — with the rules that a
service is deemed child-directed when it has actual knowledge that it collects personal information from
users of another child-directed service, and that "a mixed audience website or online service shall
not be deemed directed to children with regard to any visitor not identified as under 13"
([§ 312.2](../sources/compliance-regimes-cfr-16-312-coppa-rule.md#s4)). The 2025 final rule made
"Mixed audience website or online service" a defined term ([90 FR 16918](../sources/compliance-regimes-ftc-coppa-final-rule-2025-dates.md#s4)).

### 3.2 Where S/NC sits

The FTC's staff guidance is directly on point for a user-generated-content host. A service "will
not be considered 'directed to children' just because some children visit your site," but "if your
intended audience includes kids under 13, even if that is only a portion of your intended
audience, you must comply" ([FTC COPPA FAQ D.3](../sources/compliance-regimes-ftc-coppa-faq-general-audience.md#s3)).
And: "if the platform has actual knowledge that your content is directed to children and is
collecting personal information, it will also need to comply with COPPA"
([FTC COPPA FAQ D.2](../sources/compliance-regimes-ftc-coppa-faq-general-audience.md#s2)). S/NC's
platform — independent music, performing arts, a professional studio, paid subscriptions — reads
as a general-audience service; the Rule's "music or other audio content" factor cuts the other
way only if S/NC *targets* under-13s (a children's music workshop series, an all-ages show
marketed to families). That would not necessarily make the whole platform child-directed, but it
would give S/NC actual knowledge for that program's participants.

General-audience operators need not investigate visitors' ages, but later learning a child's age
or grade from a concerned parent counts as actual knowledge
([FTC COPPA FAQ H.1](../sources/compliance-regimes-ftc-coppa-faq-general-audience.md#s5)).
A general-audience site "may block children from participating," asking "age information in a
neutral manner at the point at which you invite visitors to provide personal information or to
create a user ID" ([FTC COPPA FAQ H.3](../sources/compliance-regimes-ftc-coppa-faq-general-audience.md#s6)).
S/NC currently does neither: there is no age screen and no Terms clause.

The "support for the internal operations" carve-out covers identifiers collected to "maintain or
analyze the functioning of the website," "perform network communications," "authenticate users,"
or "protect the security or integrity of the user, website, or online service," provided they are
not used "to contact a specific individual, including through behavioral advertising, to amass a
profile on a specific individual"
([§ 312.2](../sources/compliance-regimes-cfr-16-312-coppa-rule.md#s3)). S/NC's strictly-necessary
session cookie and zero behavioural tracking keep its *anonymous* visitors inside that carve-out;
it does not cover registered accounts.

### 3.3 The 2025 amendments are fully in force

The amended Rule took effect June 23, 2025, with a compliance date of April 22, 2026 — now past
([90 FR 16918](../sources/compliance-regimes-ftc-coppa-final-rule-2025-dates.md#s1)). Once in
scope, an operator must give parents "the option to consent to the collection and use of the
child's personal information without consenting to disclosure … to third parties" and "obtain
separate verifiable parental consent to such disclosure" ([§ 312.5(a)(2)](../sources/compliance-regimes-cfr-16-312-coppa-rule.md#s6));
must maintain "a written information security program" and obtain "written assurances" from
service providers handling children's data ([§ 312.8](../sources/compliance-regimes-cfr-16-312-coppa-rule.md#s8));
and must keep children's personal information "for only as long as is reasonably necessary,"
under "a written data retention policy" that is published in the online notice
([§ 312.10](../sources/compliance-regimes-cfr-16-312-coppa-rule.md#s9)). None of this applies while
S/NC stays out of scope; all of it applies the moment it has actual knowledge of a child account
and keeps it.

### 3.4 Low-friction launch steps (child safety)

1. Add a neutral age screen before the rest of registration: ask for an open numeric age or birth
   month/year without presenting 13 as a yes/no cutoff, and block under-13 sign-ups. Those prompt
   formats are S/NC implementation choices; the FTC requires neither format but directs operators
   to ask age information neutrally when a general-audience service chooses to block children
   ([FTC COPPA FAQ H.3](../sources/compliance-regimes-ftc-coppa-faq-general-audience.md#s6)). If
   the answer is needed only for the gate, discard it after the allow/block decision rather than
   retaining a date of birth; that data-minimisation choice is also S/NC's, not an FTC requirement.
2. State in the Terms and on the privacy page that the service is not directed to children under
   13, that S/NC does not knowingly collect their personal information, and that a parent can
   request deletion at a published contact.
3. Write a short parent-report runbook: on a credible report, treat it as actual knowledge, delete
   the child's account, uploads, chat history and derived assets within a stated window, and log
   it ([actual-knowledge trigger](../sources/compliance-regimes-ftc-coppa-faq-general-audience.md#s5)).
4. Add a creator guideline that child-directed programs (kids' workshops, family shows) require
   prior review and, if accepted, route participants through a separate consent flow — otherwise
   decline them ([platform actual knowledge](../sources/compliance-regimes-ftc-coppa-faq-general-audience.md#s2)).
5. Keep the no-behavioural-tracking invariant; it is what keeps anonymous identifiers inside the
   internal-operations carve-out ([§ 312.2](../sources/compliance-regimes-cfr-16-312-coppa-rule.md#s3)).

---

## 4. ADA Title III and WCAG: the benchmark, what binds, and what S/NC already has

### 4.1 Legal posture for a private cooperative

Title III provides that "[n]o individual shall be discriminated against on the basis of disability
in the full and equal enjoyment of the goods, services, facilities, privileges, advantages, or
accommodations of any place of public accommodation"
([42 U.S.C. § 12182(a)](../sources/compliance-regimes-ada-statute-title-iii.md#s1)), and the
"private entities" that count include "a motion picture house, theater, concert hall, stadium, or
other place of exhibition entertainment," "other sales or rental establishment," and "other
service establishment" when their operations affect commerce
([§ 12181(7)](../sources/compliance-regimes-ada-statute-title-iii.md#s2)) — the categories a
recording studio, event space, merch store and paid streaming service most resemble. Nonprofit
status is not an exemption in that list.

DOJ's position for *businesses* is: "Title III prohibits discrimination against people with
disabilities by businesses open to the public," which "must take steps to provide appropriate
communication aids and services … For example, … captions"
([DOJ web guidance](../sources/compliance-regimes-doj-ada-web-accessibility-guidance.md#s2)). But
"the Department of Justice does not have a regulation setting out detailed standards"; businesses
"can currently choose how" to comply, and "[e]xisting technical standards provide helpful
guidance … These include the Web Content Accessibility Guidelines (WCAG) and the Section 508
Standards" ([DOJ web guidance](../sources/compliance-regimes-doj-ada-web-accessibility-guidance.md#s3)).
The effective-communication duty may be excused only if the entity "can demonstrate that taking
such steps would fundamentally alter" its offering "or would result in an undue burden"
([§ 12182(b)(2)(A)(iii)](../sources/compliance-regimes-ada-statute-title-iii.md#s4)) — a burden
the entity carries, and a stricter test than the "readily achievable" standard that governs
barrier removal in existing *facilities* ("easily accomplishable and able to be carried out
without much difficulty or expense," weighed against size-sensitive factors)
([§ 12181(9)](../sources/compliance-regimes-ada-statute-title-iii.md#s3)).

The 2024 web rule with hard deadlines — "State and local governments' web content usually needs to
meet WCAG 2.1, Level AA" ([DOJ fact sheet](../sources/compliance-regimes-doj-ada-title-ii-web-rule-factsheet.md#s3)) —
"applies to all state and local governments … as well as special purpose districts," including
contractors that provide public services for them
([DOJ fact sheet](../sources/compliance-regimes-doj-ada-title-ii-web-rule-factsheet.md#s2)). It
does not bind S/NC unless S/NC contracts with a public entity to deliver web content. Its
compliance dates were extended by an April 2026 interim final rule to April 26, 2027 (populations
≥ 50,000) and April 26, 2028
([DOJ fact sheet](../sources/compliance-regimes-doj-ada-title-ii-web-rule-factsheet.md#s1)).

**Benchmark.** DOJ's Title II rule adopts WCAG 2.1 Level AA as the technical standard for state
and local government web content; DOJ's business guidance names WCAG and the Section 508 Standards
as helpful technical guidance but does not select a WCAG version or level for private businesses
([DOJ fact sheet](../sources/compliance-regimes-doj-ada-title-ii-web-rule-factsheet.md#s3),
[DOJ web guidance](../sources/compliance-regimes-doj-ada-web-accessibility-guidance.md#s3)). As a
practical synthesis inference, S/NC should adopt WCAG 2.1 AA as its defensible private-business
floor: it is the named federal technical benchmark, although no cited source makes it directly
binding on S/NC. Level AA means "the web page satisfies all the Level A and Level AA success
criteria," assessed on "full web page(s)" including "each variation of the page … for various
screen sizes," and across every page of a "process"
([WCAG 2.1](../sources/compliance-regimes-w3c-wcag-21-conformance.md#s1),
[s2](../sources/compliance-regimes-w3c-wcag-21-conformance.md#s2),
[s3](../sources/compliance-regimes-w3c-wcag-21-conformance.md#s3)). WCAG 2.2 "provides 9
additional success criteria since WCAG 2.1" and removes 4.1.1 Parsing; six of the nine are A or
AA ([What's New in WCAG 2.2](../sources/compliance-regimes-w3c-wcag-22-whats-new.md#s1),
[s2](../sources/compliance-regimes-w3c-wcag-22-whats-new.md#s2)). Targeting 2.2 AA is therefore a
forward-looking engineering target beyond the 2.1 AA benchmark, not a claim that one standard
legally supersedes the other.

### 4.2 User-contributed content

WCAG's own mechanism for platforms is explicit: where pages "will later have additional content
added to them … an email program, a blog, an article that allows users to add comments, or
applications supporting user-contributed content," either repair non-conforming uncontrolled
content within two business days to support a conformance claim, or publish a statement of partial
conformance for content that could conform if certain parts were removed
([WCAG 2.1 § 5.4](../sources/compliance-regimes-w3c-wcag-21-conformance.md#s5)). This is a
conformance mechanism, not a legal defense; it pairs with DOJ's listing of "No captions on videos"
and "Lack of text alternatives ('alt text') on images" among the barriers it treats as access
barriers, and its expectation of "synchronized captions that are accurate and identify any
speakers" and of form errors announced "automatically" to screen-reader users
([DOJ web guidance](../sources/compliance-regimes-doj-ada-web-accessibility-guidance.md#s4),
[s5](../sources/compliance-regimes-doj-ada-web-accessibility-guidance.md#s5)).

### 4.3 Where S/NC sits

In place: page language, a tested skip link, tested `role="alert"`/`aria-invalid` form errors,
reduced-motion support, visible focus styles, dual-mode semantic contrast tokens, accessible
headless primitives, and `autocomplete="one-time-code"` on all three OTP inputs (password reset,
handle-based join, and notify-me).

Gaps against the 2.1 AA floor and the 2.2 AA target:

- **Captions.** No captions path for creator uploads or livestreams and no text tracks in the
  web players; DOJ names captions as an auxiliary aid and lists "No captions on videos" among
  the barriers it treats as access barriers ([DOJ web guidance](../sources/compliance-regimes-doj-ada-web-accessibility-guidance.md#s2),
  [s4](../sources/compliance-regimes-doj-ada-web-accessibility-guidance.md#s4)).
- **Automated sweep.** Only two targeted e2e accessibility tests; no axe-style scan across public
  routes in both modes and at mobile widths (the screen-audit capture tooling already produces
  those screenshots).
- **WCAG 2.2 AA additions that touch S/NC's UI:** "When a user interface component receives
  keyboard focus, the component is not entirely hidden due to author-created content" — relevant
  to the sticky navigation and demo banner ([2.4.11](../sources/compliance-regimes-w3c-wcag-22-whats-new.md#s3));
  a 24×24 CSS-pixel target floor with a spacing exception — relevant to the chat reaction picker
  and small icon buttons ([2.5.8](../sources/compliance-regimes-w3c-wcag-22-whats-new.md#s4));
  "A cognitive function test … is not required for any step in an authentication process unless
  that step provides at least one of the following: Alternative … Mechanism …" with the explainer's
  gloss "Don't make people solve, recall, or transcribe something to log in" — relevant to the
  email-OTP sign-in, which should accept paste and autofill on every OTP input
  ([3.3.8](../sources/compliance-regimes-w3c-wcag-22-whats-new.md#s5),
  [gloss](../sources/compliance-regimes-w3c-wcag-22-whats-new.md#s6)); "Information previously
  entered by or provided to the user … is either: auto-populated, or available for the user to
  select" — relevant to the multi-step studio-inquiry and upload flows
  ([3.3.7](../sources/compliance-regimes-w3c-wcag-22-whats-new.md#s7)); and consistent placement of
  any repeated help mechanism ([3.2.6](../sources/compliance-regimes-w3c-wcag-22-whats-new.md#s7)).
- **Accessibility statement.** None published; there is no public contact for access issues and
  no statement of partial conformance for user-contributed content.

### 4.4 Low-friction launch steps (accessibility)

1. Add an axe-core pass to the Playwright suite over the public routes in both modes at desktop
   and mobile widths, with a checked-in baseline that may only shrink; fold the two existing
   targeted tests into it.
2. Publish an accessibility statement: target (WCAG 2.2 AA, with 2.1 AA as the floor), a contact,
   known gaps, and, where uncontrolled user-contributed content prevents a full conformance claim,
   a statement of partial conformance ([WCAG 5.4](../sources/compliance-regimes-w3c-wcag-21-conformance.md#s5)).
3. Captions: accept a WebVTT sidecar on upload, render text tracks in the Vidstack players, and
   require captions for any content S/NC itself produces (trailers, studio promos). Treat live
   captions as a documented "fundamental alteration / undue burden" decision for a small
   organisation until a feasible path exists ([§ 12182(b)(2)(A)(iii)](../sources/compliance-regimes-ada-statute-title-iii.md#s4)).
4. Alt text: add an alt-text field to image/cover-art uploads with a "decorative" option and a
   filename-derived fallback that creators must confirm.
5. Audit the sticky header/banner against 2.4.11 and small controls against 2.5.8; preserve
   `autocomplete="one-time-code"` on all three OTP inputs and verify that each accepts paste and
   autofill; pre-fill repeated fields in multi-step forms.
6. For any web effective-communication or auxiliary-aid deferral, including live captions, record
   the fact-specific "fundamental alteration" or "undue burden" rationale and the entity's supporting
   evidence ([§ 12182(b)(2)(A)(iii)](../sources/compliance-regimes-ada-statute-title-iii.md#s4)).
   Reserve "readily achievable" for barrier removal in existing physical facilities; whether and
   how that standard applies to web content is unresolved in the cited statutory text
   ([§ 12181(9)](../sources/compliance-regimes-ada-statute-title-iii.md#s3)).

---

## Contradictions

1. **PCI — "removal of 6.4.3/11.6.1 line items" vs. the new script-attack criterion.** The
   apparent tension is between a claimed removal and a new clause. The primary texts show
   something narrower: FAQ 1588
   positions 6.4.3 and 11.6.1 as "techniques" an *embedding* merchant may deploy or inherit to
   satisfy the criterion ([FAQ 1588](../sources/compliance-regimes-pci-ssc-faq-1588-saq-a-scripts.md#s4)),
   and scopes the criterion itself to embedded iframe pages only, excluding redirect flows
   ([FAQ 1588](../sources/compliance-regimes-pci-ssc-faq-1588-saq-a-scripts.md#s2),
   [s3](../sources/compliance-regimes-pci-ssc-faq-1588-saq-a-scripts.md#s3)). For S/NC's redirect
   Checkout, neither the line items nor the criterion changes its SAQ A position. *Resolution:*
   treat the criterion as inapplicable to S/NC while it redirects; flag that the SAQ A r1
   line-item table was not read (gated PDF), so "removed from the SAQ" is asserted only as the
   Council's reframing, not as a verified table edit.

2. **PCI — Stripe's "quarterly ASV scans" for Level 4 vs. SAQ A's outsourcing premise.** Stripe
   states "Level 4 users must also complete quarterly network scans by an Approved Scanning
   Vendor (ASV)" ([Stripe PCI guide](../sources/compliance-regimes-stripe-pci-dss-guide.md#s7)),
   yet SAQ A exists precisely for merchants with no cardholder-data environment to scan, and the
   same Stripe page maps Checkout to SAQ A
   ([Stripe PCI guide](../sources/compliance-regimes-stripe-pci-dss-guide.md#s3)). *Resolution:*
   Stripe's programme text is not a PCI SSC requirement; follow the wizard's generated
   instruction, confirm with the acquirer ([FAQ 1588](../sources/compliance-regimes-pci-ssc-faq-1588-saq-a-scripts.md#s6)),
   and run an external scan of the S/NC origin anyway as cheap defence-in-depth.

3. **PCI — Stripe's "Checkout or Elements → SAQ A" vs. PCI's embedded/redirect split.** Stripe's
   table treats hosted Checkout and Elements alike because neither lets card data touch the
   merchant's servers ([Stripe PCI guide](../sources/compliance-regimes-stripe-pci-dss-guide.md#s3)),
   while FAQ 1588 distinguishes a page that *embeds* a processor form from one that *redirects*
   to it, and attaches the script criterion only to the former
   ([FAQ 1588](../sources/compliance-regimes-pci-ssc-faq-1588-saq-a-scripts.md#s2),
   [s3](../sources/compliance-regimes-pci-ssc-faq-1588-saq-a-scripts.md#s3)). *Resolution:* the
   two statements answer different questions (cardholder-data scope vs. script exposure); S/NC's
   redirect satisfies both, and the split only matters if S/NC ever embeds.

4. **DMCA — livestreams as § 512(c) "storage" vs. § 512(a) "transitory" transmission.** A live
   HLS relay is "transmitting, routing, or providing connections for" user material, but § 512(a)
   requires an automatic process "without modification of its content" and offers no
   notice-and-takedown ([§ 512(a)](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s7)),
   while § 512(c) covers material that "resides on a system or network" of the provider
   ([§ 512(c)(1)](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s1)). *Resolution:*
   keep live streams transient (30-second window, no DVR) so they do not become § 512(c)
   storage; rely on stream-key revocation for live takedowns; and do not claim § 512(a) for
   repackaged HLS without counsel, since the statute does not define "modification."

5. **DMCA — a designation that "will expire and become invalid" vs. the statute's "only if."**
   The regulation says a designation expires three years after registration unless renewed
   ([37 CFR 201.38](../sources/compliance-regimes-cfr-37-201-38-dmca-agent.md#s5)); the statute
   makes designation a precondition to the § 512(c) limitations
   ([§ 512(c)(2)](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s2)). *Resolution:*
   a lapsed registration means the limitations are unavailable for the lapse period — calendar the
   renewal and keep the registration account alive. Independently, § 512(g)(1) still shields
   good-faith takedowns during a lapse ([§ 512(g)](../sources/compliance-regimes-usc-17-512-safe-harbor.md#s6)).

6. **COPPA — "general audience" vs. actual knowledge through child-directed creator content.**
   Incidental child use does not make S/NC child-directed
   ([FTC FAQ D.3](../sources/compliance-regimes-ftc-coppa-faq-general-audience.md#s3)), but a
   platform with "actual knowledge that your content is directed to children and is collecting
   personal information … will also need to comply"
   ([FTC FAQ D.2](../sources/compliance-regimes-ftc-coppa-faq-general-audience.md#s2)), and the
   Rule's own factor list names "music or other audio content"
   ([§ 312.2](../sources/compliance-regimes-cfr-16-312-coppa-rule.md#s4)). *Resolution:* S/NC is a
   general-audience service at the platform level; block under-13 registration, and route or
   decline child-directed programs so that actual knowledge never attaches while no consent flow
   exists.

7. **COPPA — the FTC FAQ's pre-2025 obligations list vs. the amended Rule.** The FTC's FAQ page
   describes the 2013 Rule and omits the separate-consent, written-retention-policy and written
   security-program requirements that the 2025 amendments added and that now bind
   ([§ 312.5(a)(2)](../sources/compliance-regimes-cfr-16-312-coppa-rule.md#s6),
   [§ 312.8](../sources/compliance-regimes-cfr-16-312-coppa-rule.md#s8),
   [§ 312.10](../sources/compliance-regimes-cfr-16-312-coppa-rule.md#s9); compliance date
   [90 FR 16918](../sources/compliance-regimes-ftc-coppa-final-rule-2025-dates.md#s1)).
   *Resolution:* the FAQ is cited only for scope concepts the amendments retained; obligations are
   taken from the codified text.

8. **ADA — the Title II rule's hard WCAG 2.1 AA standard vs. Title III's "no detailed
   standards" for businesses.** Governments must meet WCAG 2.1 Level AA
   ([DOJ fact sheet](../sources/compliance-regimes-doj-ada-title-ii-web-rule-factsheet.md#s3));
   businesses "can currently choose how" to comply, with WCAG as "helpful guidance"
   ([DOJ web guidance](../sources/compliance-regimes-doj-ada-web-accessibility-guidance.md#s3)).
   *Resolution:* adopt 2.1 AA as a practical, inferred private-business floor and 2.2 AA as the
   engineering target, not as a technical standard directly binding S/NC under Title III. For
   effective communication and auxiliary aids, document any "fundamental alteration" or "undue
   burden" deferral under § 12182(b)(2)(A)(iii)
   ([ADA statute](../sources/compliance-regimes-ada-statute-title-iii.md#s4)). Apply "readily
   achievable" to barrier removal in existing physical facilities; whether it applies to web
   content is unresolved in the cited text, so it is not a general web-accessibility defence
   ([§ 12181(9)](../sources/compliance-regimes-ada-statute-title-iii.md#s3)).

9. **ADA — WCAG's two-business-day repair rule vs. uncaptioned user uploads.** A conformance
   claim on a page with user-contributed content requires repair "within two business days" or a
   statement of partial conformance ([WCAG 5.4](../sources/compliance-regimes-w3c-wcag-21-conformance.md#s5)),
   and DOJ names missing captions as a barrier
   ([DOJ web guidance](../sources/compliance-regimes-doj-ada-web-accessibility-guidance.md#s4)).
   *Resolution:* S/NC-authored pages and the platform-controlled player, chat UI and upload flows
   must conform directly under WCAG 5.2.1 and 5.2.2; the two-business-day option does not excuse
   non-conformance in those controlled surfaces ([WCAG 5.2.1](../sources/compliance-regimes-w3c-wcag-21-conformance.md#s1),
   [5.2.2](../sources/compliance-regimes-w3c-wcag-21-conformance.md#s2)). For uncontrolled
   user-contributed media and chat content only, either monitor and repair non-conforming
   contributions within two business days or publish the statement of partial conformance under
   WCAG 5.4.

10. **What search found none of.** No primary source disagreed on the COPPA age threshold
    (under 13), the § 512 renewal period (three years from registration or renewal), the $6 fee,
    the WCAG conformance definition, or the Title II rule's scope; none placed a private
    cooperative under the Title II rule absent a government contract. The 2017 PCI Perspectives
    post on SAQ changes was examined and discarded as stale (it concerns v3.2 SAQs).

---

## Limits

- **PCI PDFs not read.** The SAQ A v4.0.1 Revision 1 and PCI-DSS v4.0.1 PDFs are served from a
  login-gated host (HTTP 403); the r1 criterion is quoted from PCI SSC's FAQ 1588 and blog, which
  reproduce it verbatim. The exact SAQ A r1 requirement table is unverified.
- **No case law.** "Expeditiously," "apparent" (red-flag) knowledge, "right and ability to
  control," and whether repackaging HLS is "modification of content" are statutory phrases whose
  judicial gloss this study did not gather.
- **Colorado law not covered.** The Colorado Anti-Discrimination Act and its web-accessibility
  provisions for public entities were not fetched; counsel should check whether any state
  obligation supplements Title III.
- **Stripe pages are undated** and Stripe's programme text (levels, ASV scans) is Stripe's
  summary, not a card-brand or PCI SSC document.
- **The FTC COPPA FAQ predates the 2025 amendments** and was used only for scope concepts the
  amendments retained.
- **Codebase facts are as of 2026-12-26** and will drift; the compliance invariants (no
  cardholder data, zero third-party scripts, transient livestreams) are the durable anchors.
- This is technical/operational research, not legal advice.
