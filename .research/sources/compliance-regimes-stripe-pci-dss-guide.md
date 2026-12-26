---
kind: source
fetched: 2026-12-26T13:52:00Z
version: "stripe.com/guides/pci-compliance — undated living page fetched 2026-12-26 (HTTP 200); describes PCI DSS v4.0.1-era SAQs and Stripe Risk Management Program levels"
source_url: https://stripe.com/guides/pci-compliance
status: active
---

# Stripe — PCI DSS compliance guide (validation levels and integration-to-SAQ mapping)

Retrieval note: Fetched directly as HTML from Stripe's marketing/docs site on 2026-12-26 UTC
(HTTP 200). The page is undated; the quoted table is Stripe's summary for its merchants and is not
a PCI SSC document. One footnote on the page renders a collapsed tooltip mid-sentence; it is
quoted exactly as rendered and the collapse is noted.

<span id="s1"></span>
> Level 4 (b)
> Organizations that process fewer than 20,000 online transactions annually; or
> Organizations that process up to 1 million total transactions annually

Scope: Defines Stripe's lowest merchant validation tier by transaction count. It is Stripe's
summary of card-brand levels; it does not say a Level 4 merchant is exempt from PCI DSS itself
(see [s2](#s2)).

<span id="s2"></span>
> (a) Level 2 merchants completing SAQ A, SAQ A-EP, or SAQ D must engage a QSA for compliance validation
> (b) Visa does not recognize Level 4 merchants and defines Level 3 as [tooltip text collapsed in page] Mastercard guidance, Level 4 merchants are required to comply with the PCI DSS, although validation of compliance is not required, except as required by applicable law or regulation.

Scope: Establishes that, under the Mastercard guidance Stripe summarises, Level 4 merchants must
still *comply* with PCI DSS even when formal *validation* is not required. The bracketed collapse
is an artifact of the page's tooltip; the Visa clause is incomplete in the rendered text and is
not relied on here.

<span id="s3"></span>
> Checkout or Elements — SAQ A
> Checkout and Stripe.js and Elements host all card data collection inputs within an iframe served from Stripe's domain (not yours), so your customers' card information never touches your servers.

Scope: Stripe's own mapping of its hosted Checkout (and Elements) integrations to SAQ A, with the
reason: card data is collected in a Stripe-domain iframe and never touches the merchant's
servers. It does not distinguish redirect-based Checkout from embedded Checkout; see FAQ 1588
for where that distinction matters.

<span id="s4"></span>
> Stripe.js v2 — SAQ A-EP
> Using Stripe.js v2 to pass card data entered in a form hosted on your own site requires completing the SAQ A-EP annually to prove your business is PCI compliant.
> Alternatively, both Checkout and Elements allow you the flexibility and customizability of a self-hosted form, while also meeting PCI eligibility for the SAQ A.

Scope: Establishes the boundary between SAQ A-EP (card data entered in a form the merchant hosts
and passes via Stripe.js) and SAQ A (Stripe-hosted iframes). Does not describe SAQ D, which is
covered in [s5](#s5).

<span id="s5"></span>
> Direct API — SAQ D
> When you pass card information directly to Stripe's API, your integration is directly handling that data, and you're required to annually prove your PCI compliance using the SAQ D—the most demanding of the SAQs.

Scope: Establishes that any server-side handling of raw card data moves the merchant to SAQ D.
Relevant only as the boundary S/NC must not cross; it is not S/NC's integration.

<span id="s6"></span>
> Level 3 and 4 users will likely need to complete the PCI DSS Self-Assessment Questionnaire that is appropriate for their line of business. More merchant resources are available for you through the PCI Security Standards Council. Stripe is also here to assist, as our customized wizard on your PCI Dashboard will ask a series of questions and generate required documentation for you. You can use the Stripe PCI Dashboard to upload any self-completed SAQ or ROC documentation.

Scope: Establishes the practical mechanism — Stripe's PCI Dashboard wizard generates the
appropriate SAQ for Level 3/4 merchants. Does not state a deadline or the consequence of not
completing it.

<span id="s7"></span>
> Level 4 users are automatically enrolled in our Risk Management Program, which provides a customized and simplified experience based on various factors, including integration type. This may include completing one or more PCI DSS Self-Assessment Questionnaires (SAQs).
> Level 4 users must also complete quarterly network scans by an Approved Scanning Vendor (ASV).

Scope: Stripe states that Level 4 users "must also complete quarterly network scans by an ASV".
This is Stripe's programme text, not PCI SSC's; it conflicts with the design of SAQ A, which is
for merchants with no cardholder-data environment to scan. Recorded as a contradiction for the
synthesis to resolve against the acquirer's instruction rather than resolved here.

<span id="s8"></span>
> It's important to note that PCI compliance is not a one-time event. It's an annual process to ensure your business remains compliant even as data flows and customer touchpoints evolve.

Scope: Establishes the annual cadence of self-assessment. Does not set a specific renewal date;
the clock runs from when the SAQ is signed and submitted.
